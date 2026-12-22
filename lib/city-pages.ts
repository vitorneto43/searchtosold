import { redis } from "./redis";
import { isCatalog, isLikelyRental, usdPrice, type Property } from "./properties";
import { formatPrice, photo } from "./property-constants";

// Pages for Google: /properties/portugal/lisboa and /properties/portugal/lisboa/apartment.
// Each page only exists while it has enough real listings (no empty or near-identical pages).
export const MIN_CITY = 8;
export const MIN_TYPE = 8;
const SITE = "https://www.searchtosold.net";
export const site = (path: string) => SITE + path;

export interface Item {
  id: string; type: string; price: number; currency: string; usd: number; bedrooms: number | null; area: number | null;
  city: string; photo: string; date: string;
}
export interface City { key: string; country: string; countryKey: string; name: string; items: Item[] }

export const slug = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

// The same city under its English and its local name
const CITY_ALIAS: Record<string, [string, string]> = {
  lisbon: ["lisboa", "Lisboa"], rome: ["roma", "Roma"], milan: ["milano", "Milano"], florence: ["firenze", "Firenze"], turin: ["torino", "Torino"],
  naples: ["napoli", "Napoli"], venice: ["venezia", "Venezia"], genoa: ["genova", "Genova"], munich: ["munchen", "München"], cologne: ["koln", "Köln"],
  seville: ["sevilla", "Sevilla"], nuremberg: ["nurnberg", "Nürnberg"],
};
const COUNTRY_ALIAS: Record<string, string> = { Italia: "Italy", Brasil: "Brazil", España: "Spain", Deutschland: "Germany", USA: "United States" };
const small = new Set(["de", "da", "do", "das", "dos", "del", "la", "di", "e", "y", "sur", "of", "the"]);
const nice = (s: string) =>
  s === s.toUpperCase() || s === s.toLowerCase()
    ? s.toLowerCase().split(/(\s+|-)/).map((w, i) => (i && small.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join("")
    : s;

let memo: { at: number; cities: Promise<City[]> } | null = null;

/** Every city with enough listings, biggest first. Kept in memory for 30 minutes. */
export function allCities(): Promise<City[]> {
  if (!memo || Date.now() - memo.at > 30 * 60_000) {
    const cities = load();
    memo = { at: Date.now(), cities };
    cities.catch(() => { memo = null; });
  }
  return memo.cities;
}

async function load(): Promise<City[]> {
  const r = redis();
  const ids = await r.zrange<string[]>("props:all", 0, 9999, { rev: true });
  const map = new Map<string, City & { names: Map<string, number> }>();
  const seen = new Set<string>();
  for (let i = 0; i < ids.length; i += 300) {
    const rows = await r.mget<(Property | null)[]>(...ids.slice(i, i + 300).map((id) => `prop:${id}`));
    for (const p of rows) {
      if (!p?.city || !p.country || !p.images?.length || !(p.price > 0)) continue;
      if (p.url && (isLikelyRental(p) || isCatalog(p))) continue;
      const dup = [p.agencyId, p.price, p.currency, p.area, p.title].join("|");
      if (seen.has(dup)) continue;
      seen.add(dup);
      const country = COUNTRY_ALIAS[p.country] ?? p.country;
      const raw = nice(p.city.trim()), alias = CITY_ALIAS[slug(raw)];
      const key = alias?.[0] ?? slug(raw), name = alias?.[1] ?? raw, countryKey = slug(country);
      if (!key || !countryKey) continue;
      const id = `${countryKey}/${key}`;
      if (!map.has(id)) map.set(id, { key, country, countryKey, name, items: [], names: new Map() });
      const c = map.get(id)!;
      c.names.set(name, (c.names.get(name) ?? 0) + 1);
      c.items.push({
        id: p.id, type: p.type, price: p.price, currency: p.currency, usd: usdPrice(p), bedrooms: p.bedrooms, area: p.area && p.area >= 15 ? p.area : null,
        city: name, photo: photo(p), date: p.updatedAt,
      });
    }
  }
  // Typing errors in the source ads (a flat for R$ 369 million, or with 9,267 m²) would spoil the numbers of the page
  for (const c of map.values()) {
    const byType = new Map<string, number[]>();
    for (const i of c.items) byType.set(i.type, [...(byType.get(i.type) ?? []), i.usd]);
    const mid = new Map([...byType].map(([t, v]) => [t, v.length >= 5 ? median(v) : 0]));
    c.items = c.items.filter((i) => { const m = mid.get(i.type)!; return !m || (i.usd < m * 25 && i.usd > m / 25); });
    for (const i of c.items) if (i.type === "apartment" && i.area && i.area > 1200) i.area = null;
  }
  return [...map.values()]
    .filter((c) => c.items.length >= MIN_CITY)
    .map(({ names, ...c }) => ({ ...c, name: [...names].sort((a, b) => b[1] - a[1])[0][0] }))
    .sort((a, b) => b.items.length - a.items.length);
}

/** Types with enough listings to deserve their own page, unless that page would repeat the city page. */
export function typesOf(c: City): { type: string; n: number }[] {
  const n = new Map<string, number>();
  for (const i of c.items) if (i.type !== "other") n.set(i.type, (n.get(i.type) ?? 0) + 1);
  return [...n].map(([type, k]) => ({ type, n: k })).filter((x) => x.n >= MIN_TYPE && x.n <= c.items.length * 0.9).sort((a, b) => b.n - a.n);
}

export interface Stats { currency: string; min: number; max: number; median: number; perM2: number | null; n: number }
const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** Prices in the currency most listings use. */
export function statsOf(items: Item[]): Stats {
  const count = new Map<string, number>();
  for (const i of items) count.set(i.currency, (count.get(i.currency) ?? 0) + 1);
  const currency = [...count].sort((a, b) => b[1] - a[1])[0][0];
  const list = items.filter((i) => i.currency === currency);
  const prices = list.map((i) => i.price), m2 = list.filter((i) => i.area && i.type !== "land" && i.type !== "farm").map((i) => i.price / i.area!);
  return { currency, n: list.length, min: Math.min(...prices), max: Math.max(...prices), median: median(prices), perM2: m2.length >= 8 ? median(m2) : null };
}

type L = "en" | "pt" | "es" | "fr" | "it" | "de";
const LANG: Record<string, L> = { brazil: "pt", portugal: "pt", spain: "es", mexico: "es", argentina: "es", uruguay: "es", chile: "es", colombia: "es", france: "fr", italy: "it", germany: "de", austria: "de" };
export const langOf = (countryKey: string): L => LANG[countryKey] ?? "en";
export const LOCALE: Record<L, string> = { en: "en-US", pt: "pt-BR", es: "es-ES", fr: "fr-FR", it: "it-IT", de: "de-DE" };

interface Texts {
  types: Record<string, string>; one: Record<string, string>; h: (what: string, city: string) => string; all: string;
  desc: (n: number, what: string, city: string, min: string, med: string) => string;
  n: string; med: string; range: string; m2: string; note: string; filter: string; others: string; search: string; beds: (n: number) => string; free: string; country: Record<string, string>;
}
export const TEXT: Record<L, Texts> = {
  en: { types: { apartment: "Apartments", house: "Houses", land: "Land", commercial: "Commercial properties", farm: "Farms" }, one: { apartment: "Apartment", house: "House", land: "Land", commercial: "Commercial", farm: "Farm", other: "Property" }, all: "Properties",
    h: (w, c) => `${w} for sale in ${c}`, desc: (n, w, c, min, med) => `${n} ${w.toLowerCase()} for sale in ${c} and nearby, from ${min}. Median asking price: ${med}. Photos, prices and direct contact with the seller.`,
    n: "for sale", med: "median price", range: "price range", m2: "median per m²", note: "Asking prices of the listings on Search to Sold, in and around the city.", filter: "By type", others: "Other cities", search: "See on the 3D globe", beds: (n) => `${n} bd`, free: "Create a free account and see 1 seller's contact at no cost.", country: {} },
  pt: { types: { apartment: "Apartamentos", house: "Casas", land: "Terrenos", commercial: "Imóveis comerciais", farm: "Fazendas e sítios" }, one: { apartment: "Apartamento", house: "Casa", land: "Terreno", commercial: "Comercial", farm: "Fazenda ou sítio", other: "Imóvel" }, all: "Imóveis",
    h: (w, c) => `${w} à venda em ${c}`, desc: (n, w, c, min, med) => `${n} ${w.toLowerCase()} à venda em ${c} e região, a partir de ${min}. Preço mediano: ${med}. Fotos, preços e contato direto com o vendedor.`,
    n: "à venda", med: "preço mediano", range: "faixa de preço", m2: "mediana por m²", note: "Preços pedidos nos anúncios do Search to Sold, na cidade e região.", filter: "Por tipo", others: "Outras cidades", search: "Ver no globo 3D", beds: (n) => `${n} ${n === 1 ? "quarto" : "quartos"}`, free: "Crie uma conta grátis e veja 1 contato de vendedor sem pagar.", country: { Brazil: "Brasil", Spain: "Espanha", France: "França", Italy: "Itália", Germany: "Alemanha", "United States": "Estados Unidos" } },
  es: { types: { apartment: "Pisos y apartamentos", house: "Casas", land: "Terrenos", commercial: "Locales comerciales", farm: "Fincas" }, one: { apartment: "Piso", house: "Casa", land: "Terreno", commercial: "Comercial", farm: "Finca", other: "Inmueble" }, all: "Inmuebles",
    h: (w, c) => `${w} en venta en ${c}`, desc: (n, w, c, min, med) => `${n} ${w.toLowerCase()} en venta en ${c} y alrededores, desde ${min}. Precio mediano: ${med}. Fotos, precios y contacto directo con el vendedor.`,
    n: "en venta", med: "precio mediano", range: "rango de precios", m2: "mediana por m²", note: "Precios pedidos en los anuncios de Search to Sold, en la ciudad y alrededores.", filter: "Por tipo", others: "Otras ciudades", search: "Ver en el globo 3D", beds: (n) => `${n} hab.`, free: "Crea una cuenta gratis y ve 1 contacto de vendedor sin pagar.", country: { Spain: "España", Brazil: "Brasil", France: "Francia", Italy: "Italia", Germany: "Alemania", "United States": "Estados Unidos" } },
  fr: { types: { apartment: "Appartements", house: "Maisons", land: "Terrains", commercial: "Locaux commerciaux", farm: "Fermes" }, one: { apartment: "Appartement", house: "Maison", land: "Terrain", commercial: "Local commercial", farm: "Ferme", other: "Bien" }, all: "Biens immobiliers",
    h: (w, c) => `${w} à vendre à ${c}`, desc: (n, w, c, min, med) => `${n} ${w.toLowerCase()} à vendre à ${c} et alentours, à partir de ${min}. Prix médian : ${med}. Photos, prix et contact direct avec le vendeur.`,
    n: "à vendre", med: "prix médian", range: "fourchette de prix", m2: "médiane au m²", note: "Prix demandés dans les annonces de Search to Sold, dans la ville et ses alentours.", filter: "Par type", others: "Autres villes", search: "Voir sur le globe 3D", beds: (n) => `${n} ch.`, free: "Créez un compte gratuit et voyez 1 contact de vendeur sans payer.", country: { Spain: "Espagne", Brazil: "Brésil", Italy: "Italie", Germany: "Allemagne", "United States": "États-Unis" } },
  it: { types: { apartment: "Appartamenti", house: "Case", land: "Terreni", commercial: "Immobili commerciali", farm: "Aziende agricole" }, one: { apartment: "Appartamento", house: "Casa", land: "Terreno", commercial: "Commerciale", farm: "Azienda agricola", other: "Immobile" }, all: "Immobili",
    h: (w, c) => `${w} in vendita a ${c}`, desc: (n, w, c, min, med) => `${n} ${w.toLowerCase()} in vendita a ${c} e dintorni, da ${min}. Prezzo mediano: ${med}. Foto, prezzi e contatto diretto con il venditore.`,
    n: "in vendita", med: "prezzo mediano", range: "fascia di prezzo", m2: "mediana al m²", note: "Prezzi richiesti negli annunci di Search to Sold, in città e dintorni.", filter: "Per tipo", others: "Altre città", search: "Vedi sul globo 3D", beds: (n) => `${n} cam.`, free: "Crea un account gratuito e vedi 1 contatto di un venditore senza pagare.", country: { Italy: "Italia", Spain: "Spagna", Brazil: "Brasile", France: "Francia", Germany: "Germania", Portugal: "Portogallo", "United States": "Stati Uniti" } },
  de: { types: { apartment: "Wohnungen", house: "Häuser", land: "Grundstücke", commercial: "Gewerbeimmobilien", farm: "Bauernhöfe" }, one: { apartment: "Wohnung", house: "Haus", land: "Grundstück", commercial: "Gewerbe", farm: "Bauernhof", other: "Immobilie" }, all: "Immobilien",
    h: (w, c) => `${w} zum Verkauf in ${c}`, desc: (n, w, c, min, med) => `${n} ${w} zum Verkauf in ${c} und Umgebung, ab ${min}. Medianpreis: ${med}. Fotos, Preise und direkter Kontakt zum Verkäufer.`,
    n: "zum Verkauf", med: "Medianpreis", range: "Preisspanne", m2: "Median pro m²", note: "Angebotspreise der Anzeigen auf Search to Sold, in der Stadt und Umgebung.", filter: "Nach Typ", others: "Weitere Städte", search: "Auf dem 3D-Globus ansehen", beds: (n) => `${n} Schlafzi.`, free: "Kostenloses Konto erstellen und 1 Verkäuferkontakt gratis sehen.", country: { Germany: "Deutschland", Spain: "Spanien", Brazil: "Brasilien", France: "Frankreich", Italy: "Italien", "United States": "USA" } },
};

export function money(v: number, currency: string, l: L): string {
  try { return new Intl.NumberFormat(LOCALE[l], { style: "currency", currency, maximumFractionDigits: 0 }).format(Math.round(v)); }
  catch { return formatPrice(v, currency); }
}
export const cityPath = (c: Pick<City, "countryKey" | "key">, type?: string) => `/properties/${c.countryKey}/${c.key}${type ? `/${type}` : ""}`;
/** Data for search engines, safe inside a script tag. */
export const ld = (o: unknown) => ({ __html: JSON.stringify(o).replace(/</g, "\\u003c") });
