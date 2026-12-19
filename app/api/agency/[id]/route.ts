import { getUser, agencyOf } from "@/lib/users";
import { agencyProperties, withAgency } from "@/lib/properties";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getUser(id);
  const agency = user ? agencyOf(user) : null;
  if (!agency) return Response.json({ error: "Agency not found." }, { status: 404 });
  return Response.json({ agency, properties: await withAgency(await agencyProperties(id)) });
}
