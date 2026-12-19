import { redis } from "@/lib/redis";
import { hostOf, listSources } from "@/lib/sources";
import { agenciesFromWeb, agenciesNear } from "@/lib/discover";
import { extractLinks, extractListing, fetchText } from "@/lib/crawler";
import { type Property } from "@/lib/properties";
import { geocodeCached } from "@/lib/geocode";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Public, read-only robot status: counts only (no personal data). ?near=Recife,Brazil lists the agency sites around a place. */
export async function GET(req: Request) {
  const r = redis();
  const ids = await r.zrange<string[]>("props:all", 0, 4999);
  const byCountry: Record<string, number> = {};
  const byCity: Record<string, number> = {};
  for (let i = 0; i < ids.length; i += 200) {
    const rows = await r.mget<(Property | null)[]>(...ids.slice(i, i + 200).map((id) => `prop:${id}`));
    for (const p of rows) {
      if (!p) continue;
      byCountry[p.country] = (byCountry[p.country] ?? 0) + 1;
      const c = `${p.city}, ${p.country}`;
      byCity[c] = (byCity[c] ?? 0) + 1;
    }
  }
  const sources = await listSources();
  const statuses: Record<string, number> = {};
  for (const s of sources) {
    const k = !s.enabled ? "disabled" : !s.lastRunAt ? "waiting" : s.listings > 0 ? "with listings" : "no listings";
    statuses[k] = (statuses[k] ?? 0) + 1;
  }
  const near = new URL(req.url).searchParams.get("near");
  let around: unknown = undefined;
  if (near) {
    const place = await geocodeCached(near).catch(() => null);
    const cell = place ? await r.get(`${process.env.BRAVE_API_KEY ? "discover3w" : "discover2"}:${place.lat.toFixed(1)}:${place.lng.toFixed(1)}`) : null;
    around = {
      place,
      discoveredAt: cell ? new Date(Number(cell)).toISOString() : null,
      sources: sources
        .filter((s) => place && s.city && (s.city.toLowerCase().includes((place.city ?? near).toLowerCase().split(",")[0]) || false))
        .map((s) => ({ site: s.startUrl, enabled: s.enabled, lastRunAt: s.lastRunAt, lastStatus: s.lastStatus, listings: s.listings })),
    };
  }
  let osm: unknown = undefined;
  const sp = new URL(req.url).searchParams;
  if (near && sp.get("osm")) {
    const place = await geocodeCached(near).catch(() => null);
    if (place) {
      const t = Date.now();
      osm = await Promise.all([agenciesFromWeb(place).catch((e) => [{ website: String(e) }]), agenciesNear(place).catch(() => [])])
        .then(([w, m]) => [...w, ...m]).then((f) => ({ ms: Date.now() - t, found: f.map((x) => x.website) })).catch((e) => ({ error: String(e) }));
    }
  }
  // ?test=<page of a known agency site>: shows what the robot reads from it.
  let test: unknown = undefined;
  const testUrl = sp.get("test");
  if (testUrl) {
    const src = sources.find((x) => hostOf(x.startUrl) === hostOf(testUrl));
    if (!src) test = { error: "not a known agency site" };
    else {
      const page = await fetchText(testUrl);
      const ex = page?.text ? extractListing(page.text, page.finalUrl, src) : null;
      test = { status: page?.status, listing: ex?.input ?? null, links: page?.text ? extractLinks(page.text, page.finalUrl).slice(0, 80) : [] };
    }
  }
  const top = Object.entries(byCity).sort((a, b) => b[1] - a[1]).slice(0, 40);
  return Response.json({
    listings: ids.length,
    byCountry,
    topCities: Object.fromEntries(top),
    sources: sources.length,
    sourceStatus: statuses,
    robot: { runsToday: await r.get(`robot:runs:${new Date().toISOString().slice(0, 10)}`), running: !!(await r.get("robot:running")), crawlLockTtl: await r.ttl("crawl:lock") },
    around,
    osm,
    test,
    allSources: sources.map((x) => [x.startUrl, x.city, x.lastStatus, x.listings]),
  });
}
