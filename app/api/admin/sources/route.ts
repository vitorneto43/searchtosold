import { requireAdmin } from "@/lib/admin";
import { listSources, parseSource, saveSource } from "@/lib/sources";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await requireAdmin())) return Response.json({ error: "Admins only." }, { status: 403 });
  return Response.json({ sources: await listSources() });
}

export async function POST(req: Request) {
  if (!(await requireAdmin())) return Response.json({ error: "Admins only." }, { status: 403 });
  const { data, error } = parseSource(await req.json().catch(() => ({})));
  if (!data) return Response.json({ error }, { status: 400 });
  return Response.json({ source: await saveSource(data) });
}
