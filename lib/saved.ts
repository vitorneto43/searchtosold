import { randomUUID } from "crypto";
import { redis } from "./redis";
import { loadMany, withAgency, type PropertyWithAgency } from "./properties";
import type { User } from "./users";

/** Searches are saved only for people who turned it on. Off by default; turning it off erases them. */
const MAX = 20;
const PER_SEARCH = 15;
const KEEP_SECONDS = 60 * 60 * 24 * 180;
export const savedKey = (userId: string) => `saved:${userId}`;

type Near = { lat: number; lng: number } | null;
export interface SavedSearch { id: string; at: string; query: string; place: string | null; near: Near; ids: string[] }
export interface SavedSearchFull extends Omit<SavedSearch, "ids"> { items: PropertyWithAgency[] }

export async function saveSearch(user: User, data: { query: string; place: string | null; near: Near; results: PropertyWithAgency[] }): Promise<void> {
  if (!user.keepSearches) return;
  const exact = data.results.filter((r) => !r.similar);
  const ids = (exact.length ? exact : data.results).slice(0, PER_SEARCH).map((r) => r.id);
  if (!ids.length) return;
  const row: SavedSearch = {
    id: randomUUID(), at: new Date().toISOString(), query: data.query, place: data.place,
    near: data.near ? { lat: data.near.lat, lng: data.near.lng } : null, ids,
  };
  try {
    const p = redis().pipeline();
    p.lpush(savedKey(user.id), JSON.stringify(row));
    p.ltrim(savedKey(user.id), 0, MAX - 1);
    p.expire(savedKey(user.id), KEEP_SECONDS);
    await p.exec();
  } catch (err) {
    console.error("could not save the search", err); // the search itself already worked
  }
}

export async function listSaved(userId: string): Promise<SavedSearchFull[]> {
  const raw: (SavedSearch | string)[] = await redis().lrange<SavedSearch | string>(savedKey(userId), 0, MAX - 1);
  const rows = raw.map((r) => (typeof r === "string" ? (JSON.parse(r) as SavedSearch) : r));
  // Listings are read again now, so prices are current and removed ones disappear.
  const ids = [...new Set(rows.flatMap((r) => r.ids))];
  const props = ids.length ? await loadMany(ids) : [];
  const byId = new Map((await withAgency(props)).map((p) => [p.id, p]));
  return rows.map(({ ids: list, ...r }) => ({ ...r, items: list.map((id) => byId.get(id)).filter((p): p is PropertyWithAgency => !!p) }));
}

export const clearSaved = (userId: string) => redis().del(savedKey(userId));
