import { requireAdmin } from "@/lib/admin";
import { agenciesFromWeb, agenciesNear, webSearchConfigured, type FoundAgency } from "@/lib/discover";
import { geocodeCached } from "@/lib/geocode";
import { hostOf, saveSource, sourceIdForHost } from "@/lib/sources";

export const maxDuration = 60;

/** Finds the agencies of a city on OpenStreetMap right now (the daily job and the searches also do this alone). */
export async function POST(req: Request) {
  if (!(await requireAdmin())) return Response.json({ error: "Admins only." }, { status: 403 });
  const { city } = await req.json().catch(() => ({}));
  const place = await geocodeCached(String(city ?? "").slice(0, 120));
  if (!place) return Response.json({ error: "Cidade não encontrada no mapa." }, { status: 400 });
  // The whole web (Brave) and the map (OpenStreetMap) at the same time; either one is enough.
  // In Brazil and many other countries few agencies are on the map, so the web search finds most of them.
  const [web, map] = await Promise.allSettled([agenciesFromWeb(place), agenciesNear(place, undefined, 40_000)]);
  if (web.status === "rejected" && map.status === "rejected") {
    return Response.json({ error: `A busca não respondeu agora (${String(map.reason).slice(0, 200)}). Tente de novo em alguns minutos.` }, { status: 502 });
  }
  const byHost = new Map<string, FoundAgency>();
  for (const a of [...(web.status === "fulfilled" ? web.value : []), ...(map.status === "fulfilled" ? map.value : [])]) {
    if (!byHost.has(hostOf(a.website))) byHost.set(hostOf(a.website), a);
  }
  const found = [...byHost.values()];
  try {
    let added = 0;
    for (const a of found) {
      if (await sourceIdForHost(hostOf(a.website))) continue;
      await saveSource({ name: a.name, startUrl: a.website, city: a.city, country: a.country, phone: a.phone, whatsapp: a.whatsapp, email: a.email, currency: "", include: "", maxPages: 150, enabled: true, auto: true, lastRunAt: "" });
      added++;
    }
    const tip = !webSearchConfigured() && found.length < 5 ? " Dica: coloque BRAVE_API_KEY na Vercel para o robô achar imobiliárias pela web toda (o mapa tem poucas em muitos países, como o Brasil)." : "";
    return Response.json({ found: found.length, added, tip });
  } catch (err) {
    return Response.json({ error: `Erro ao salvar os sites (${String(err).slice(0, 200)}).` }, { status: 500 });
  }
}
