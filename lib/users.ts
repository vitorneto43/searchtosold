import { randomUUID } from "crypto";
import { redis } from "./redis";
import { FREE_SEARCHES, PRO_MONTHLY_SEARCHES } from "./config";

export type Plan = "free" | "pro";
export type Role = "investor" | "agency";

export interface Agency {
  id: string;
  name: string;
  city: string;
  country: string;
  website: string;
  phone?: string;
  whatsapp?: string;
  email?: string;
}

export interface User {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  role: Role;
  agencyName: string;
  agencyCity: string;
  agencyCountry: string;
  agencyWebsite: string;
  agencyPhone: string;
  plan: Plan;
  searchesUsed: number;
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
  createdAt: string;
  termsAcceptedAt?: string;
  termsVersion?: string;
  lastSeenAt?: string;
  /** When the e-mail was confirmed with the code. */
  emailVerifiedAt?: string;
  /** The property whose contact this free account opened. */
  freeContact?: string;
  /** The person chose to keep their searches (off by default). */
  keepSearches?: boolean;
}

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  agency: Agency | null;
  plan: Plan;
  freeSearchesLeft: number;
  proSearchesLeftThisMonth: number | null;
  admin: boolean;
  freeContactLeft: boolean;
  keepSearches: boolean;
}

/** Admins are the e-mails in ADMIN_EMAILS (comma separated). */
export function isAdminEmail(email: string | undefined | null): boolean {
  if (!email) return false;
  const list = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  return list.includes(email.toLowerCase());
}

const userKey = (id: string) => `user:${id}`;
const emailKey = (email: string) => `user:email:${email.toLowerCase()}`;
const customerKey = (customerId: string) => `stripe:customer:${customerId}`;
const monthKey = (id: string) => `usage:${id}:${new Date().toISOString().slice(0, 7)}`;

function fromHash(h: Record<string, unknown> | null): User | null {
  if (!h || !h.id) return null;
  return {
    id: String(h.id),
    email: String(h.email),
    name: String(h.name ?? ""),
    passwordHash: String(h.passwordHash),
    role: h.role === "agency" ? "agency" : "investor",
    agencyName: String(h.agencyName ?? ""),
    agencyCity: String(h.agencyCity ?? ""),
    agencyCountry: String(h.agencyCountry ?? ""),
    agencyWebsite: String(h.agencyWebsite ?? ""),
    agencyPhone: String(h.agencyPhone ?? ""),
    plan: h.plan === "pro" ? "pro" : "free",
    searchesUsed: Number(h.searchesUsed ?? 0),
    stripeCustomerId: h.stripeCustomerId ? String(h.stripeCustomerId) : undefined,
    stripeSubscriptionId: h.stripeSubscriptionId ? String(h.stripeSubscriptionId) : undefined,
    createdAt: String(h.createdAt ?? ""),
    termsAcceptedAt: h.termsAcceptedAt ? String(h.termsAcceptedAt) : undefined,
    termsVersion: h.termsVersion ? String(h.termsVersion) : undefined,
    lastSeenAt: h.lastSeenAt ? String(h.lastSeenAt) : undefined,
    emailVerifiedAt: h.emailVerifiedAt ? String(h.emailVerifiedAt) : undefined,
    freeContact: h.freeContact ? String(h.freeContact) : undefined,
    keepSearches: h.keepSearches === true || h.keepSearches === "true",
  };
}

export async function getUser(id: string): Promise<User | null> {
  return fromHash(await redis().hgetall<Record<string, unknown>>(userKey(id)));
}

export async function getUserByEmail(email: string): Promise<User | null> {
  const id = await redis().get<string>(emailKey(email));
  return id ? getUser(id) : null;
}

/** Returns null when the e-mail is already registered. */
export type NewUser = Pick<User, "email" | "name" | "passwordHash" | "role" | "agencyName" | "agencyCity" | "agencyCountry" | "agencyWebsite" | "agencyPhone">;

export function agencyOf(user: User): Agency | null {
  if (user.role !== "agency") return null;
  return {
    id: user.id, name: user.agencyName, city: user.agencyCity, country: user.agencyCountry, website: user.agencyWebsite,
    email: user.email, ...(user.agencyPhone ? { phone: user.agencyPhone, whatsapp: user.agencyPhone } : {}),
  };
}

export async function createUser(data: NewUser): Promise<User | null> {
  const { email } = data;
  const id = randomUUID();
  const claimed = await redis().set(emailKey(email), id, { nx: true });
  if (!claimed) return null;
  const user: User = {
    ...data,
    id,
    email: email.toLowerCase(),
    plan: "free",
    searchesUsed: 0,
    createdAt: new Date().toISOString(),
  };
  await redis().hset(userKey(id), { ...user });
  return user;
}

export async function updateUser(id: string, fields: Partial<User>): Promise<void> {
  const clean = Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined));
  if (Object.keys(clean).length) await redis().hset(userKey(id), clean);
}

export async function linkStripeCustomer(userId: string, customerId: string): Promise<void> {
  await redis().set(customerKey(customerId), userId);
  await updateUser(userId, { stripeCustomerId: customerId });
}

export async function userIdForCustomer(customerId: string): Promise<string | null> {
  return redis().get<string>(customerKey(customerId));
}

export async function toPublic(user: User): Promise<PublicUser> {
  const usedThisMonth = Number((await redis().get<number>(monthKey(user.id))) ?? 0);
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    agency: agencyOf(user),
    plan: user.plan,
    freeSearchesLeft: Math.max(0, FREE_SEARCHES - user.searchesUsed),
    proSearchesLeftThisMonth: user.plan === "pro" ? Math.max(0, PRO_MONTHLY_SEARCHES - usedThisMonth) : null,
    admin: isAdminEmail(user.email),
    keepSearches: !!user.keepSearches,
    freeContactLeft: user.role !== "agency" && user.plan !== "pro" && !user.freeContact,
  };
}

export type Reservation = { ok: true; refund: () => Promise<void> } | { ok: false; reason: "free_limit" | "pro_limit" };

/**
 * Atomically reserves one search before it runs, so parallel requests cannot
 * go past the limit. Call refund() if the search fails.
 */
export async function reserveSearch(user: User): Promise<Reservation> {
  const r = redis();
  if (user.plan === "pro") {
    const key = monthKey(user.id);
    const used = await r.incr(key);
    if (used === 1) await r.expire(key, 60 * 60 * 24 * 40);
    if (used > PRO_MONTHLY_SEARCHES) {
      await r.decr(key);
      return { ok: false, reason: "pro_limit" };
    }
    return { ok: true, refund: async () => void (await r.decr(key)) };
  }
  const used = await r.hincrby(userKey(user.id), "searchesUsed", 1);
  if (used > FREE_SEARCHES) {
    await r.hincrby(userKey(user.id), "searchesUsed", -1);
    return { ok: false, reason: "free_limit" };
  }
  return { ok: true, refund: async () => void (await r.hincrby(userKey(user.id), "searchesUsed", -1)) };
}

/** Erases an account and its keys (LGPD / GDPR right to deletion). Properties are removed by the caller. */
export async function deleteUser(user: User): Promise<void> {
  const r = redis();
  const keys = [userKey(user.id), emailKey(user.email), monthKey(user.id), `saved:${user.id}`];
  if (user.stripeCustomerId) keys.push(customerKey(user.stripeCustomerId));
  await r.del(...keys);
}

/** Records that the user was on the site (at most once an hour), for the admin stats. */
export async function touchUser(user: User, force = false): Promise<void> {
  const last = user.lastSeenAt ? Date.parse(user.lastSeenAt) : 0;
  if (!force && Date.now() - last < 60 * 60 * 1000) return;
  await updateUser(user.id, { lastSeenAt: new Date().toISOString() }).catch(() => {});
}

export interface UserStats {
  total: number;
  pro: number;
  agencies: number;
  investors: number;
  signupsToday: number;
  signups7d: number;
  signups30d: number;
  active7d: number;
  active30d: number;
  neverSeen: number;
  byDay: { day: string; count: number }[];
}

/** Counts every account (scans the user:email:* keys). Fine up to tens of thousands of users. */
export async function userStats(): Promise<UserStats> {
  const r = redis();
  const ids: string[] = [];
  let cursor: string | number = 0;
  do {
    const [next, keys] = (await r.scan(cursor, { match: "user:email:*", count: 1000 })) as [string | number, string[]];
    cursor = next;
    if (keys.length) {
      const vals = await r.mget<(string | null)[]>(...keys);
      for (const v of vals) if (v) ids.push(String(v));
    }
  } while (String(cursor) !== "0");

  const rows: { plan?: unknown; role?: unknown; createdAt?: unknown; lastSeenAt?: unknown }[] = [];
  for (let i = 0; i < ids.length; i += 200) {
    const p = r.pipeline();
    for (const id of ids.slice(i, i + 200)) p.hmget(userKey(id), "plan", "role", "createdAt", "lastSeenAt");
    rows.push(...((await p.exec()) as typeof rows));
  }

  const now = Date.now();
  const DAY = 86400000;
  const today = new Date().toISOString().slice(0, 10);
  const days = new Map<string, number>();
  for (let i = 29; i >= 0; i--) days.set(new Date(now - i * DAY).toISOString().slice(0, 10), 0);
  const s: UserStats = { total: 0, pro: 0, agencies: 0, investors: 0, signupsToday: 0, signups7d: 0, signups30d: 0, active7d: 0, active30d: 0, neverSeen: 0, byDay: [] };
  for (const h of rows) {
    if (!h) continue;
    s.total++;
    if (h.plan === "pro") s.pro++;
    if (h.role === "agency") s.agencies++; else s.investors++;
    const created = h.createdAt ? Date.parse(String(h.createdAt)) : NaN;
    if (!isNaN(created)) {
      const day = new Date(created).toISOString().slice(0, 10);
      if (day === today) s.signupsToday++;
      if (now - created < 7 * DAY) s.signups7d++;
      if (now - created < 30 * DAY) s.signups30d++;
      if (days.has(day)) days.set(day, days.get(day)! + 1);
    }
    const seen = h.lastSeenAt ? Date.parse(String(h.lastSeenAt)) : NaN;
    if (isNaN(seen)) s.neverSeen++;
    else {
      if (now - seen < 7 * DAY) s.active7d++;
      if (now - seen < 30 * DAY) s.active30d++;
    }
  }
  s.byDay = [...days].map(([day, count]) => ({ day, count }));
  return s;
}
