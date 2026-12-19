import { requireAdmin } from "@/lib/admin";
import { clicksFor, listSources, parseSource, saveSource } from "@/lib/sources";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await requireAdmin())) return Response.json({ error: "Admins only." }, { status: 403 });
  const sources = await listSources();
  const clicks = await clicksFor(sources.map((s) => s.id));
  return Response.json({ sources: sources.map((s) => ({ ...s, clicks: clicks[s.id] ?? 0 })) });
}

export async function POST(req: Request) {
  if (!(await requireAdmin())) return Response.json({ error: "Admins only." }, { status: 403 });
  const { data, error } = parseSource(await req.json().catch(() => ({})));
  if (!data) return Response.json({ error }, { status: 400 });
  return Response.json({ source: await saveSource(data) });
}
