import { randomUUID } from "crypto";
import { redis } from "./redis";
import type { Agency } from "./users";

/** A real-estate website the crawler reads listings from. */
export interface Source {
  id: string; // "src_..."
  name: string; // agency or portal name shown on the listings
  startUrl: string; // home page or listings page
  city: string; // used when a listing page gives no city
  country: string; // used when a listing page gives no country
  currency: string; // used when a listing page gives no currency
  include: string; // optional: only URLs containing this text are opened
  affiliate: string; // optional: link template, e.g. https://partner.com/track?u={url} or {url}?ref=sts
  maxPages: number;
  enabled: boolean;
  createdAt: string;
  lastRunAt: string;
  lastStatus: string;
  listings: number;
}

const key = (id: string) => `source:${id}`;
const ALL = "sources:all";
const clicksKey = (id: string) => `clicks:${id}`;

export const isSourceId = (id: string) => id.startsWith("src_");

function fromHash(h: Record<string, unknown> | null): Source | null {
  if (!h || !h.id) return null;
  return {
    id: String(h.id),
    name: String(h.name ?? ""),
    startUrl: String(h.startUrl ?? ""),
    city: String(h.city ?? ""),
    country: String(h.country ?? ""),
    currency: String(h.currency ?? ""),
    include: String(h.include ?? ""),
    affiliate: String(h.affiliate ?? ""),
    maxPages: Number(h.maxPages ?? 300) || 300,
    enabled: String(h.enabled ?? "true") !== "false",
    createdAt: String(h.createdAt ?? ""),
    lastRunAt: String(h.lastRunAt ?? ""),
    lastStatus: String(h.lastStatus ?? ""),
    listings: Number(h.listings ?? 0) || 0,
  };
}

export async function getSource(id: string): Promise<Source | null> {
  return fromHash(await redis().hgetall<Record<string, unknown>>(key(id)));
}

export async function listSources(): Promise<Source[]> {
  const ids = await redis().smembers(ALL);
  const out = await Promise.all(ids.map(getSource));
  return out.filter((s): s is Source => !!s).sort((a, b) => a.name.localeCompare(b.name));
}

export function parseSource(body: Record<string, unknown>): { data?: Partial<Source>; error?: string } {
  const str = (k: string, max = 300) => String(body[k] ?? "").trim().slice(0, max);
  const name = str("name", 80);
  const startUrl = str("startUrl", 500);
  let url: URL;
  try {
    url = new URL(startUrl);
  } catch {
    return { error: "Enter the website address, starting with https://" };
  }
  if (!/^https?:$/.test(url.protocol)) return { error: "The address must start with http:// or https://" };
  if (!name) return { error: "Enter the agency or website name." };
  const affiliate = str("affiliate", 500);
  if (affiliate && !/^https?:\/\//.test(affiliate.replace("{url}", "https://x"))) {
    return { error: "The affiliate link must start with https:// or {url}." };
  }
  const maxPages = Math.min(2000, Math.max(10, Number(body.maxPages) || 300));
  return {
    data: {
      name, startUrl: url.toString(), affiliate, maxPages,
      city: str("city", 80), country: str("country", 80),
      currency: str("currency", 3).toUpperCase(), include: str("include", 100),
      enabled: body.enabled !== false,
    },
  };
}

export async function saveSource(data: Partial<Source>, id?: string): Promise<Source> {
  const r = redis();
  const existing = id ? await getSource(id) : null;
  const sid = existing?.id ?? `src_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
  const record: Record<string, string> = {
    id: sid,
    createdAt: existing?.createdAt ?? new Date().toISOString(),
  };
  for (const [k, v] of Object.entries(data)) if (v !== undefined) record[k] = String(v);
  await r.hset(key(sid), record);
  await r.sadd(ALL, sid);
  return (await getSource(sid))!;
}

export async function setSourceStatus(id: string, status: Partial<Pick<Source, "lastRunAt" | "lastStatus" | "listings">>) {
  const record: Record<string, string> = {};
  for (const [k, v] of Object.entries(status)) if (v !== undefined) record[k] = String(v);
  await redis().hset(key(id), record);
}

export async function deleteSourceRecord(id: string) {
  await redis().del(key(id), clicksKey(id));
  await redis().srem(ALL, id);
}

export function sourceAgency(s: Source): Agency {
  let website = "";
  try {
    website = new URL(s.startUrl).origin;
  } catch {}
  return { id: s.id, name: s.name, city: s.city, country: s.country, website };
}

/** The link investors follow: the original listing, wrapped in the source's affiliate template. */
export function affiliateLink(s: Source | null, listingUrl: string): string {
  const tpl = s?.affiliate?.trim();
  if (!tpl) return listingUrl;
  if (tpl.includes("{url}")) {
    const encoded = !tpl.startsWith("{url}");
    return tpl.replace("{url}", encoded ? encodeURIComponent(listingUrl) : listingUrl);
  }
  // A bare query string like "ref=sts" is added to the listing URL.
  const u = new URL(listingUrl);
  for (const [k, v] of new URLSearchParams(tpl.replace(/^[?&]/, ""))) u.searchParams.set(k, v);
  return u.toString();
}

export async function countClick(id: string) {
  await redis().incr(clicksKey(id));
}

export async function clicksFor(ids: string[]): Promise<Record<string, number>> {
  if (!ids.length) return {};
  const vals = await redis().mget<(number | string | null)[]>(...ids.map(clicksKey));
  return Object.fromEntries(ids.map((id, i) => [id, Number(vals[i] ?? 0) || 0]));
}
