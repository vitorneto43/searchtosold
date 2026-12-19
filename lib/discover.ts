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
  /(^|\.)(zillow|realtor|redfin|trulia|idealista|rightmove|zoopla|onthemarket|zapimoveis|vivareal|olx|imovelweb|quintoandar|chavesnamao|casa\.sapo|imovirtual|fotocasa|habitaclia|pisos|immobiliare|seloger|leboncoin|immowelt|immobilienscout24|propertyfinder|bayut|dubizzle|facebook|instagram|linktr|wa\.me|whatsapp|google|youtube|tiktok|twitter|x\.com|linkedin|booking|airbnb|wix|blogspot|wordpress\.com)\./i;

/** Rounds a point to a ~20 km cell, so nearby searches share one discovery. */
const cellKey = (p: { lat: number; lng: number }) => `discover2:${p.lat.toFixed(1)}:${p.lng.toFixed(1)}`;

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

export async function agenciesNear(place: Place, radius = RADIUS_M): Promise<FoundAgency[]> {
  const around = `(around:${radius},${place.lat},${place.lng})`;
  // Agencies mapped as such, plus any business whose name says real estate (imobiliária, inmobiliaria, realty...).
  const q = `[out:json][timeout:20];(nwr["office"="estate_agent"]${around};nwr["shop"="estate_agent"]${around};nwr["office"="real_estate_agent"]${around};nwr["name"~"imobili|im[oó]veis|inmobili|realty|real estate|immobili|realtor",i]["website"]${around};nwr["name"~"imobili|im[oó]veis|inmobili|realty|real estate|immobili|realtor",i]["contact:website"]${around};);out tags 500;`;
  let data: { elements?: { tags?: Record<string, string> }[] } | null = null;
  let lastErr: unknown = null;
  const errors: string[] = [];
  for (const server of OVERPASS) {
    try {
      const res = await fetch(server, {
        method: "POST",
        headers: { ...OSM_HEADERS, "Content-Type": "application/x-www-form-urlencoded" },
        body: "data=" + encodeURIComponent(q),
        signal: AbortSignal.timeout(22_000),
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
export async function discoverAround(place: Place): Promise<number> {
  const r = redis();
  // Short lock while looking; the area is marked as done only when the search really worked.
  const claimed = await r.set(cellKey(place), "pending", { nx: true, ex: 180 });
  if (!claimed) return 0;
  let found: FoundAgency[];
  try {
    found = await agenciesNear(place);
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
