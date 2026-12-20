/**
 * Polite crawler for real-estate websites.
 * - Follows robots.txt (Disallow / Allow / Crawl-delay) and identifies itself.
 * - Finds listing pages through the site's sitemaps, or by following links from the start page.
 * - Reads each listing from the page's structured data (schema.org JSON-LD), with Open Graph as a fallback.
 * - Stores title, price, location, photo links and the original URL; photos stay on the agency's site.
 */
import { CURRENCIES, PROPERTY_TYPES, RENTAL_WORDS, SALE_WORDS, removeStale, upsertCrawled, type PropertyInput, type PropertyType } from "./properties";
import { geocodeCached } from "./geocode";
import { listSources, saveSource, setSourceStatus, type Source } from "./sources";
import { redis } from "./redis";
import { extractContacts, hasContact, type Contact } from "./contacts";

export const BOT_NAME = "SearchToSoldBot";
export const USER_AGENT = `Mozilla/5.0 (compatible; ${BOT_NAME}/1.0; +https://www.searchtosold.net/bot)`;
const MAX_BYTES = 3_000_000;
const STALE_DAYS = 30;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function fetchText(url: string, timeoutMs = 15000): Promise<{ status: number; text: string; type: string; finalUrl: string } | null> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.5" },
      redirect: "follow",
      signal: AbortSignal.timeout(timeoutMs),
    });
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok) return { status: res.status, text: "", type, finalUrl: res.url || url };
    if (!/html|xml|text\/plain/i.test(type) && !/\.(xml|txt)(\?|$)/i.test(url)) return { status: res.status, text: "", type, finalUrl: res.url || url };
    const buf = await res.arrayBuffer();
    let bytes = new Uint8Array(buf.byteLength > MAX_BYTES ? buf.slice(0, MAX_BYTES) : buf);
    // Gzipped sitemaps (.xml.gz)
    if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
      const { gunzipSync } = await import("zlib");
      bytes = new Uint8Array(gunzipSync(bytes));
    }
    return { status: res.status, text: decodeHtml(bytes, type), type, finalUrl: res.url || url };
  } catch {
    return null;
  }
}

/** Many older sites (common in Brazil and Latin America) are in ISO-8859-1 / Windows-1252, not UTF-8: "Ã§" instead of "ç". */
function decodeHtml(bytes: Uint8Array, type: string): string {
  const head = new TextDecoder("latin1").decode(bytes.slice(0, 4000));
  let charset = (type.match(/charset=["']?([\w-]+)/i)?.[1] ?? head.match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1] ?? "utf-8").toLowerCase();
  if (charset === "iso-8859-1" || charset === "latin1") charset = "windows-1252";
  try {
    const text = new TextDecoder(charset).decode(bytes);
    // Declared UTF-8 but full of replacement characters: it was really Latin-1.
    if (charset.startsWith("utf") && (text.match(/\uFFFD/g)?.length ?? 0) > 20) return new TextDecoder("windows-1252").decode(bytes);
    return text;
  } catch {
    return new TextDecoder("utf-8").decode(bytes);
  }
}

/* ---------------- robots.txt ---------------- */

export interface Robots {
  allowed(url: string): boolean;
  delayMs: number;
  sitemaps: string[];
}

export function parseRobots(text: string): Robots {
  type Group = { agents: string[]; rules: { allow: boolean; path: string }[]; delay?: number };
  const groups: Group[] = [];
  const sitemaps: string[] = [];
  let current: Group | null = null;
  let lastWasAgent = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim();
    const m = line.match(/^([a-z-]+)\s*:\s*(.*)$/i);
    if (!m) continue;
    const field = m[1].toLowerCase();
    const value = m[2].trim();
    if (field === "sitemap") {
      if (value) sitemaps.push(value);
      continue;
    }
    if (field === "user-agent") {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!current) continue;
    if (field === "disallow" || field === "allow") {
      if (field === "disallow" && !value) continue; // empty Disallow = allow all
      current.rules.push({ allow: field === "allow", path: value });
    } else if (field === "crawl-delay") {
      const d = Number(value);
      if (Number.isFinite(d)) current.delay = d;
    }
  }
  const bot = BOT_NAME.toLowerCase();
  const group =
    groups.find((g) => g.agents.some((a) => a !== "*" && bot.includes(a))) ?? groups.find((g) => g.agents.includes("*"));
  const rules = group?.rules ?? [];
  const toRegex = (path: string) =>
    new RegExp("^" + path.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\\\$$/, "$"));
  const compiled = rules.map((r) => ({ ...r, re: toRegex(r.path), len: r.path.length }));
  return {
    sitemaps,
    delayMs: Math.min(30, group?.delay ?? 0) * 1000,
    allowed(url: string) {
      let path: string;
      try {
        const u = new URL(url);
        path = u.pathname + u.search;
      } catch {
        return false;
      }
      let best: { allow: boolean; len: number } | null = null;
      for (const r of compiled) {
        if (r.re.test(path) && (!best || r.len > best.len || (r.len === best.len && r.allow))) best = r;
      }
      return best ? best.allow : true;
    },
  };
}

async function loadRobots(origin: string): Promise<Robots> {
  const res = await fetchText(`${origin}/robots.txt`, 10000);
  if (res && res.status >= 200 && res.status < 300) return parseRobots(res.text);
  // 4xx: no robots.txt, everything allowed. 5xx / network error: stay away for now.
  if (res && res.status >= 400 && res.status < 500) return parseRobots("");
  return { allowed: () => false, delayMs: 0, sitemaps: [] };
}

/* ---------------- HTML helpers ---------------- */

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
export function decodeEntities(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);
}
const stripTags = (s: string) => decodeEntities(s.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();

function metaTags(html: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of html.matchAll(/<meta\s+[^>]*>/gi)) {
    const tag = m[0];
    const key = tag.match(/(?:property|name|itemprop)\s*=\s*["']([^"']+)["']/i)?.[1]?.toLowerCase();
    const content = tag.match(/content\s*=\s*["']([^"']*)["']/i)?.[1];
    if (key && content !== undefined && !(key in out)) out[key] = decodeEntities(content).trim();
  }
  return out;
}

export function extractLinks(html: string, base: string): string[] {
  const out = new Set<string>();
  for (const m of html.matchAll(/<a\s[^>]*href\s*=\s*["']([^"'#]+)["']/gi)) {
    try {
      const u = new URL(decodeEntities(m[1]), base);
      if (/^https?:$/.test(u.protocol)) {
        u.hash = "";
        out.add(u.toString());
      }
    } catch {}
  }
  return [...out];
}

/* ---------------- listing extraction ---------------- */

type Json = Record<string, unknown>;
const asArray = <T>(v: T | T[] | undefined | null): T[] => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);
const typesOf = (n: Json) => asArray(n["@type"] as string | string[]).map((t) => String(t).toLowerCase());

const LISTING_TYPES = new Set([
  "realestatelisting", "offer", "product", "residence", "accommodation", "house", "singlefamilyresidence",
  "apartment", "apartmentcomplex", "place", "landform", "gatedresidencecommunity", "suite", "room", "individualproduct",
]);

function jsonLdNodes(html: string): Json[] {
  const nodes: Json[] = [];
  const walk = (v: unknown, depth = 0) => {
    if (depth > 6 || !v || typeof v !== "object") return;
    if (Array.isArray(v)) return v.forEach((x) => walk(x, depth + 1));
    const o = v as Json;
    nodes.push(o);
    if (o["@graph"]) walk(o["@graph"], depth + 1);
  };
  for (const m of html.matchAll(/<script[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      walk(JSON.parse(m[1].trim().replace(/^<!--|-->$/g, "")));
    } catch {
      // broken JSON-LD on the page: skip it
    }
  }
  return nodes;
}

function num(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string") return null;
  const negative = /^\s*-/.test(v);
  let s = v.replace(/[^\d.,]/g, "");
  if (!s) return null;
  // "1.250.000,00" / "1,250,000.00" / "390.000" / "390,000"
  const lastDot = s.lastIndexOf(".");
  const lastComma = s.lastIndexOf(",");
  if (lastDot > -1 && lastComma > -1) {
    s = lastComma > lastDot ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (lastComma > -1) {
    s = /,\d{3}$/.test(s) ? s.replace(/,/g, "") : s.replace(",", ".");
  } else if (lastDot > -1 && /\.\d{3}$/.test(s) && (s.match(/\./g) ?? []).length >= 1) {
    s = s.replace(/\./g, "");
  }
  const n = Number(s) * (negative ? -1 : 1);
  return Number.isFinite(n) ? n : null;
}

const str = (v: unknown): string => (typeof v === "string" ? decodeEntities(v).trim() : typeof v === "number" ? String(v) : "");

function images(v: unknown, base: string): string[] {
  const out: string[] = [];
  for (const x of asArray(v as unknown)) {
    const u = typeof x === "string" ? x : x && typeof x === "object" ? str((x as Json).url ?? (x as Json).contentUrl) : "";
    if (!u) continue;
    try {
      const abs = new URL(u, base);
      if (abs.protocol === "https:" || abs.protocol === "http:") out.push(abs.toString());
    } catch {}
  }
  return out;
}

function guessType(text: string): PropertyType {
  const t = text.toLowerCase();
  if (/apartment|apartamento|flat|\bcondo\b|studio|loft|penthouse|cobertura|kitnet|piso|appartement|wohnung/.test(t)) return "apartment";
  if (/\bland\b|terreno|\blote\b|\bplot\b|terrain|solar\b/.test(t)) return "land";
  if (/farm|fazenda|s[ií]tio|ch[aá]cara|ranch|quinta|finca/.test(t)) return "farm";
  if (/commercial|comercial|office|escrit[oó]rio|\bloja\b|\bsala\b|warehouse|galp[aã]o|retail|shop/.test(t)) return "commercial";
  if (/house|casa|villa|moradia|sobrado|home|residence|bungalow|maison|chalet|townhouse/.test(t)) return "house";
  return "other";
}

const COUNTRY_CODES: Record<string, string> = {
  BR: "Brazil", PT: "Portugal", ES: "Spain", US: "United States", GB: "United Kingdom", UK: "United Kingdom", FR: "France",
  IT: "Italy", DE: "Germany", AE: "United Arab Emirates", AR: "Argentina", UY: "Uruguay", CL: "Chile", MX: "Mexico",
  CO: "Colombia", CA: "Canada", AU: "Australia", CH: "Switzerland", NL: "Netherlands", IE: "Ireland", PY: "Paraguay",
};
const countryName = (v: string) => COUNTRY_CODES[v.toUpperCase()] ?? v;


/* ---------- reading the visible page (most agency sites have no structured data) ---------- */

const COUNTRY_CURRENCY: Record<string, string> = {
  Brazil: "BRL", Portugal: "EUR", Spain: "EUR", France: "EUR", Italy: "EUR", Germany: "EUR", Netherlands: "EUR", Ireland: "EUR",
  "United States": "USD", "United Kingdom": "GBP", "United Arab Emirates": "AED", Argentina: "ARS", Uruguay: "UYU", Chile: "CLP",
  Mexico: "MXN", Colombia: "COP", Canada: "CAD", Australia: "AUD", Switzerland: "CHF", Paraguay: "USD",
};
const SYMBOLS: [RegExp, string][] = [[/^R\$$/i, "BRL"], [/^US\$|^USD$/i, "USD"], [/^€$|^EUR$/i, "EUR"], [/^£$|^GBP$/i, "GBP"], [/^BRL$/i, "BRL"], [/^AED$/i, "AED"], [/^\$$/, ""]];

/** "390.000,00" / "390,000" / "390 000" / "1.250.000" -> number */
export function parseAmount(raw: string): number | null {
  let t = raw.replace(/[\s\u00a0]/g, "");
  t = t.replace(/[.,](\d{2})$/, (m, d) => "#" + d); // decimals
  t = t.replace(/[.,]/g, "").replace("#", ".");
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** Text of the page without scripts, menus and footers, with the h1 position. */
function visibleText(html: string): string {
  return stripTags(
    html
      .replace(/<(script|style|noscript|svg|template)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<(nav|footer|header)\b[\s\S]*?<\/\1>/gi, " "),
  );
}

const PRICE_RE = /(R\$|US\$|USD|EUR|BRL|GBP|AED|€|£|\$)\s?(\d{1,3}(?:[.,\s\u00a0]\d{3})+(?:[.,]\d{2})?|\d{4,10}(?:[.,]\d{2})?)|(\d{1,3}(?:[.,\s\u00a0]\d{3})+|\d{4,10})(?:[.,]\d{2})?\s?(€|EUR|£)/gi;
const NOT_PRICE_BEFORE = /(condom[ií]nio|iptu|taxa|comunidad|ibi|cuota|seguro|entrada|parcela|fee|tax|hoa|aluguel|alquiler|rent|desde|a partir)\W*$/i;
const PER_MONTH_AFTER = /^\s*(\/\s*(m[eê]s|mes|month|mo)\b|al mes|por m[eê]s|mensais|mensual|per month|pcm)/i;

export function readVisible(html: string, url: string, fallbackCurrency: string) {
  const text = visibleText(html);
  const h1 = stripTags(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] ?? "");
  // Prices on the page: a listing page has one main price (lists and home pages have many).
  const prices: { value: number; currency: string; at: number; monthly: boolean }[] = [];
  for (const m of text.matchAll(PRICE_RE)) {
    const sym = m[1] ?? m[4] ?? "";
    const value = parseAmount(m[2] ?? m[3] ?? "");
    if (value === null || value < 1000) continue;
    const before = text.slice(Math.max(0, m.index! - 25), m.index);
    if (NOT_PRICE_BEFORE.test(before)) continue;
    const after = text.slice(m.index! + m[0].length, m.index! + m[0].length + 20);
    let currency = SYMBOLS.find(([re]) => re.test(sym.trim()))?.[1] ?? "";
    currency ||= fallbackCurrency;
    prices.push({ value, currency, at: m.index!, monthly: PER_MONTH_AFTER.test(after) });
  }
  // Brazilian / Portuguese short forms: "R$ 450 mil", "R$ 1,2 milhão", "R$ 2 milhões".
  for (const m of text.matchAll(/R\$\s?(\d{1,3}(?:[.,]\d{1,3})?)\s?(mil|milh[ãa]o|milh[õo]es)\b/gi)) {
    const base = Number(m[1].replace(/\./g, "").replace(",", "."));
    if (!Number.isFinite(base)) continue;
    const value = Math.round(base * (/^mil$/i.test(m[2]) ? 1_000 : 1_000_000));
    const before = text.slice(Math.max(0, m.index! - 25), m.index);
    if (value < 1000 || NOT_PRICE_BEFORE.test(before)) continue;
    prices.push({ value, currency: "BRL", at: m.index!, monthly: false });
  }
  prices.sort((a, b) => a.at - b.at);
  const distinct = new Set(prices.map((p) => p.value));
  const h1At = h1 ? text.indexOf(h1.slice(0, 40)) : -1;
  // The main price: the first one after the title (or the first on the page).
  const main = prices.find((p) => p.at >= h1At) ?? prices[0];
  const num = (re: RegExp) => {
    const m = text.match(re);
    return m ? Number(m[1]) : null;
  };
  const bedrooms = num(/\b(\d{1,2})\s*(?:quartos?|dormit[oó]rios?|dorms?\.?|su[ií]tes?|habitaci[oó]n(?:es)?|hab\.|dormitorios?|bedrooms?|beds?|chambres?|camere|zimmer|slaapkamers?)\b/i);
  const areaM = text.match(/\b(\d{2,5}(?:[.,]\d{1,2})?)\s*(?:m²|m2|mts2|metros quadrados|metros cuadrados)/i);
  const area = areaM ? Math.round(Number(areaM[1].replace(",", "."))) : null;
  // Photos: big pictures of the page (logos, icons and banners skipped).
  const imgs: string[] = [];
  for (const m of html.matchAll(/<(?:img|source)\b[^>]*?(?:data-src|data-lazy-src|data-original|src|srcset)\s*=\s*["']([^"'\s]+)/gi)) {
    const u = decodeEntities(m[1]);
    if (!/\.(jpe?g|webp|png)(\?|$)/i.test(u) || /logo|icon|avatar|sprite|banner|placeholder|loading|whats|flag|selo|marca|thumb_?\d{2}x/i.test(u)) continue;
    try {
      imgs.push(new URL(u, url).toString());
    } catch {}
    if (imgs.length >= 15) break;
  }
  return { text, h1, main, manyPrices: distinct.size > 6, bedrooms, area, imgs };
}

export interface Extracted {
  input: Omit<PropertyInput, "lat" | "lng">;
  contact: Contact;
  lat?: number;
  lng?: number;
}

/** Reads one listing from a page. Returns null when the page is not a single listing with a price. */
export function extractListing(html: string, url: string, src: Pick<Source, "city" | "country" | "currency">): Extracted | null {
  const nodes = jsonLdNodes(html);
  const meta = metaTags(html);

  let title = "", description = "", price: number | null = null, currency = "";
  let street = "", city = "", country = "", typeText = "";
  let bedrooms: number | null = null, area: number | null = null;
  let lat: number | undefined, lng: number | undefined;
  let imgs: string[] = [];

  const candidates = nodes.filter((n) => typesOf(n).some((t) => LISTING_TYPES.has(t)));
  const priced = candidates.filter((n) => typesOf(n).includes("offer") || n.offers || n.price);
  // A listing page has one main priced item; list pages have many, which we skip.
  if (priced.length > 3) return null;

  const readAddress = (a: unknown) => {
    for (const x of asArray(a as unknown)) {
      if (typeof x === "string") {
        if (!street) street = decodeEntities(x);
        continue;
      }
      if (!x || typeof x !== "object") continue;
      const o = x as Json;
      street ||= str(o.streetAddress);
      city ||= str(o.addressLocality) || str(o.addressRegion);
      const c = o.addressCountry;
      country ||= typeof c === "object" && c ? str((c as Json).name) : str(c);
    }
  };
  const readGeo = (g: unknown) => {
    for (const x of asArray(g as unknown)) {
      if (!x || typeof x !== "object") continue;
      const la = num((x as Json).latitude), lo = num((x as Json).longitude);
      if (la !== null && lo !== null && Math.abs(la) <= 90 && Math.abs(lo) <= 180 && !(la === 0 && lo === 0)) {
        lat ??= la;
        lng ??= lo;
      }
    }
  };
  const readOffer = (o: unknown) => {
    for (const x of asArray(o as unknown)) {
      if (!x || typeof x !== "object") continue;
      const of = x as Json;
      price ??= num(of.price) ?? num(of.lowPrice) ?? num((of.priceSpecification as Json | undefined)?.price);
      currency ||= str(of.priceCurrency) || str((of.priceSpecification as Json | undefined)?.priceCurrency);
      if (of.itemOffered) readItem(of.itemOffered);
    }
  };
  const readItem = (it: unknown) => {
    for (const x of asArray(it as unknown)) {
      if (!x || typeof x !== "object") continue;
      const n = x as Json;
      title ||= str(n.name);
      description ||= str(n.description);
      typeText += " " + typesOf(n).join(" ");
      imgs.push(...images(n.image ?? n.photo, url));
      readAddress(n.address ?? (n.location as Json | undefined)?.address);
      readGeo(n.geo ?? (n.location as Json | undefined)?.geo);
      bedrooms ??= num(n.numberOfBedrooms) ?? num(n.numberOfRooms);
      const fs = n.floorSize as Json | undefined;
      if (area === null && fs) {
        const v = num(fs.value ?? fs);
        const unit = str(fs.unitCode).toUpperCase();
        if (v !== null) area = unit === "FTK" || unit === "SQFT" ? Math.round(v * 0.0929) : v;
      }
      if (n.offers) readOffer(n.offers);
      if (n.price) {
        price ??= num(n.price);
        currency ||= str(n.priceCurrency);
      }
      if (n.about) readItem(n.about);
      if (n.mainEntity) readItem(n.mainEntity);
      if (n.containsPlace) readItem(n.containsPlace);
    }
  };

  // Prefer the real-estate listing node, then offers, then any matching node.
  const order = [...candidates].sort((a, b) => {
    const w = (n: Json) => (typesOf(n).includes("realestatelisting") ? 0 : n.offers || n.price ? 1 : 2);
    return w(a) - w(b);
  });
  for (const n of order) {
    if (typesOf(n).includes("offer")) readOffer(n);
    else readItem(n);
  }

  // Open Graph / meta fallback
  title ||= meta["og:title"] || stripTags(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "");
  description ||= meta["og:description"] || meta["description"] || "";
  price ??= num(meta["product:price:amount"] ?? meta["og:price:amount"] ?? meta["price"]);
  currency ||= meta["product:price:currency"] || meta["og:price:currency"] || meta["pricecurrency"] || "";
  if (!imgs.length && meta["og:image"]) imgs = images(meta["og:image"], url);
  city ||= meta["og:locality"] || "";
  country ||= meta["og:country-name"] || "";
  if (lat === undefined) {
    const la = num(meta["place:location:latitude"] ?? meta["og:latitude"]);
    const lo = num(meta["place:location:longitude"] ?? meta["og:longitude"]);
    if (la !== null && lo !== null) {
      lat = la;
      lng = lo;
    }
  }

  // The page does not say its city: it must at least mention the agency's city (portals list many cities).
  const fold = (x: string) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  // (The start of the name is enough, so Lisbon/Lisboa or Sevilla/Seville both match.)
  const cityName = fold(src.city.split(/[,/]/)[0].trim());
  const cityStem = cityName.length > 5 ? cityName.slice(0, cityName.length - 1) : cityName;
  if (!city && cityName && !fold(visibleText(html)).includes(cityStem)) return null;
  city ||= src.city;
  country = countryName(country || src.country);
  // No price in structured data: read it from the visible page, like a person would.
  let visibleMonthly = false;
  if (!price) {
    const v = readVisible(html, url, (currency || src.currency || COUNTRY_CURRENCY[country] || "").toUpperCase());
    const path = new URL(url).pathname;
    // A single property's page: an id or a long name in the address (not a list or the home page).
    const looksLikeListing = LISTING_HINT.test(path) && (/\d{3,}/.test(path) || path.split("/").some((seg) => seg.length > 25));
    if (!v.main || !looksLikeListing || (v.manyPrices && !v.h1)) return null;
    price = v.main.value;
    currency = v.main.currency;
    visibleMonthly = v.main.monthly;
    if (v.h1.length >= 5) title = v.h1;
    bedrooms ??= v.bedrooms;
    area ??= v.area;
    imgs = [...imgs, ...v.imgs];
  }
  if (visibleMonthly) return null;
  currency = (currency || src.currency || COUNTRY_CURRENCY[country] || "").toUpperCase();
  if (currency === "R$") currency = "BRL";
  if (currency === "€") currency = "EUR";
  if (currency === "$") currency = "USD";

  if (!price || price < 1000 || price > 2e9) return null;
  // Rentals are not for Search to Sold: words on the page, or schema.org saying it is leased / priced per month.
  const ldText = JSON.stringify(nodes).slice(0, 20000);
  if (/LeaseOut|"unitCode"\s*:\s*"(MON|ANN|DAY|WEE)"|"unitText"\s*:\s*"(month|mes|mês)/i.test(ldText)) return null;
  if (!SALE_WORDS.test(title) && RENTAL_WORDS.test(`${title} ${url}`)) return null;
  if (!CURRENCIES.includes(currency)) return null;
  if (!title || title.length < 3) return null;
  if (!city || !country) return null;
  if (!imgs.length) return null;

  const type = guessType(`${typeText} ${title} ${url}`);
  return {
    contact: extractContacts(html, nodes),
    input: {
      title: title.slice(0, 120),
      type: (PROPERTY_TYPES as readonly string[]).includes(type) ? type : "other",
      price: Math.round(price),
      currency,
      bedrooms: bedrooms === null ? null : Math.max(0, Math.round(bedrooms)),
      area: area === null ? null : Math.round(area),
      address: street.slice(0, 160),
      city: city.slice(0, 80),
      country: country.slice(0, 80),
      description: stripTags(description).slice(0, 1500),
      images: [...new Set(imgs)].slice(0, 10),
    },
    ...(lat !== undefined && lng !== undefined ? { lat, lng } : {}),
  };
}

/** Keeps the photos that really open as images (checks up to 4; listings without a working photo are skipped). */
async function workingImages(urls: string[], referer: string): Promise<string[]> {
  const checks = await Promise.all(
    urls.slice(0, 4).map(async (u) => {
      try {
        const res = await fetch(u, {
          headers: { "User-Agent": USER_AGENT, Referer: referer, Range: "bytes=0-2047", Accept: "image/*" },
          signal: AbortSignal.timeout(6000),
        });
        const type = res.headers.get("content-type") ?? "";
        await res.body?.cancel().catch(() => {});
        return (res.ok || res.status === 206) && type.startsWith("image/") && !/svg/.test(type);
      } catch {
        return false;
      }
    }),
  );
  const ok = urls.slice(0, 4).filter((_, i) => checks[i]);
  // Photos after the 4th are kept without checking; the site falls back to the next photo if one fails.
  return ok.length ? [...ok, ...urls.slice(4)] : [];
}

/* ---------------- discovery ---------------- */

const LISTING_HINT =
  /im[oó]ve(l|is)|inmueble|piso|vivienda|chalet|ficha|propiedad|ref-?\d|imovel|property|properties|listing|propriedade|for-sale|venda|comprar|detalhe|anuncio|casa|apartamento|apartment|house|villa|terreno|real-estate|realestate|inmueble|immobil|expose|homedetails|\/\d{4,}/i;
const SKIP = /\.(jpe?g|png|gif|webp|svg|pdf|zip|mp4|css|js|ico)(\?|$)|\/(login|cadastro|signup|register|cart|checkout|contato|contact|blog|wp-admin|wp-json|feed|tag|author)\b/i;

async function sitemapUrls(sitemaps: string[], host: string, robots: Robots, limit: number, delay: number): Promise<string[]> {
  const out = new Set<string>();
  const queue = [...sitemaps];
  let fetched = 0;
  while (queue.length && fetched < 15 && out.size < limit * 4) {
    const sm = queue.shift()!;
    if (!robots.allowed(sm)) continue;
    const res = await fetchText(sm);
    fetched++;
    if (!res?.text) continue;
    const locs = [...res.text.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => decodeEntities(m[1]));
    const isIndex = /<sitemapindex/i.test(res.text);
    for (const loc of locs) {
      try {
        if (new URL(loc).host !== host) continue;
      } catch {
        continue;
      }
      if (isIndex) {
        // Listing sitemaps first
        if (LISTING_HINT.test(loc)) queue.unshift(loc);
        else queue.push(loc);
      } else out.add(loc);
    }
    await sleep(Math.min(delay, 500));
  }
  return [...out];
}

export interface CrawlResult {
  pages: number;
  saved: number;
  removed: number;
  status: string;
}

/** Crawls one source. Stops at maxPages, or when `deadline` (ms timestamp) is reached. */
export async function crawlSource(src: Source, opts: { deadline?: number; log?: (s: string) => void } = {}): Promise<CrawlResult> {
  const log = opts.log ?? (() => {});
  const started = new Date().toISOString();
  const start = new URL(src.startUrl);
  const host = start.host;
  const origin = start.origin;
  const robots = await loadRobots(origin);
  const delay = Math.max(1000, robots.delayMs);
  const timeLeft = () => !opts.deadline || Date.now() < opts.deadline - delay - 2000;
  const include = src.include.trim().toLowerCase();
  const wanted = (u: string) => {
    try {
      const x = new URL(u);
      if (x.host !== host || SKIP.test(x.pathname)) return false;
    } catch {
      return false;
    }
    return include ? u.toLowerCase().includes(include) : LISTING_HINT.test(u);
  };

  if (!robots.allowed(src.startUrl)) {
    const status = "Blocked by the site's robots.txt: it does not allow crawlers.";
    await setSourceStatus(src.id, { lastRunAt: started, lastStatus: status });
    if (src.auto) await saveSource({ enabled: false }, src.id);
    return { pages: 0, saved: 0, removed: 0, status };
  }

  // The agency's own phone / WhatsApp / e-mail, from its home page (once).
  if (!src.phone && !src.whatsapp && !src.email && robots.allowed(origin + "/")) {
    const home = await fetchText(origin + "/");
    if (home?.text) {
      const c = extractContacts(home.text, jsonLdNodes(home.text));
      if (hasContact(c)) await saveSource({ phone: c.phone ?? "", whatsapp: c.whatsapp ?? "", email: c.email ?? "" }, src.id);
    }
    await sleep(Math.min(delay, 800));
  }

  // A start page for one city (e.g. ".../venda/araripina"): read what that page lists, not the whole site's sitemap,
  // which on portals mixes every city.
  const cityPage = start.pathname.replace(/\/+$/, "").length > 1;
  const sitemaps = robots.sitemaps.length ? robots.sitemaps : [`${origin}/sitemap.xml`];
  let urls = cityPage ? [] : (await sitemapUrls(sitemaps, host, robots, src.maxPages, delay)).filter(wanted);
  log(`${src.name}: ${urls.length} listing URLs from sitemaps`);
  // Pages read longest ago (or never) first, so each run continues where the last one stopped.
  const visitedKey = `crawl:${src.id}:visited`;
  if (urls.length) {
    const last: Record<string, number> = {};
    for (let i = 0; i < urls.length; i += 500) {
      const batch = urls.slice(i, i + 500);
      const vals = await redis().hmget<Record<string, number | null>>(visitedKey, ...batch);
      for (const u of batch) last[u] = Number(vals?.[u] ?? 0) || 0;
    }
    urls = urls.sort((a, b) => last[a] - last[b]);
  }

  const seen = new Set<string>();
  const queue: string[] = [];
  const followLinks = urls.length === 0;
  if (followLinks) queue.push(src.startUrl);
  else queue.push(...urls.slice(0, src.maxPages));

  let pages = 0, saved = 0, blocked = 0, failed = 0, gaveUp = false;
  // Sites with no readable listing in their first pages are left quickly, so the time goes to sites that have them.
  const giveUpAfter = followLinks ? 15 : 8;
  while (queue.length && pages < src.maxPages && timeLeft()) {
    if (saved === 0 && pages >= giveUpAfter && !src.include) {
      gaveUp = true;
      break;
    }
    const url = queue.shift()!;
    if (seen.has(url)) continue;
    seen.add(url);
    if (!robots.allowed(url)) {
      blocked++;
      continue;
    }
    const res = await fetchText(url);
    pages++;
    if (!followLinks) await redis().hset(visitedKey, { [url]: Date.now() });
    if (!res || !res.text) {
      failed++;
      if (res && (res.status === 403 || res.status === 429)) {
        log(`${src.name}: the site refused the crawler (HTTP ${res.status}); stopping`);
        break;
      }
      await sleep(delay);
      continue;
    }
    const found = extractListing(res.text, res.finalUrl || url, src);
    if (found) {
      let point = found.lat !== undefined && found.lng !== undefined ? { lat: found.lat, lng: found.lng } : null;
      if (!point) {
        point =
          (found.input.address ? await geocodeCached(`${found.input.address}, ${found.input.city}, ${found.input.country}`) : null) ??
          (await geocodeCached(`${found.input.city}, ${found.input.country}`));
      }
      const images = point ? await workingImages(found.input.images, res.finalUrl || url) : [];
      if (point && images.length) {
        await upsertCrawled(src.id, { ...found.input, images, ...point, ...(hasContact(found.contact) ? { contact: found.contact } : {}) }, res.finalUrl || url);
        saved++;
      }
    }
    if (followLinks) {
      for (const link of extractLinks(res.text, res.finalUrl || url)) {
        if (!seen.has(link) && wanted(link) && queue.length < src.maxPages * 3) queue.push(link);
      }
      // Also follow pagination / listing index pages on the same site.
      for (const link of extractLinks(res.text, res.finalUrl || url)) {
        if (!seen.has(link) && /[?&](page|pagina|pg)=\d+|\/page\/\d+/i.test(link) && new URL(link).host === host) queue.push(link);
      }
    }
    await sleep(delay);
  }

  // Listings not seen for a month were sold or removed: take them out (only after a full pass).
  let removed = 0;
  if (!queue.length || pages >= src.maxPages) {
    const before = new Date(Date.now() - STALE_DAYS * 86400_000).toISOString();
    removed = await removeStale(src.id, before);
  }
  const { agencyProperties } = await import("./properties");
  const listings = (await agencyProperties(src.id)).length;
  let status = `${pages} pages read, ${saved} listings saved`;
  if (removed) status += `, ${removed} old ones removed`;
  if (blocked) status += `, ${blocked} pages skipped (robots.txt)`;
  if (failed) status += `, ${failed} pages failed`;
  if (pages > 0 && saved === 0)
    status += gaveUp
      ? ". No listing found in the first pages: this site does not publish listing data the robot can read."
      : ". No listing data found: the site may not publish structured data.";
  if (!timeLeft() && queue.length) status += " (time limit reached; the next run continues)";
  await setSourceStatus(src.id, { lastRunAt: started, lastStatus: status, listings });
  // Agencies found automatically whose site has no readable listings are switched off to save time.
  if (src.auto && listings === 0 && (pages > 0 || status.startsWith("Blocked"))) {
    await saveSource({ enabled: false }, src.id);
  }
  log(`${src.name}: ${status}`);
  return { pages, saved, removed, status };
}

/**
 * Crawls the sources that waited longest (new ones first) until the deadline.
 * A lock in Redis stops two crawls from running at the same time.
 */
export async function crawlDue(opts: { deadline: number; perSourceMs?: number; concurrency?: number; log?: (s: string) => void; near?: { lat: number; lng: number; city?: string; localCity?: string } | null }) {
  const lockKey = "crawl:lock";
  const lockSeconds = Math.ceil((opts.deadline - Date.now()) / 1000) + 60;
  if (!(await redis().set(lockKey, Date.now(), { nx: true, ex: lockSeconds }))) return { crawled: 0, saved: 0 };
  try {
    let sources = (await listSources()).filter((s) => s.enabled);
    // New sources first, then the ones read longest ago. Near a searched place, that city's sites first
    // (by name: looking up every site's position on the map would take longer than the whole job).
    const fold = (x = "") => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
    const names = new Set([fold(opts.near?.city), fold(opts.near?.localCity)].filter(Boolean));
    const here = (s: Source) => (names.has(fold(s.city)) ? 0 : 1);
    sources = sources.sort((a, b) => {
      if (names.size && here(a) !== here(b)) return here(a) - here(b);
      if (!a.lastRunAt !== !b.lastRunAt) return a.lastRunAt ? 1 : -1;
      return a.lastRunAt.localeCompare(b.lastRunAt);
    });
    // Several websites at the same time (each site still gets one page at a time).
    let crawled = 0, saved = 0, next = 0;
    const workers = Math.max(1, opts.concurrency ?? Number(process.env.CRAWL_CONCURRENCY ?? 6));
    const worker = async () => {
      while (next < sources.length && Date.now() < opts.deadline - 8_000) {
        const src = sources[next++];
        try {
          const r = await crawlSource(src, {
            deadline: Math.min(opts.deadline, Date.now() + (opts.perSourceMs ?? 3 * 60_000)),
            log: opts.log,
          });
          crawled++;
          saved += r.saved;
        } catch (err) {
          opts.log?.(`${src.name}: failed ${String(err)}`);
        }
      }
    };
    await Promise.all(Array.from({ length: workers }, worker));
    return { crawled, saved };
  } finally {
    await redis().del(lockKey);
  }
}
