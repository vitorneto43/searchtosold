import { getProperty } from "@/lib/properties";
import { affiliateLink, countClick, getSource, isSourceId } from "@/lib/sources";

/** Sends the investor to the listing on the agency's site, through the affiliate link, and counts the click. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await getProperty(id);
  if (!p?.url || !isSourceId(p.agencyId)) return Response.redirect(new URL("/", req.url), 302);
  const src = await getSource(p.agencyId);
  await countClick(p.agencyId).catch(() => {});
  return new Response(null, { status: 302, headers: { Location: affiliateLink(src, p.url), "Referrer-Policy": "no-referrer-when-downgrade" } });
}
