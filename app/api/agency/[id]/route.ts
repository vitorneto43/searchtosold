import { getUser, agencyOf } from "@/lib/users";
import { agencyProperties, withAgency } from "@/lib/properties";
import { getSource, isSourceId, sourceAgency } from "@/lib/sources";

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
  return Response.json({ agency, properties: await withAgency(props) });
}
