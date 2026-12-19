/** Turns an address into coordinates with OpenStreetMap Nominatim (free, light use only). */
export async function geocode(parts: string[]): Promise<{ lat: number; lng: number } | null> {
  const attempts = [parts, parts.slice(1)].map((p) => p.filter(Boolean).join(", ")).filter(Boolean);
  for (const q of attempts) {
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`;
      const res = await fetch(url, {
        headers: { "User-Agent": "SearchToSold/1.0 (https://www.searchtosold.net)", "Accept-Language": "en" },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) continue;
      const data = (await res.json()) as { lat: string; lon: string }[];
      if (data[0]) return { lat: Number(data[0].lat), lng: Number(data[0].lon) };
    } catch {
      // try the next, wider query
    }
  }
  return null;
}

/** Same as geocode(), remembered in Redis for 60 days so each place is asked only once. */
export async function geocodeCached(q: string): Promise<{ lat: number; lng: number } | null> {
  const query = q.trim().toLowerCase().slice(0, 200);
  if (!query) return null;
  const { redis } = await import("./redis");
  const k = `geo:${query}`;
  const hit = await redis().get<{ lat: number; lng: number } | { none: true }>(k);
  if (hit) return "none" in hit ? null : hit;
  const point = await geocode([query]);
  await redis().set(k, point ?? { none: true }, { ex: 60 * 60 * 24 * 60 });
  return point;
}
