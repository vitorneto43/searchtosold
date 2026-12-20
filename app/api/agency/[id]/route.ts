import { getUser, agencyOf } from "@/lib/users";
import { agencyProperties, withAgency } from "@/lib/properties";
import { getSource, isSourceId, sourceAgency } from "@/lib/sources";
import { currentUser } from "@/lib/session";
import { canSeeContacts, gate, lockAgency } from "@/lib/contact-gate";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let agency = null;
  if (isSourceId(id)) {
    const src = await getSource(id);
    agency = src ? sourceAgency(src) : null;
  } else {
    const user = await getUser(id);
    agency = user ? agencyOf(user) : null;
  }
  if (!agency) return Response.json({ error: "Agency not found." }, { status: 404 });
  const props = (await agencyProperties(id)).slice(0, 300);
  const viewer = await currentUser();
  // The agency itself always sees its own details.
  const own = !!viewer && viewer.id === id;
  const list = await withAgency(props);
  if (own || canSeeContacts(viewer)) return Response.json({ agency, properties: list });
  return Response.json({ agency: lockAgency(agency), properties: gate(viewer, list) });
}
