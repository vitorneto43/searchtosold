import { createHash, randomUUID } from "crypto";
import { cookies } from "next/headers";
import { redis } from "./redis";
import { GUEST_SEARCHES } from "./config";

const COOKIE = "sts_guest";
// Extra guard so clearing cookies does not give unlimited searches: per network (IP) per day.
const IP_DAILY_LIMIT = GUEST_SEARCHES * 4;

async function guestId(): Promise<string> {
  const jar = await cookies();
  let id = jar.get(COOKIE)?.value;
  if (!id || !/^[0-9a-f-]{36}$/.test(id)) {
    id = randomUUID();
    jar.set(COOKIE, id, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
  }
  return id;
}

function ipOf(req: Request): string {
  return (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || req.headers.get("x-real-ip") || "unknown";
}

export type GuestReservation =
  | { ok: true; left: number; refund: () => Promise<void> }
  | { ok: false };

/** Visitors without an account get GUEST_SEARCHES searches, then must log in. */
export async function reserveGuestSearch(req: Request): Promise<GuestReservation> {
  const r = redis();
  const id = await guestId();
  const key = `guest:${id}`;
  const ipKey = `guestip:${createHash("sha256").update(ipOf(req)).digest("hex").slice(0, 24)}:${new Date().toISOString().slice(0, 10)}`;
  const used = await r.incr(key);
  if (used === 1) await r.expire(key, 60 * 60 * 24 * 365);
  if (used > GUEST_SEARCHES) {
    await r.decr(key);
    return { ok: false };
  }
  const ipUsed = await r.incr(ipKey);
  if (ipUsed === 1) await r.expire(ipKey, 60 * 60 * 26);
  if (ipUsed > IP_DAILY_LIMIT) {
    await r.decr(key);
    await r.decr(ipKey);
    return { ok: false };
  }
  return { ok: true, left: GUEST_SEARCHES - used, refund: async () => { await r.decr(key); await r.decr(ipKey); } };
}

/** Key that identifies the visitor for the free "repeat the same search" rule. */
export async function guestRepeatId(): Promise<string> {
  return `g-${await guestId()}`;
}
