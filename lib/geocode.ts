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

/** Photon (komoot, also OpenStreetMap data): used when Nominatim refuses or fails (it often blocks shared cloud IPs). */
async function photon(q: string): Promise<Place | null | "error"> {
  try {
    const res = await fetch(`https://photon.komoot.io/api/?limit=1&lang=en&q=${encodeURIComponent(q)}`, { headers: OSM_HEADERS, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return "error";
    const data = (await res.json()) as { features?: { geometry: { coordinates: [number, number] }; properties: Record<string, string> }[] };
    const f = data.features?.[0];
    if (!f) return null;
    const p = f.properties;
    return { lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0], city: p.city || p.town || p.village || p.county || (p.type === "city" ? p.name : "") || "", country: p.country || "", localCity: p.name || "" };
  } catch {
    return "error";
  }
}

/** Turns an address into coordinates with OpenStreetMap Nominatim (free, light use only), or Photon when it fails. */
export async function geocode(parts: string[]): Promise<Place | null> {
  return (await geocodeWithStatus(parts)).point;
}

/** failed = the map services could not be asked (so "not found" should not be remembered). */
async function geocodeWithStatus(parts: string[]): Promise<{ point: Place | null; failed: boolean }> {
  const attempts = [parts, parts.slice(1)].map((p) => p.filter(Boolean).join(", ")).filter(Boolean);
  let failures = 0;
  for (const q of attempts) {
    try {
      await nominatimTurn();
      const url = `${NOMINATIM}/search?format=json&limit=1&addressdetails=1&namedetails=1&q=${encodeURIComponent(q)}`;
      const res = await fetch(url, { headers: OSM_HEADERS, signal: AbortSignal.timeout(8000) });
      if (!res.ok) {
        const alt = await photon(q);
        if (alt && alt !== "error") return { point: alt, failed: false };
        if (alt === "error") failures++;
        continue;
      }
      const data = (await res.json()) as { lat: string; lon: string; address?: Record<string, string>; namedetails?: Record<string, string> }[];
      const hit = data[0];
      if (hit) {
        const a = hit.address ?? {};
        return {
          point: {
            lat: Number(hit.lat),
            lng: Number(hit.lon),
            city: a.city || a.town || a.village || a.municipality || a.county || "",
            country: a.country || "",
            localCity: hit.namedetails?.name || "",
          },
          failed: false,
        };
      }
    } catch {
      // Nominatim did not answer: try Photon, then the next, wider query
      const alt = await photon(q);
      if (alt && alt !== "error") return { point: alt, failed: false };
      if (alt === "error") failures++;
    }
  }
  return { point: null, failed: failures > 0 };
}

/** Same as geocode(), remembered in Redis for 60 days so each place is asked only once. */
export async function geocodeCached(q: string): Promise<Place | null> {
  const query = q.trim().toLowerCase().slice(0, 200);
  if (!query) return null;
  const { redis } = await import("./redis");
  const k = `geo2:${query}`;
  const hit = await redis().get<Place | { none: true }>(k);
  if (hit) return "none" in hit ? null : hit;
  const { point, failed } = await geocodeWithStatus([query]);
  if (point) await redis().set(k, point, { ex: 60 * 60 * 24 * 60 });
  // "Not found" is remembered only for a day, and not at all when the map services failed
  // (before, a busy moment made a real city "not found" for 60 days).
  else if (!failed) await redis().set(k, { none: true }, { ex: 60 * 60 * 24 });
  return point;
}
