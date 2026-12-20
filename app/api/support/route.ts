import { createHash, randomUUID } from "crypto";
import { redis } from "@/lib/redis";

const SUPPORT_KEY = "support:messages";
const KEEP_DAYS = 365; // support messages are kept up to 12 months (Privacy Policy)

/** A support message. Stored for the admin to answer; at most 5 per hour from the same connection. */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const s = (k: string, max: number) => String(body[k] ?? "").trim().slice(0, max);
  if (s("website", 100)) return Response.json({ ticket: "OK" }); // a bot filled the hidden field
  const email = s("email", 120).toLowerCase();
  const message = s("message", 4000);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return Response.json({ error: "Enter a valid e-mail so we can reply." }, { status: 400 });
  if (message.length < 5) return Response.json({ error: "Write a few words about how we can help." }, { status: 400 });

  // Rate limit with a scrambled code of the connection (the IP itself is not stored).
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim();
  const rl = `support:rl:${createHash("sha256").update(ip + new Date().toISOString().slice(0, 13)).digest("hex").slice(0, 16)}`;
  const r = redis();
  const n = await r.incr(rl);
  if (n === 1) await r.expire(rl, 3600);
  if (n > 5) return Response.json({ error: "Too many messages. Please try again in an hour, or use WhatsApp." }, { status: 429 });

  const ticket = "STS-" + randomUUID().slice(0, 6).toUpperCase();
  await r.lpush(SUPPORT_KEY, JSON.stringify({ ticket, name: s("name", 80), email, topic: s("topic", 80), message, createdAt: new Date().toISOString() }));
  await r.ltrim(SUPPORT_KEY, 0, 1999);
  await r.expire(SUPPORT_KEY, KEEP_DAYS * 86400);
  return Response.json({ ticket });
}
