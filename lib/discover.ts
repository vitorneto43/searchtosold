/**
 * Finds real-estate agencies automatically, with OpenStreetMap (Overpass API, free).
 * Agencies are mapped there as office=estate_agent / shop=estate_agent, many with their website.
 * Each website found becomes a crawler source; nobody has to look for sites by hand.
 */
import { redis } from "./redis";
import { OSM_HEADERS, type Place } from "./geocode";
import { hostOf, saveSource, sourceIdForHost } from "./sources";
import { cleanEmail, cleanPhone } from "./contacts";

// Several public Overpass servers: the main one is often busy, so the next one is tried.
const OVERPASS = (process.env.OVERPASS_URL ? [process.env.OVERPASS_URL] : []).concat([
  "https://overpass.private.coffee/api/interpreter",
  "https://overpass-api.de/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
]);
const RADIUS_M = 30_000;
const DISCOVERY_TTL = 60 * 60 * 24 * 30; // look at the same area again after 30 days

// Big portals and social networks forbid crawlers or are not agency sites.
const SKIP_HOSTS =
  /(^|\.)(zillow|realtor|redfin|trulia|idealista|rightmove|zoopla|onthemarket|zapimoveis|vivareal|olx|imovelweb|quintoandar|chavesnamao|casa\.sapo|imovirtual|fotocasa|habitaclia|pisos|immobiliare|seloger|leboncoin|immowelt|immobilienscout24|propertyfinder|bayut|dubizzle|facebook|instagram|linktr|wa\.me|whatsapp|google|youtube|tiktok|twitter|x\.com|linkedin|booking|airbnb|wix|blogspot|wordpress\.com|wimoveis|proprietariodireto|redequeroimoveis|redecasas|leadjet|econodata|construcaoaz|mercadolivre|mercadolibre|argenprop|zonaprop|properati|infocasas|gallito|mitula|trovit|nestoria|lamudi|encuentra24|nuroa|icasas|portalinmobiliario|yapo|guiamais|apontador|telelistas|solutudo|cnpj|yelp|tripadvisor|wikipedia|reclameaqui|jusbrasil|glassdoor|indeed|reddit|pinterest|tiktok|kwai|tudoaqui|casamineira|loft|emcasa|imovelguide|123i|imoveisregiao|agenteimovel)\./i;

/** Rounds a point to a ~20 km cell, so nearby searches share one discovery. */
const cellKey = (p: { lat: number; lng: number }) => `${process.env.BRAVE_API_KEY ? "discover3w" : "discover2"}:${p.lat.toFixed(1)}:${p.lng.toFixed(1)}`;

export function normalizeWebsite(raw: string): string | null {
  let w = raw.trim().split(/[;\s]/)[0];
  if (!w) return null;
  if (!/^https?:\/\//i.test(w)) w = `https://${w.replace(/^\/+/, "")}`;
  try {
    const u = new URL(w);
    if (!/\./.test(u.hostname) || /^\d+\.\d+\.\d+\.\d+$/.test(u.hostname)) return null;
    if (SKIP_HOSTS.test(u.hostname + ".")) return null;
    return u.origin + "/";
  } catch {
    return null;
  }
}

export interface FoundAgency {
  name: string;
  website: string;
  city: string;
  country: string;
  phone: string;
  whatsapp: string;
  email: string;
}

export async function agenciesNear(place: Place, radius = RADIUS_M, budgetMs = 40_000): Promise<FoundAgency[]> {
  // All servers together must fit inside Vercel's 60-second limit (before, 4 slow servers x 22 s ended in a timeout error).
  const until = Date.now() + budgetMs;
  const around = `(around:${radius},${place.lat},${place.lng})`;
  const q = `[out:json][timeout:15];(nwr["office"="estate_agent"]${around};nwr["shop"="estate_agent"]${around};nwr["office"="real_estate_agent"]${around};nwr["office"="real_estate"]${around};);out tags 500;`;
  let data: { elements?: { tags?: Record<string, string> }[] } | null = null;
  let lastErr: unknown = null;
  const errors: string[] = [];
  for (const server of OVERPASS) {
    const left = until - Date.now();
    if (left < 3_000) {
      errors.push("time budget used up");
      break;
    }
    try {
      const res = await fetch(server, {
        method: "POST",
        headers: { ...OSM_HEADERS, "Content-Type": "application/x-www-form-urlencoded" },
        body: "data=" + encodeURIComponent(q),
        signal: AbortSignal.timeout(Math.min(18_000, left)),
      });
      const body = await res.text();
      if (!res.ok || !body.trimStart().startsWith("{")) throw new Error(`${server} HTTP ${res.status}: ${body.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 160)}`);
      data = JSON.parse(body);
      break;
    } catch (err) {
      lastErr = err;
      errors.push(String(err));
    }
  }
  if (!data) throw new Error(errors.join(" | ") || String(lastErr ?? "Overpass unavailable"));
  const seen = new Set<string>();
  const out: FoundAgency[] = [];
  for (const el of data.elements ?? []) {
    const t = el.tags ?? {};
    const website = normalizeWebsite(t.website || t["contact:website"] || t.url || "");
    if (!website) continue;
    const host = hostOf(website);
    if (seen.has(host)) continue;
    seen.add(host);
    out.push({
      name: (t.name || t.brand || host).slice(0, 80),
      website,
      city: t["addr:city"] || place.city || "",
      country: place.country || t["addr:country"] || "",
      phone: cleanPhone(t.phone || t["contact:phone"] || t["contact:mobile"]) ?? "",
      whatsapp: cleanPhone(t["contact:whatsapp"] || t.whatsapp) ?? "",
      email: cleanEmail(t.email || t["contact:email"]) ?? "",
    });
  }
  return out;
}

/**
 * Registers the agencies around a place as sources (once per area every 30 days).
 * Returns how many new agency websites were added.
 */
/* ---------- web search (Brave Search API: pages from the whole web, like Google) ---------- */

const COUNTRY_CODE: Record<string, string> = {
  Brazil: "BR", Argentina: "AR", Uruguay: "UY", Paraguay: "PY", Chile: "CL", Mexico: "MX", Colombia: "CO", Peru: "PE",
  Portugal: "PT", Spain: "ES", France: "FR", Italy: "IT", Germany: "DE", "United States": "US", "United Kingdom": "GB",
  Canada: "CA", Australia: "AU", Netherlands: "NL", Ireland: "IE", Switzerland: "CH", "United Arab Emirates": "AE",
};
const PT = new Set(["Brazil", "Portugal"]);
const ES = new Set(["Argentina", "Uruguay", "Paraguay", "Chile", "Mexico", "Colombia", "Peru", "Spain", "Bolivia", "Ecuador", "Venezuela", "Costa Rica", "Panama", "Dominican Republic"]);

/** What a person would type to find the agencies of a city, in the local language. */
export function agencyQueries(city: string, country: string): string[] {
  if (PT.has(country)) return [`imobiliária ${city} imóveis à venda`, `imobiliária em ${city} comprar apartamento casa`];
  if (ES.has(country)) return [`inmobiliaria ${city} propiedades en venta`, `inmobiliaria en ${city} comprar casa departamento`];
  if (country === "France") return [`agence immobilière ${city} maisons à vendre`];
  if (country === "Italy") return [`agenzia immobiliare ${city} case in vendita`];
  if (country === "Germany") return [`Immobilienmakler ${city} Immobilien kaufen`];
  return [`real estate agency ${city} homes for sale`, `realtor ${city} properties for sale`];
}

export const webSearchConfigured = () => !!process.env.BRAVE_API_KEY;

/** Agency websites found by searching the web for the city (needs BRAVE_API_KEY). */
export async function agenciesFromWeb(place: Place): Promise<FoundAgency[]> {
  const key = process.env.BRAVE_API_KEY;
  const city = place.localCity || place.city || "";
  if (!key || !city) return [];
  const country = place.country ?? "";
  const out: FoundAgency[] = [];
  const seen = new Set<string>();
  for (const q of agencyQueries(city, country)) {
    const params = new URLSearchParams({ q, count: "20", safesearch: "off" });
    if (COUNTRY_CODE[country]) params.set("country", COUNTRY_CODE[country]);
    const res = await fetch(`https://api.search.brave.com/res/v1/web/search?${params}`, {
      headers: { Accept: "application/json", "X-Subscription-Token": key },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`Web search HTTP ${res.status}`);
    const data = (await res.json()) as { web?: { results?: { url: string; title?: string }[] } };
    for (const r of data.web?.results ?? []) {
      if (!normalizeWebsite(r.url)) continue; // portals, directories and social networks are skipped
      const host = hostOf(r.url);
      if (seen.has(host)) continue;
      seen.add(host);
      // The page found (often the agency's "for sale in this city" page) is where the robot starts.
      out.push({ name: (r.title ?? host).split(/[|\-–—]/)[0].trim().slice(0, 80) || host, website: r.url, city, country, phone: "", whatsapp: "", email: "" });
    }
  }
  return out;
}

export async function discoverAround(place: Place): Promise<number> {
  const r = redis();
  // Short lock while looking; the area is marked as done only when the search really worked.
  const claimed = await r.set(cellKey(place), "pending", { nx: true, ex: 180 });
  if (!claimed) return 0;
  let found: FoundAgency[];
  try {
    // The whole web first (like Google), then the map; either one is enough.
    const [web, map] = await Promise.allSettled([agenciesFromWeb(place), agenciesNear(place)]);
    if (web.status === "rejected" && map.status === "rejected") throw map.reason;
    const byHost = new Map<string, FoundAgency>();
    for (const a of [...(web.status === "fulfilled" ? web.value : []), ...(map.status === "fulfilled" ? map.value : [])]) {
      const h = hostOf(a.website);
      const had = byHost.get(h);
      byHost.set(h, had ? { ...had, phone: had.phone || a.phone, whatsapp: had.whatsapp || a.whatsapp, email: had.email || a.email } : a);
    }
    found = [...byHost.values()];
  } catch (err) {
    await r.del(cellKey(place)); // try again next time
    throw err;
  }
  let added = 0;
  for (const a of found) {
    if (await sourceIdForHost(hostOf(a.website))) continue;
    await saveSource({
      name: a.name, startUrl: a.website, city: a.city, country: a.country, phone: a.phone, whatsapp: a.whatsapp, email: a.email,
      currency: "", include: "", maxPages: 150, enabled: true, auto: true, lastRunAt: "",
    });
    added++;
  }
  // Nothing found: look again in a week (maps get new agencies); else in 30 days.
  await r.set(cellKey(place), Date.now(), { ex: found.length ? DISCOVERY_TTL : 7 * 86400 });
  return added;
}
