import { del } from "@vercel/blob";
import { currentUser } from "@/lib/session";
import { deleteProperty, getProperty, parseInput, saveProperty } from "@/lib/properties";
import { geocode } from "@/lib/geocode";

type Ctx = { params: Promise<{ id: string }> };

async function ownProperty(id: string) {
  const user = await currentUser();
  if (!user || user.role !== "agency") return { error: Response.json({ error: "Agencies only." }, { status: 403 }) };
  const property = await getProperty(id);
  if (!property || property.agencyId !== user.id) return { error: Response.json({ error: "Property not found." }, { status: 404 }) };
  return { user, property };
}

export async function PUT(req: Request, { params }: Ctx) {
  const { id } = await params;
  const own = await ownProperty(id);
  if (own.error) return own.error;
  const { data, error } = parseInput(await req.json().catch(() => ({})));
  if (!data) return Response.json({ error }, { status: 400 });
  const old = own.property;
  const sameplace = old.address === data.address && old.city === data.city && old.country === data.country;
  const point =
    data.lat !== undefined && data.lng !== undefined
      ? { lat: data.lat, lng: data.lng }
      : sameplace
        ? { lat: old.lat, lng: old.lng }
        : await geocode([data.address, data.city, data.country]);
  if (!point) return Response.json({ error: "We could not find this city on the map. Check the city and country." }, { status: 400 });
  const property = await saveProperty(own.user.id, { ...data, ...point }, id);
  const removed = old.images.filter((u) => !data.images.includes(u));
  if (removed.length) await del(removed).catch(() => undefined);
  return Response.json({ property });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const { id } = await params;
  const own = await ownProperty(id);
  if (own.error) return own.error;
  await deleteProperty(own.property);
  await del(own.property.images).catch(() => undefined);
  return Response.json({ ok: true });
}
