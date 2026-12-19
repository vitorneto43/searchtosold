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
