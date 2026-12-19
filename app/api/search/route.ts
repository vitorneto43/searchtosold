import { currentUser } from "@/lib/session";
import { getUser, isAdminEmail, reserveSearch, toPublic } from "@/lib/users";
import { placeWords, searchListings, USD_RATES } from "@/lib/properties";
import { geocodeCached } from "@/lib/geocode";

export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return Response.json({ error: "Log in to search." }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const query = String(body.query ?? "").trim().slice(0, 300);
  const maxPrice = Number(body.maxPrice);
  const rate = USD_RATES[String(body.currency ?? "USD")] ?? 1;
  const filters = {
    query,
    type: body.type ? String(body.type) : undefined,
    maxPriceUsd: Number.isFinite(maxPrice) && maxPrice > 0 ? maxPrice * rate : undefined,
    minBedrooms: Number(body.minBedrooms) > 0 ? Number(body.minBedrooms) : undefined,
    near: null as { lat: number; lng: number } | null,
  };
  // Where the person is looking, so the most similar listings are the closest ones.
  const place = placeWords(query);
  if (place) filters.near = await geocodeCached(place).catch(() => null);

  // Agencies search for free; investors get the free searches, then Pro.
  if (user.role !== "agency" && !isAdminEmail(user.email)) {
    const reservation = await reserveSearch(user);
    if (!reservation.ok) {
      const error =
        reservation.reason === "free_limit"
          ? "You used your 3 free searches. Upgrade to Pro to keep searching."
          : "You reached this month's Pro search limit. It renews next month.";
      return Response.json({ error, code: reservation.reason }, { status: 402 });
    }
    try {
      const results = await searchListings(filters);
      const fresh = await getUser(user.id);
      return Response.json({ results, user: fresh ? await toPublic(fresh) : null });
    } catch (err) {
      await reservation.refund();
      console.error("search failed", err);
      return Response.json({ error: "The search failed. Please try again." }, { status: 500 });
    }
  }
  return Response.json({ results: await searchListings(filters), user: await toPublic(user) });
}
