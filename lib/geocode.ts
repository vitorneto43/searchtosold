export interface Place {
  lat: number;
  lng: number;
  city?: string;
  country?: string;
  /** The city's own name in the local language (Lisboa, München), when known. */
  localCity?: string;
}

const NOMINATIM = process.env.NOMINATIM_URL || "https://nominatim.openstreetmap.org";
export const OSM_HEADERS = { "User-Agent": "SearchToSold/1.0 (https://www.searchtosold.net)", "Accept-Language": "en" };

// Nominatim allows one request per second: every call waits its turn, even when many run at once.
let nextSlot = 0;
async function nominatimTurn() {
  const now = Date.now();
  const wait = Math.max(0, nextSlot - now);
  nextSlot = Math.max(now, nextSlot) + 1100;
  if (wait) await new Promise((r) => setTimeout(r, wait));
}

/** Turns an address into coordinates with OpenStreetMap Nominatim (free, light use only). */
export async function geocode(parts: string[]): Promise<Place | null> {
  const attempts = [parts, parts.slice(1)].map((p) => p.filter(Boolean).join(", ")).filter(Boolean);
  for (const q of attempts) {
    try {
      await nominatimTurn();
      const url = `${NOMINATIM}/search?format=json&limit=1&addressdetails=1&namedetails=1&q=${encodeURIComponent(q)}`;
      const res = await fetch(url, { headers: OSM_HEADERS, signal: AbortSignal.timeout(8000) });
      if (!res.ok) continue;
      const data = (await res.json()) as { lat: string; lon: string; address?: Record<string, string>; namedetails?: Record<string, string> }[];
      const hit = data[0];
      if (hit) {
        const a = hit.address ?? {};
        return {
          lat: Number(hit.lat),
          lng: Number(hit.lon),
          city: a.city || a.town || a.village || a.municipality || a.county || "",
          country: a.country || "",
          localCity: hit.namedetails?.name || "",
        };
      }
    } catch {
      // try the next, wider query
    }
  }
  return null;
}

/** Same as geocode(), remembered in Redis for 60 days so each place is asked only once. */
export async function geocodeCached(q: string): Promise<Place | null> {
  const query = q.trim().toLowerCase().slice(0, 200);
  if (!query) return null;
  const { redis } = await import("./redis");
  const k = `geo2:${query}`;
  const hit = await redis().get<Place | { none: true }>(k);
  if (hit) return "none" in hit ? null : hit;
  const point = await geocode([query]);
  await redis().set(k, point ?? { none: true }, { ex: 60 * 60 * 24 * 60 });
  return point;
}
