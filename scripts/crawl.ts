/**
 * Daily job (GitHub Action .github/workflows/crawl.yml):
 *  1. finds real-estate agencies in big cities on OpenStreetMap (each city again every 30 days);
 *  2. reads listings from the agency websites, new ones first, until the time is up.
 *   npx tsx scripts/crawl.ts            everything
 *   npx tsx scripts/crawl.ts src_abc    only one source
 * Needs the same Redis variables as the site (KV_REST_API_URL / KV_REST_API_TOKEN or UPSTASH_REDIS_REST_*).
 */
import { crawlDue, crawlSource } from "../lib/crawler";
import { discoverAround } from "../lib/discover";
import { geocodeCached } from "../lib/geocode";
import { getSource } from "../lib/sources";
import { SEED_CITIES } from "../lib/seed-cities";

const MAX_MINUTES = Number(process.env.CRAWL_MAX_MINUTES ?? 300);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const only = process.argv[2];
  const deadline = Date.now() + MAX_MINUTES * 60_000;
  if (only) {
    const src = await getSource(only);
    if (src) await crawlSource(src, { deadline, log: console.log });
    return;
  }

  if (process.env.SKIP_DISCOVERY !== "1") {
    console.log("== Finding agencies on OpenStreetMap");
    for (const city of SEED_CITIES) {
      if (Date.now() > deadline - 60 * 60_000) break;
      try {
        const place = await geocodeCached(city);
        if (!place) continue;
        const added = await discoverAround(place);
        if (added) console.log(`${city}: ${added} new agency websites`);
        await sleep(added ? 5000 : 1200); // be gentle with the free OpenStreetMap servers
      } catch (err) {
        console.log(`${city}: ${String(err)}`);
        await sleep(10_000);
      }
    }
  }

  console.log("\n== Reading listings");
  const r = await crawlDue({ deadline, log: console.log });
  console.log(`\nDone: ${r.crawled} agency websites read, ${r.saved} listings saved.`);
}

main().then(() => process.exit(0), (err) => { console.error(err); process.exit(1); });
