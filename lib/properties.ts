import { createHash, randomUUID } from "crypto";
import { redis } from "./redis";
import { agencyOf, getUser, type Agency } from "./users";
import { getSource, isSourceId, sourceAgency } from "./sources";
import type { Contact } from "./contacts";

import { PROPERTY_TYPES } from "./property-constants";
export { PROPERTY_TYPES };
export type PropertyType = (typeof PROPERTY_TYPES)[number];

// Approximate rates, only used to compare prices in different currencies.
export const USD_RATES: Record<string, number> = {
  USD: 1, EUR: 1.08, GBP: 1.27, BRL: 0.18, AED: 0.27, CAD: 0.73, AUD: 0.66, CHF: 1.13,
  MXN: 0.055, ARS: 0.001, CLP: 0.0011, COP: 0.00025, UYU: 0.025, JPY: 0.0067, CNY: 0.14, INR: 0.012, ZAR: 0.055,
};
export const CURRENCIES = Object.keys(USD_RATES);

export interface Property {
  id: string;
  agencyId: string;
  title: string;
  type: PropertyType;
  price: number;
  currency: string;
  bedrooms: number | null;
  area: number | null;
  address: string;
  city: string;
  country: string;
  description: string;
  images: string[];
  lat: number;
  lng: number;
  createdAt: string;
  updatedAt: string;
  /** Crawled listings: the page on the agency's own website. */
  url?: string;
  seenAt?: string;
  /** Who to talk to about this property (from the listing page). */
  contact?: Contact;
}

export interface PropertyWithAgency extends Property {
  agency: Agency;
  similar?: boolean;
  /** Set for visitors and free accounts: the contact details were removed (Pro only). */
  contactsLocked?: boolean;
  hasContact?: boolean;
}

export type PropertyInput = Omit<Property, "id" | "agencyId" | "createdAt" | "updatedAt" | "url" | "seenAt">;

const propKey = (id: string) => `prop:${id}`;
const ALL = "props:all";
const byAgency = (agencyId: string) => `agency:${agencyId}:props`;

export const usdPrice = (p: Pick<Property, "price" | "currency">) => p.price * (USD_RATES[p.currency] ?? 1);

/** Words that mean "for rent" in the languages the robot meets. Search to Sold is for buying only. */
export const RENTAL_WORDS =
  /(\b(alquiler|alquila|aluguel|alugar|aluga-se|locacao|loca[cç][aã]o|arrendamento|arriendo|affitto|affittasi|miete|mietwohnung|te huur|temporada)\b|\bfor[- ]rent\b|\bto[- ]rent\b|\bto[- ]let\b|[àa][- ]louer|\/month\b|per month|\/m[eê]s\b|por m[eê]s)/i;
export const SALE_WORDS = /\b(venda|vende-se|vendo|for sale|en venta|se vende|[àa] vendre|zu verkaufen|in vendita|te koop)\b|[àa] venda/i;
const MIN_SALE_USD = 4000; // lower "prices" are rents or mistakes

export function isLikelyRental(p: Pick<Property, "title" | "price" | "currency"> & { url?: string; description?: string }): boolean {
  if (usdPrice(p) < MIN_SALE_USD) return true;
  if (SALE_WORDS.test(p.title)) return false;
  return RENTAL_WORDS.test(`${p.title} ${p.url ?? ""}`);
}

/** Pages that list many properties ("290 imóveis à venda: Lisboa"), read by the robot as if they were one. */
export function isCatalog(p: Pick<Property, "title">): boolean {
  if (/^\s*(flats|penthouses|villas|apartments|houses|homes|properties|apartamentos|casas|terrenos|im[oó]veis|coberturas|pisos|viviendas|appartements|maisons)\s+(for sale|[àa] venda|en venta|[àa] vendre)/i.test(p.title)) return true;
  return /^\s*\d[\d.,]*\s+(im[oó]ve(l|is)|flats|penthouses|villas|apartamentos|casas|terrenos|coberturas|salas|lojas|propiedades|inmuebles|pisos|viviendas|properties|homes|houses|apartments|listings|results|biens|annonces|appartements|maisons|immobili|appartamenti|case|annunci|immobilien|wohnungen|h[aä]user)\b/i.test(p.title);
}

/** Takes out listings that turned out to be rentals (kept from before the robot learned to skip them). */
export async function purgeRentals(): Promise<number> {
  const ids = await redis().zrange<string[]>(ALL, 0, 4999);
  let n = 0;
  for (let i = 0; i < ids.length; i += 200) {
    for (const p of await loadMany(ids.slice(i, i + 200))) {
      if (p.url && isLikelyRental(p)) {
        await deleteProperty(p);
        n++;
      }
    }
  }
  return n;
}

export function parseInput(body: Record<string, unknown>): { data?: Omit<PropertyInput, "lat" | "lng"> & { lat?: number; lng?: number }; error?: string } {
  const str = (k: string, max = 200) => String(body[k] ?? "").trim().slice(0, max);
  const num = (k: string) => {
    const n = Number(body[k]);
    return body[k] === "" || body[k] === null || body[k] === undefined || !Number.isFinite(n) ? null : n;
  };
  const title = str("title", 120);
  const type = str("type") as PropertyType;
  const price = num("price");
  const currency = str("currency", 3).toUpperCase();
  const city = str("city", 80);
  const country = str("country", 80);
  const images = (Array.isArray(body.images) ? body.images : [])
    .map(String)
    .filter((u) => /^https:\/\/[a-z0-9.-]+\.public\.blob\.vercel-storage\.com\//i.test(u))
    .slice(0, 10);
  if (title.length < 3) return { error: "Give the property a title." };
  if (!PROPERTY_TYPES.includes(type)) return { error: "Choose the property type." };
  if (price === null || price <= 0) return { error: "Enter the price." };
  if (!CURRENCIES.includes(currency)) return { error: "Choose the currency." };
  if (!city || !country) return { error: "Enter the city and the country." };
  if (!images.length) return { error: "Add at least one photo." };
  const lat = num("lat");
  const lng = num("lng");
  const bedrooms = num("bedrooms");
  const area = num("area");
  return {
    data: {
      title, type, price, currency, city, country, images,
      bedrooms: bedrooms === null ? null : Math.max(0, Math.round(bedrooms)),
      area: area === null ? null : Math.max(0, area),
      address: str("address", 160),
      description: str("description", 3000),
      ...(lat !== null && lng !== null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : {}),
    },
  };
}

export async function getProperty(id: string): Promise<Property | null> {
  return (await redis().get<Property>(propKey(id))) ?? null;
}

export async function saveProperty(agencyId: string, input: PropertyInput, id?: string): Promise<Property> {
  const now = new Date().toISOString();
  const existing = id ? await getProperty(id) : null;
  const prop: Property = {
    ...input,
    id: existing?.id ?? randomUUID(),
    agencyId,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  const r = redis();
  await r.set(propKey(prop.id), prop);
  if (!existing) {
    await r.zadd(ALL, { score: Date.now(), member: prop.id });
    await r.sadd(byAgency(agencyId), prop.id);
  }
  return prop;
}

export async function deleteProperty(prop: Property): Promise<void> {
  const r = redis();
  await r.del(propKey(prop.id));
  await r.zrem(ALL, prop.id);
  await r.srem(byAgency(prop.agencyId), prop.id);
}

/** Adds or refreshes a listing found by the crawler. Its id comes from the page URL. */
export async function upsertCrawled(sourceId: string, input: PropertyInput, url: string): Promise<Property> {
  const id = "c" + createHash("sha1").update(url).digest("hex").slice(0, 20);
  const now = new Date().toISOString();
  const existing = await getProperty(id);
  const prop: Property = { ...input, id, agencyId: sourceId, url, createdAt: existing?.createdAt ?? now, updatedAt: now, seenAt: now };
  const r = redis();
  await r.set(propKey(id), prop);
  if (!existing) {
    await r.zadd(ALL, { score: Date.now(), member: id });
    await r.sadd(byAgency(sourceId), id);
  }
  return prop;
}

/** Removes a source's listings the crawler has not seen since `before` (sold or taken down). */
export async function removeStale(sourceId: string, before: string): Promise<number> {
  const props = await agencyProperties(sourceId);
  let n = 0;
  for (const p of props) {
    if ((p.seenAt ?? p.updatedAt) < before) {
      await deleteProperty(p);
      n++;
    }
  }
  return n;
}

export async function deleteAllOf(agencyId: string): Promise<void> {
  for (const p of await agencyProperties(agencyId)) await deleteProperty(p);
  await redis().del(byAgency(agencyId));
}

export async function loadMany(ids: string[]): Promise<Property[]> {
  if (!ids.length) return [];
  const rows = await redis().mget<(Property | null)[]>(...ids.map(propKey));
  return rows.filter((p): p is Property => !!p);
}

export async function agencyProperties(agencyId: string): Promise<Property[]> {
  const ids = await redis().smembers(byAgency(agencyId));
  return (await loadMany(ids)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

async function withAgencies(props: Property[]): Promise<PropertyWithAgency[]> {
  const cache = new Map<string, Agency | null>();
  const out: PropertyWithAgency[] = [];
  for (const p of props) {
    if (!cache.has(p.agencyId)) {
      if (isSourceId(p.agencyId)) {
        const src = await getSource(p.agencyId);
        cache.set(p.agencyId, src ? sourceAgency(src) : null);
      } else {
        const u = await getUser(p.agencyId);
        cache.set(p.agencyId, u ? agencyOf(u) : null);
      }
    }
    const agency = cache.get(p.agencyId);
    if (agency) out.push({ ...p, agency });
  }
  return out;
}

export async function withAgency(props: Property[]): Promise<PropertyWithAgency[]> {
  return withAgencies(props);
}

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const STOP = new Set(
  "a an the in on at of for to with and or under over near by from sale buy de da do das dos em no na para com e ou um uma venda comprar en el la los las y con por".split(" "),
);

export interface SearchFilters {
  query: string;
  type?: string;
  country?: string;
  maxPriceUsd?: number;
  minBedrooms?: number;
}

/** Text search over listed properties. When few match, similar ones (same country or type) are added. */
const toRad = (d: number) => (d * Math.PI) / 180;
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const h = Math.sin(toRad(b.lat - a.lat) / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(toRad(b.lng - a.lng) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/** Words of the query that are not property types or bedroom counts: usually the place. */
export function placeWords(query: string): string {
  return norm(query)
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2 && !STOP.has(t) && !(PROPERTY_TYPES as readonly string[]).includes(SYN[t] ?? t) && !/^\d+$/.test(t) && !NOISE.has(t))
    .join(" ");
}

const SYN: Record<string, string> = {
  flat: "apartment", apartamento: "apartment", apartamentos: "apartment", apartments: "apartment", condo: "apartment",
  villa: "house", casa: "house", casas: "house", houses: "house", home: "house", homes: "house",
  terreno: "land", terrenos: "land", lote: "land", plot: "land", fazenda: "farm", sitio: "farm", ranch: "farm",
  sala: "commercial", loja: "commercial", office: "commercial", galpao: "commercial",
  // Country names as people type them in Portuguese / Spanish -> as listings store them (English)
  brasil: "brazil", espanha: "spain", espana: "spain", italia: "italy", franca: "france", alemanha: "germany",
  grecia: "greece", irlanda: "ireland", holanda: "netherlands", suica: "switzerland", uruguai: "uruguay",
  paraguai: "paraguay", japao: "japan", inglaterra: "united kingdom", eua: "united states", usa: "united states",
};
const NOISE = new Set("bedroom bedrooms bed beds bd quarto quartos br property properties imovel imoveis cheap barato view vista".split(" "));

export async function searchListings(
  f: SearchFilters & {
    near?: { lat: number; lng: number; country?: string } | null;
    place?: { near: { lat: number; lng: number } | null; city: string; country: string | null; unknown: boolean } | null;
  },
  limit = 40,
): Promise<PropertyWithAgency[]> {
  const ids = await redis().zrange<string[]>(ALL, 0, 1999, { rev: true });
  const all = await loadMany(ids);

  const passes = (p: Property) =>
    !(p.url && (isLikelyRental(p) || isCatalog(p))) &&
    (!f.type || p.type === f.type) &&
    (!f.country || norm(p.country) === norm(f.country)) &&
    (!f.maxPriceUsd || usdPrice(p) <= f.maxPriceUsd) &&
    (!f.minBedrooms || (p.bedrooms ?? 0) >= f.minBedrooms);

  // A place was typed: results come from where it is on the map, not from matching words
  // (so "Madri", "Madrid" and "Madrid, Spain" all give Madrid, and nothing from other cities).
  if (f.place) {
    const pl = f.place;
    if (pl.unknown) return [];
    // "Apartment Lisbon": apartments first, the rest of the city after them.
    const wanted = norm(f.query).split(/[^a-z0-9]+/).map((t) => SYN[t] ?? t).find((t) => (PROPERTY_TYPES as readonly string[]).includes(t));
    const typeFirst = (list: Property[]) => (wanted ? [...list.filter((p) => p.type === wanted), ...list.filter((p) => p.type !== wanted)] : list);
    // The same listing on two pages of an agency's site shows only once.
    const seenAd = new Set<string>();
    const pool = all.filter(passes).filter((p) => {
      const k = [p.agencyId, norm(p.title), p.price, p.currency].join("|");
      return seenAd.has(k) ? false : !!seenAd.add(k);
    });
    const sameCountry = (p: Property) => !pl.country || norm(p.country) === norm(pl.country);
    if (pl.near && pl.city) {
      const near = pl.near;
      const d = (p: Property) => distanceKm(near, p);
      const byDist = pool.filter(sameCountry).sort((a, b) => d(a) - d(b));
      const exactHere = typeFirst(byDist.filter((p) => d(p) <= 30 || norm(p.city) === norm(pl.city!)));
      const around = byDist.filter((p) => !exactHere.includes(p) && d(p) <= 80).slice(0, 12);
      return [...(await withAgencies(exactHere.slice(0, limit))), ...(await withAgencies(around)).map((p) => ({ ...p, similar: true }))];
    }
    if (pl.country && !pl.city) return withAgencies(typeFirst(pool.filter(sameCountry)).slice(0, limit));
    return [];
  }

  const tokens = norm(f.query)
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2 && !STOP.has(t))
    .map((t) => SYN[t] ?? t);
  const score = (p: Property) => {
    const fields: [string, number][] = [
      [p.city, 4], [p.country, 3], [p.type, 3], [p.title, 2], [p.address, 1], [p.description, 1],
    ];
    let s = 0;
    for (const t of tokens) for (const [text, w] of fields) if (norm(text).includes(t)) s += w;
    return s;
  };

  const candidates = all.filter(passes);
  if (!tokens.length) return withAgencies(candidates.slice(0, limit));

  // Words that name a place (a city or country someone listed) must match for an exact result;
  // listings that only match the other words become "similar".
  const placeOf = (p: Property) => [norm(p.city), norm(p.country), norm(p.address)];
  const placeTokens = tokens.filter((t) => all.some((p) => placeOf(p).some((x) => x.includes(t))));
  const inPlace = (p: Property) => placeTokens.every((t) => placeOf(p).some((x) => x.includes(t)));
  // A type word ("house") must match the type; a word found in no listing at all (e.g. a city
  // nobody listed yet) means there is no exact result, only similar ones.
  const typeTokens = tokens.filter((t) => (PROPERTY_TYPES as readonly string[]).includes(t));
  const known = (t: string) =>
    all.some((p) => [p.city, p.country, p.type, p.title, p.address, p.description].some((x) => norm(x).includes(t)));
  const anyUnknown = tokens.some((t) => !known(t));
  const exact = (p: Property) => !anyUnknown && inPlace(p) && typeTokens.every((t) => p.type === t);

  const scored = candidates
    .map((p) => ({ p, s: score(p) }))
    .filter((x) => x.s > 0 && exact(x.p))
    .sort((a, b) => b.s - a.s);
  const matches = scored.map((x) => x.p);

  let similar: Property[] = [];
  if (matches.length < 8) {
    const seen = new Set(matches.map((p) => p.id));
    const countries = new Set(matches.map((p) => norm(p.country)));
    const types = new Set(matches.map((p) => p.type));
    // When nothing matched, compare the query words with countries and types.
    for (const p of candidates) {
      if (!matches.length && tokens.some((t) => norm(p.country).includes(t) || p.type.includes(t))) {
        countries.add(norm(p.country));
      }
    }
    // Closest to what was asked: near the place searched (or the exact results), same type, then by words.
    const ref =
      f.near ??
      (matches.length
        ? { lat: matches.reduce((a, p) => a + p.lat, 0) / matches.length, lng: matches.reduce((a, p) => a + p.lng, 0) / matches.length }
        : null);
    const wantType = typeTokens[0] ?? f.type;
    const rank = (p: Property) =>
      (ref ? distanceKm(ref, p) : 0) + (wantType && p.type !== wantType ? 800 : 0) - score(p) * 50;
    // When a place was searched, similar listings must be near it (up to 80 km), never in another country.
    // Without a map point, the country typed in the search (or of the exact results) is the limit.
    const typedCountries = new Set(
      all.map((p) => norm(p.country)).filter((c) => c && tokens.some((t) => c === t || c.includes(t) && t.length >= 4)),
    );
    for (const p of matches) typedCountries.add(norm(p.country));
    const nearEnough = (p: Property) =>
      f.near ? distanceKm(f.near, p) <= 80 : typedCountries.size ? typedCountries.has(norm(p.country)) : score(p) > 0;
    const pick = (ok: (p: Property) => boolean) =>
      candidates
        .filter((p) => !seen.has(p.id) && ok(p) && (ref !== null || score(p) > 0 || countries.has(norm(p.country)) || types.has(p.type)))
        .sort((a, b) => rank(a) - rank(b))
        .slice(0, 12);
    // Only listings really close to the place searched; nothing from far-away cities.
    similar = pick(nearEnough);
  }

  const results = await withAgencies([...matches.slice(0, limit)]);
  const extra = (await withAgencies(similar)).map((p) => ({ ...p, similar: true }));
  return [...results, ...extra];
}
