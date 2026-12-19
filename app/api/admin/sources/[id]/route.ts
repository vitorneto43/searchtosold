import { requireAdmin } from "@/lib/admin";
import { deleteAllOf } from "@/lib/properties";
import { deleteSourceRecord, getSource, parseSource, saveSource } from "@/lib/sources";
import { redis } from "@/lib/redis";

type Ctx = { params: Promise<{ id: string }> };

export async function PUT(req: Request, { params }: Ctx) {
  if (!(await requireAdmin())) return Response.json({ error: "Admins only." }, { status: 403 });
  const { id } = await params;
  if (!(await getSource(id))) return Response.json({ error: "Not found." }, { status: 404 });
  const { data, error } = parseSource(await req.json().catch(() => ({})));
  if (!data) return Response.json({ error }, { status: 400 });
  return Response.json({ source: await saveSource(data, id) });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  if (!(await requireAdmin())) return Response.json({ error: "Admins only." }, { status: 403 });
  const { id } = await params;
  if (!(await getSource(id))) return Response.json({ error: "Not found." }, { status: 404 });
  await deleteAllOf(id);
  await redis().del(`crawl:${id}:visited`);
  await deleteSourceRecord(id);
  return Response.json({ ok: true });
}
