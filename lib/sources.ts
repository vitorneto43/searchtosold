import { randomUUID } from "crypto";
import { redis } from "./redis";
import type { Agency } from "./users";

/** A real-estate website the crawler reads listings from. */
export interface Source {
  id: string; // "src_..."
  name: string; // agency or portal name shown on the listings
  startUrl: string; // home page or listings page
  city: string; // used when a listing page gives no city
  country: string; // used when a listing page gives no country
  currency: string; // used when a listing page gives no currency
  include: string; // optional: only URLs containing this text are opened
  maxPages: number;
  auto: boolean; // found automatically on OpenStreetMap
  phone: string;
  whatsapp: string;
  email: string;
  enabled: boolean;
  createdAt: string;
  lastRunAt: string;
  lastStatus: string;
  listings: number;
}

const key = (id: string) => `source:${id}`;
const ALL = "sources:all";
const hostKey = (host: string) => `source:host:${host}`;
export const hostOf = (url: string) => {
  try {
    return new URL(url).host.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
};

export const isSourceId = (id: string) => id.startsWith("src_");

function fromHash(h: Record<string, unknown> | null): Source | null {
  if (!h || !h.id) return null;
  return {
    id: String(h.id),
    name: String(h.name ?? ""),
    startUrl: String(h.startUrl ?? ""),
    city: String(h.city ?? ""),
    country: String(h.country ?? ""),
    currency: String(h.currency ?? ""),
    include: String(h.include ?? ""),
    maxPages: Number(h.maxPages ?? 300) || 300,
    enabled: String(h.enabled ?? "true") !== "false",
    auto: String(h.auto ?? "false") === "true",
    phone: String(h.phone ?? ""),
    whatsapp: String(h.whatsapp ?? ""),
    email: String(h.email ?? ""),
    createdAt: String(h.createdAt ?? ""),
    lastRunAt: String(h.lastRunAt ?? ""),
    lastStatus: String(h.lastStatus ?? ""),
    listings: Number(h.listings ?? 0) || 0,
  };
}

export async function getSource(id: string): Promise<Source | null> {
  return fromHash(await redis().hgetall<Record<string, unknown>>(key(id)));
}

export async function listSources(): Promise<Source[]> {
  const ids = await redis().smembers(ALL);
  const out = await Promise.all(ids.map(getSource));
  return out.filter((s): s is Source => !!s).sort((a, b) => a.name.localeCompare(b.name));
}

export function parseSource(body: Record<string, unknown>): { data?: Partial<Source>; error?: string } {
  const str = (k: string, max = 300) => String(body[k] ?? "").trim().slice(0, max);
  const name = str("name", 80);
  const startUrl = str("startUrl", 500);
  let url: URL;
  try {
    url = new URL(startUrl);
  } catch {
    return { error: "Enter the website address, starting with https://" };
  }
  if (!/^https?:$/.test(url.protocol)) return { error: "The address must start with http:// or https://" };
  if (!name) return { error: "Enter the agency or website name." };
  const maxPages = Math.min(2000, Math.max(10, Number(body.maxPages) || 300));
  return {
    data: {
      name, startUrl: url.toString(), maxPages,
      city: str("city", 80), country: str("country", 80),
      currency: str("currency", 3).toUpperCase(), include: str("include", 100),
      enabled: body.enabled !== false,
    },
  };
}

export async function saveSource(data: Partial<Source>, id?: string): Promise<Source> {
  const r = redis();
  const existing = id ? await getSource(id) : null;
  const sid = existing?.id ?? `src_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
  const record: Record<string, string> = {
    id: sid,
    createdAt: existing?.createdAt ?? new Date().toISOString(),
  };
  for (const [k, v] of Object.entries(data)) if (v !== undefined) record[k] = String(v);
  await r.hset(key(sid), record);
  await r.sadd(ALL, sid);
  const host = hostOf(record.startUrl ?? existing?.startUrl ?? "");
  if (host) await r.set(hostKey(host), sid);
  return (await getSource(sid))!;
}

export async function setSourceStatus(id: string, status: Partial<Pick<Source, "lastRunAt" | "lastStatus" | "listings">>) {
  const record: Record<string, string> = {};
  for (const [k, v] of Object.entries(status)) if (v !== undefined) record[k] = String(v);
  await redis().hset(key(id), record);
}

/** The source already registered for this website, if any. */
export async function sourceIdForHost(host: string): Promise<string | null> {
  return (await redis().get<string>(hostKey(host))) ?? null;
}

export async function deleteSourceRecord(id: string) {
  const src = await getSource(id);
  if (src) await redis().del(hostKey(hostOf(src.startUrl)));
  await redis().del(key(id));
  await redis().srem(ALL, id);
}

export function sourceAgency(s: Source): Agency {
  let website = "";
  try {
    website = new URL(s.startUrl).origin;
  } catch {}
  return {
    id: s.id, name: s.name, city: s.city, country: s.country, website,
    ...(s.phone ? { phone: s.phone } : {}), ...(s.whatsapp ? { whatsapp: s.whatsapp } : {}), ...(s.email ? { email: s.email } : {}),
  };
}
