import { requireAdmin } from "@/lib/admin";
import { crawlSource } from "@/lib/crawler";
import { getSource } from "@/lib/sources";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

/** A short crawl (under a minute) to check a new source right away. The daily GitHub Action does the full crawl. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await requireAdmin())) return Response.json({ error: "Admins only." }, { status: 403 });
  const { id } = await params;
  const src = await getSource(id);
  if (!src) return Response.json({ error: "Not found." }, { status: 404 });
  const result = await crawlSource({ ...src, maxPages: Math.min(src.maxPages, 25) }, { deadline: Date.now() + 50_000 });
  return Response.json({ result });
}
