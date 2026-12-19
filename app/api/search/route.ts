import { createHash } from "crypto";
import { currentUser } from "@/lib/session";
import { redis } from "@/lib/redis";
import { getUser, isAdminEmail, reserveSearch, toPublic } from "@/lib/users";
import { placeWords, searchListings, USD_RATES } from "@/lib/properties";
import { geocodeCached, type Place } from "@/lib/geocode";
import { after } from "next/server";
import { discoverAround } from "@/lib/discover";
import { crawlDue } from "@/lib/crawler";

// The search answers right away; collecting more listings around the place continues for up to a minute after.
export const maxDuration = 60;

/** Few results here: find the agencies around the place and read their sites, after the answer is sent. */
function collectAround(place: Place | null, exactCount: number): boolean {
  if (!place || exactCount >= 12) return false;
  after(async () => {
    try {
      const deadline = Date.now() + 50_000; // the whole job must end before Vercel's 60-second limit
      await Promise.race([discoverAround(place), new Promise((r) => setTimeout(r, 25_000))]);
      await crawlDue({ deadline, perSourceMs: 30_000, concurrency: 8, near: place });
    } catch (err) {
      console.error("collect failed", err);
    }
  });
  return true;
}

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
    near: null as Place | null,
  };
  // Where the person is looking, so the most similar listings are the closest ones.
  const place = placeWords(query);
  if (place) filters.near = await geocodeCached(place).catch(() => null);

  // Agencies search for free; investors get the free searches, then Pro.
  // Repeating the same search within 15 minutes (e.g. to see newly collected listings) is free.
  const repeatKey = `recent:${user.id}:${createHash("sha1").update(JSON.stringify([query, body.type, body.maxPrice, body.currency, body.minBedrooms])).digest("hex").slice(0, 16)}`;
  const repeat = !!(await redis().get(repeatKey));
  if (user.role !== "agency" && !isAdminEmail(user.email) && !repeat) {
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
      const collecting = collectAround(filters.near, results.filter((r) => !r.similar).length);
      await redis().set(repeatKey, 1, { ex: 900 });
      return Response.json({ results, collecting, user: fresh ? await toPublic(fresh) : null });
    } catch (err) {
      await reservation.refund();
      console.error("search failed", err);
      return Response.json({ error: "The search failed. Please try again." }, { status: 500 });
    }
  }
  const results = await searchListings(filters);
  const collecting = collectAround(filters.near, results.filter((r) => !r.similar).length);
  return Response.json({ results, collecting, user: await toPublic(user) });
}
