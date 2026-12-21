import { redis } from "@/lib/redis";
import { listSources } from "@/lib/sources";
import { withAgency, type Property } from "@/lib/properties";
import { gate } from "@/lib/contact-gate";

export const dynamic = "force-dynamic";

/** Live numbers and a few recent properties for the home page (no contact details). Cached for an hour. */
export async function GET() {
  const r = redis();
  const cached = await r.get("public-stats:v1");
  if (cached) return Response.json(cached);

  const ids = await r.zrange<string[]>("props:all", 0, 9999);
  const countries = new Set<string>();
  const recent: Property[] = [];
  const seenCountry = new Set<string>();
  for (let i = 0; i < ids.length; i += 200) {
    const rows = await r.mget<(Property | null)[]>(...ids.slice(i, i + 200).map((id) => `prop:${id}`));
    for (const p of rows) {
      if (!p) continue;
      if (p.country) countries.add(p.country);
      // A showcase: properties with photos, one per country first.
      if (p.images?.length && p.price > 0 && !seenCountry.has(p.country) && recent.length < 6) {
        seenCountry.add(p.country);
        recent.push(p);
      }
    }
  }
  const sources = await listSources();
  const agencies = sources.filter((s) => s.listings > 0).length;
  const sample = gate(null, await withAgency(recent));
  const data = { properties: ids.length, agencies, countries: countries.size, sitesFound: sources.length, sample };
  await r.set("public-stats:v1", data, { ex: 3600 });
  return Response.json(data);
}
