import { currentUser } from "@/lib/session";
import { agencyProperties } from "@/lib/properties";
import { listSaved } from "@/lib/saved";

export const dynamic = "force-dynamic";

/** Everything we hold about the logged-in person, as a JSON file (LGPD art. 18 / GDPR art. 15 and 20). */
export async function GET() {
  const user = await currentUser();
  if (!user) return Response.json({ error: "Log in first." }, { status: 401 });
  const { passwordHash: _hidden, ...account } = user;
  void _hidden;
  const data = {
    exportedAt: new Date().toISOString(),
    service: "Search to Sold (searchtosold.net)",
    note: "Your password is stored only as a secure hash and is not included. Your searches are kept only if you turned that on.",
    account,
    savedSearches: user.keepSearches ? (await listSaved(user.id)).map((s) => ({ at: s.at, query: s.query, place: s.place, properties: s.items.map((p) => p.id) })) : [],
    properties: user.role === "agency" ? await agencyProperties(user.id) : [],
  };
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="search-to-sold-my-data.json"`,
      "Cache-Control": "no-store",
    },
  });
}
