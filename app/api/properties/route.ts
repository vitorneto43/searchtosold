import { currentUser } from "@/lib/session";
import { agencyProperties, parseInput, saveProperty } from "@/lib/properties";
import { geocode } from "@/lib/geocode";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await currentUser();
  if (!user || user.role !== "agency") return Response.json({ error: "Agencies only." }, { status: 403 });
  return Response.json({ properties: await agencyProperties(user.id) });
}

export async function POST(req: Request) {
  const user = await currentUser();
  if (!user || user.role !== "agency") return Response.json({ error: "Agencies only." }, { status: 403 });
  const { data, error } = parseInput(await req.json().catch(() => ({})));
  if (!data) return Response.json({ error }, { status: 400 });
  const point = data.lat !== undefined && data.lng !== undefined ? { lat: data.lat, lng: data.lng } : await geocode([data.address, data.city, data.country]);
  if (!point) return Response.json({ error: "We could not find this city on the map. Check the city and country." }, { status: 400 });
  const property = await saveProperty(user.id, { ...data, ...point });
  return Response.json({ property });
}
