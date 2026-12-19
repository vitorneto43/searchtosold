import { redis } from "@/lib/redis";
import { listSources } from "@/lib/sources";
import { type Property } from "@/lib/properties";
import { geocodeCached, OSM_HEADERS } from "@/lib/geocode";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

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
    const cell = place ? await r.get(`discover:${place.lat.toFixed(1)}:${place.lng.toFixed(1)}`) : null;
    around = {
      place,
      discoveredAt: cell ? new Date(Number(cell)).toISOString() : null,
      sources: sources
        .filter((s) => place && s.city && (s.city.toLowerCase().includes((place.city ?? near).toLowerCase().split(",")[0]) || false))
        .map((s) => ({ site: s.startUrl, enabled: s.enabled, lastRunAt: s.lastRunAt, lastStatus: s.lastStatus, listings: s.listings })),
    };
  }
  let osm: unknown = undefined;
  if (near && new URL(req.url).searchParams.get("osm")) {
    const place = await geocodeCached(near).catch(() => null);
    if (place) {
      const a = `(around:30000,${place.lat},${place.lng})`;
      const q = `[out:json][timeout:25];(nwr["office"="estate_agent"]${a};nwr["shop"="estate_agent"]${a};nwr["name"~"imobili|im[oó]veis|inmobiliaria|realty|real estate|immobili",i]${a};);out tags 500;`;
      try {
        const res = await fetch(process.env.OVERPASS_URL || "https://overpass-api.de/api/interpreter", {
          method: "POST", headers: { ...OSM_HEADERS, "Content-Type": "application/x-www-form-urlencoded" },
          body: "data=" + encodeURIComponent(q), signal: AbortSignal.timeout(28_000),
        });
        const d = (await res.json()) as { elements?: { tags?: Record<string, string> }[] };
        const els = d.elements ?? [];
        osm = { status: res.status, total: els.length, withWebsite: els.filter((e) => e.tags?.website || e.tags?.["contact:website"]).map((e) => e.tags?.website || e.tags?.["contact:website"]) };
      } catch (e) { osm = { error: String(e) }; }
    }
  }
  const top = Object.entries(byCity).sort((a, b) => b[1] - a[1]).slice(0, 40);
  return Response.json({
    listings: ids.length,
    byCountry,
    topCities: Object.fromEntries(top),
    sources: sources.length,
    sourceStatus: statuses,
    robot: { runsToday: await r.get(`robot:runs:${new Date().toISOString().slice(0, 10)}`), running: !!(await r.get("robot:running")) },
    around,
    osm,
    allSources: sources.map((x) => [x.startUrl, x.city, x.lastStatus, x.listings]),
  });
}
