import { currentUser } from "@/lib/session";
import { updateUser } from "@/lib/users";
import { gate } from "@/lib/contact-gate";
import { clearSaved, listSaved } from "@/lib/saved";
import { photo } from "@/lib/property-constants";

export const dynamic = "force-dynamic";
const NO_STORE = { headers: { "Cache-Control": "no-store" } };

/** The searches this person chose to keep, with the listings as they are today. */
export async function GET(req: Request) {
  const user = await currentUser();
  if (!user) return Response.json({ error: "Log in first." }, { status: 401 });
  if (!user.keepSearches) return Response.json({ keep: false, searches: [] }, NO_STORE);
  const origin = new URL(req.url).origin;
  const searches = (await listSaved(user.id)).map((s) => ({
    ...s,
    items: s.items.map((p) => {
      const src = p.images.length ? photo(p) : "";
      const [g] = gate(user, [p]);
      return { ...g, description: "", images: [], photos: p.images.length, photo: src.startsWith("/") ? origin + src : src };
    }),
  }));
  return Response.json({ keep: true, searches }, NO_STORE);
}

/** { keep: true } starts keeping searches from now on; { keep: false } stops and erases what was kept. */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return Response.json({ error: "Log in first." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  if (typeof body.keep !== "boolean") return Response.json({ error: "Invalid request." }, { status: 400 });
  await updateUser(user.id, { keepSearches: body.keep });
  if (!body.keep) await clearSaved(user.id);
  return Response.json({ keep: body.keep }, NO_STORE);
}
