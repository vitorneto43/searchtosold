import { randomUUID } from "crypto";
import { redis } from "./redis";
import { agencyOf, getUser, type Agency } from "./users";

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
}

export interface PropertyWithAgency extends Property {
  agency: Agency;
  similar?: boolean;
}

export type PropertyInput = Omit<Property, "id" | "agencyId" | "createdAt" | "updatedAt">;

const propKey = (id: string) => `prop:${id}`;
const ALL = "props:all";
const byAgency = (agencyId: string) => `agency:${agencyId}:props`;

export const usdPrice = (p: Pick<Property, "price" | "currency">) => p.price * (USD_RATES[p.currency] ?? 1);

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

async function loadMany(ids: string[]): Promise<Property[]> {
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
      const u = await getUser(p.agencyId);
      cache.set(p.agencyId, u ? agencyOf(u) : null);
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
export async function searchListings(f: SearchFilters, limit = 40): Promise<PropertyWithAgency[]> {
  const ids = await redis().zrange<string[]>(ALL, 0, 1999, { rev: true });
  const all = await loadMany(ids);

  const passes = (p: Property) =>
    (!f.type || p.type === f.type) &&
    (!f.country || norm(p.country) === norm(f.country)) &&
    (!f.maxPriceUsd || usdPrice(p) <= f.maxPriceUsd) &&
    (!f.minBedrooms || (p.bedrooms ?? 0) >= f.minBedrooms);

  const SYN: Record<string, string> = {
    flat: "apartment", apartamento: "apartment", condo: "apartment", villa: "house", casa: "house", home: "house",
    terreno: "land", lote: "land", plot: "land", fazenda: "farm", sitio: "farm", ranch: "farm", sala: "commercial", loja: "commercial", office: "commercial",
  };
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
    similar = candidates
      .filter((p) => !seen.has(p.id) && (score(p) > 0 || countries.has(norm(p.country)) || types.has(p.type)))
      .sort((a, b) => score(b) - score(a))
      .slice(0, 12);
  }

  const results = await withAgencies([...matches.slice(0, limit)]);
  const extra = (await withAgencies(similar)).map((p) => ({ ...p, similar: true }));
  return [...results, ...extra];
}
