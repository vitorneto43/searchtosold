import { requireAdmin } from "@/lib/admin";
import { redis } from "@/lib/redis";

export const dynamic = "force-dynamic";
const KEY = "support:messages";

export async function GET() {
  if (!(await requireAdmin())) return Response.json({ error: "Admins only." }, { status: 403 });
  const rows = await redis().lrange<unknown>(KEY, 0, 199);
  const messages = rows.map((x) => (typeof x === "string" ? JSON.parse(x) : x));
  return Response.json({ messages });
}

/** Removes an answered message (by ticket). */
export async function DELETE(req: Request) {
  if (!(await requireAdmin())) return Response.json({ error: "Admins only." }, { status: 403 });
  const ticket = new URL(req.url).searchParams.get("ticket");
  const r = redis();
  const rows = await r.lrange<unknown>(KEY, 0, 1999);
  for (const x of rows) {
    const m = typeof x === "string" ? JSON.parse(x) : x;
    if (m?.ticket === ticket) await r.lrem(KEY, 1, typeof x === "string" ? x : JSON.stringify(x));
  }
  return Response.json({ ok: true });
}
