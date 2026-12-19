import { after } from "next/server";
import { crawlDue } from "@/lib/crawler";
import { discoverAround } from "@/lib/discover";
import { geocodeCached } from "@/lib/geocode";
import { redis } from "@/lib/redis";
import { SEED_CITIES } from "@/lib/seed-cities";
import { hostOf, listSources, saveSource, sourceIdForHost } from "@/lib/sources";
import { SEED_SITES } from "@/lib/seed-sites";
import { purgeRentals } from "@/lib/properties";

/**
 * The robot running on Vercel itself (no GitHub secrets needed).
 * Vercel Cron starts it once a day (vercel.json); each run works ~4 minutes, then starts the next run,
 * up to ROBOT_RUNS_PER_DAY runs a day. Anyone calling this address only starts a run that would happen anyway:
 * one run at a time, and the daily limit holds.
 */
export const maxDuration = 300;
export const dynamic = "force-dynamic";

const RUN_MS = 240_000;
const RUNS_PER_DAY = Number(process.env.ROBOT_RUNS_PER_DAY ?? 24);

export async function GET(req: Request) {
  const r = redis();
  const day = new Date().toISOString().slice(0, 10);
  const runsKey = `robot:runs:${day}`;
  if (Number((await r.get(runsKey)) ?? 0) >= RUNS_PER_DAY) return Response.json({ status: "daily limit reached" });
  if (!(await r.set("robot:running", Date.now(), { nx: true, ex: 290 }))) return Response.json({ status: "already running" });
  const run = await r.incr(runsKey);
  await r.expire(runsKey, 2 * 86400);

  // Answer right away; the work goes on in the background for up to 4 minutes.
  after(() => work(new URL(req.url), run));
  return Response.json({ status: "started", run });
}

async function work(self: URL, run: number) {
  const r = redis();
  const deadline = Date.now() + RUN_MS;
  let chain = false;
  try {
    if (run === 1) await purgeRentals().catch(() => 0); // once a day
    // Starting list of agency sites (where the map has none).
    for (const site of SEED_SITES) {
      if (await sourceIdForHost(hostOf(site.startUrl))) continue;
      await saveSource({ ...site, include: "", maxPages: 150, enabled: true, auto: true, lastRunAt: "", phone: "", whatsapp: "", email: "" });
    }
    // The robot learned to read prices written on the page: give the sites it had given up on another chance (once).
    if (await r.set("migrate:visible-text", Date.now(), { nx: true })) {
      for (const s of await listSources()) {
        if (s.auto && !s.enabled && !/robots\.txt/.test(s.lastStatus)) await saveSource({ ...s, enabled: true, lastRunAt: "" }, s.id);
      }
    }
    // A few cities per run: find their agencies (each city again after 30 days).
    const start = ((run - 1) * 5) % SEED_CITIES.length;
    for (const city of SEED_CITIES.slice(start, start + 5)) {
      if (Date.now() > deadline - 150_000) break;
      const place = await geocodeCached(city).catch(() => null);
      if (place) await Promise.race([discoverAround(place).catch(() => 0), new Promise((res) => setTimeout(res, 25_000))]);
    }
    await crawlDue({ deadline, perSourceMs: 60_000, concurrency: 8 });
    const waiting = (await listSources()).filter((s) => s.enabled && !s.lastRunAt).length;
    chain = (waiting > 0 || run * 5 < SEED_CITIES.length) && run < RUNS_PER_DAY;
  } catch (err) {
    console.error("robot run failed", err);
  } finally {
    await r.del("robot:running").catch(() => {});
  }
  // More to do: start the next run (until the daily limit).
  if (chain) await fetch(self, { cache: "no-store", signal: AbortSignal.timeout(15_000) }).catch(() => {});
}
