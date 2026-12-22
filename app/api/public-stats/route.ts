import { redis } from "@/lib/redis";
import { listSources } from "@/lib/sources";
import { isCatalog, isLikelyRental, usdPrice, withAgency, type Property } from "@/lib/properties";
import { gate } from "@/lib/contact-gate";

export const dynamic = "force-dynamic";

/** Live numbers and a few recent properties for the home page (no contact details). Cached for an hour. */
export async function GET() {
  const r = redis();
  const cached = await r.get("public-stats:v3");
  if (cached) return Response.json(cached);

  const ids = await r.zrange<string[]>("props:all", 0, 9999);
  const countries = new Set<string>();
  const recent: Property[] = [];
  const perCountry = new Map<string, number>();
  const sameAgency = new Set<string>();
  for (let i = 0; i < ids.length; i += 200) {
    const rows = await r.mget<(Property | null)[]>(...ids.slice(i, i + 200).map((id) => `prop:${id}`));
    for (const p of rows) {
      if (!p) continue;
      if (p.country) countries.add(p.country);
      // A showcase: real homes with several photos, from different agencies, up to two per country.
      const usd = usdPrice(p);
      const nice = (p.type === "house" || p.type === "apartment") && p.images?.length >= 3 && p.bedrooms && p.area && usd >= 40_000 && usd <= 3_000_000;
      const n = perCountry.get(p.country) ?? 0;
      if (nice && n < 2 && !sameAgency.has(p.agencyId) && !isCatalog(p) && !isLikelyRental(p) && recent.length < 12) {
        perCountry.set(p.country, n + 1);
        sameAgency.add(p.agencyId);
        recent.push(p);
      }
    }
  }
  const sources = await listSources();
  const agencies = sources.filter((s) => s.listings > 0).length;
  const sample = gate(null, await withAgency(recent));
  const data = { properties: ids.length, agencies, countries: countries.size, sitesFound: sources.length, sample };
  await r.set("public-stats:v3", data, { ex: 3600 });
  return Response.json(data);
}
