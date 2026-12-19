import { requireAdmin } from "@/lib/admin";
import { agenciesNear } from "@/lib/discover";
import { geocodeCached } from "@/lib/geocode";
import { hostOf, saveSource, sourceIdForHost } from "@/lib/sources";

export const maxDuration = 60;

/** Finds the agencies of a city on OpenStreetMap right now (the daily job and the searches also do this alone). */
export async function POST(req: Request) {
  if (!(await requireAdmin())) return Response.json({ error: "Admins only." }, { status: 403 });
  const { city } = await req.json().catch(() => ({}));
  const place = await geocodeCached(String(city ?? "").slice(0, 120));
  if (!place) return Response.json({ error: "Cidade não encontrada no mapa." }, { status: 400 });
  try {
    const found = await agenciesNear(place);
    let added = 0;
    for (const a of found) {
      if (await sourceIdForHost(hostOf(a.website))) continue;
      await saveSource({ name: a.name, startUrl: a.website, city: a.city, country: a.country, phone: a.phone, whatsapp: a.whatsapp, email: a.email, currency: "", include: "", maxPages: 150, enabled: true, auto: true, lastRunAt: "" });
      added++;
    }
    return Response.json({ found: found.length, added });
  } catch (err) {
    return Response.json({ error: `O OpenStreetMap não respondeu agora (${String(err)}). Tente de novo em alguns minutos.` }, { status: 502 });
  }
}
