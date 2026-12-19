import { currentUser } from "@/lib/session";
import { getUser, reserveSearch, toPublic } from "@/lib/users";
import { searchProperties, SearchError } from "@/lib/search";

export const maxDuration = 300;

export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return Response.json({ error: "Log in to search." }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const query = String(body.query ?? "").trim().slice(0, 500);
  if (query.length < 3) return Response.json({ error: "Describe what you are looking for." }, { status: 400 });

  const reservation = await reserveSearch(user);
  if (!reservation.ok) {
    const error =
      reservation.reason === "free_limit"
        ? "You used your 3 free searches. Upgrade to Pro to keep searching."
        : "You reached this month's Pro search limit. It renews next month.";
    return Response.json({ error, code: reservation.reason }, { status: 402 });
  }

  try {
    const result = await searchProperties(query);
    const fresh = await getUser(user.id);
    return Response.json({ ...result, user: fresh ? await toPublic(fresh) : null });
  } catch (err) {
    await reservation.refund();
    console.error("search failed", err);
    const message = err instanceof SearchError ? err.message : "The search failed. Please try again in a moment.";
    return Response.json({ error: message }, { status: 502 });
  }
}
