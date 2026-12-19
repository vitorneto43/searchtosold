/**
 * Runs the crawler over every enabled source. Used by the GitHub Action (.github/workflows/crawl.yml).
 *   npx tsx scripts/crawl.ts            all enabled sources
 *   npx tsx scripts/crawl.ts src_abc    one source
 * Needs the same Redis variables as the site (UPSTASH_REDIS_REST_URL / _TOKEN or KV_REST_API_URL / _TOKEN).
 */
import { crawlSource } from "../lib/crawler";
import { getSource, listSources } from "../lib/sources";

const MAX_MINUTES = Number(process.env.CRAWL_MAX_MINUTES ?? 300);

async function main() {
  const only = process.argv[2];
  const sources = only ? [await getSource(only)].filter((s) => !!s) : (await listSources()).filter((s) => s.enabled);
  if (!sources.length) {
    console.log("No sources to crawl. Add agency websites in /admin on the site.");
    return;
  }
  const deadline = Date.now() + MAX_MINUTES * 60_000;
  // Split the time between sources so one big site cannot use all of it.
  const share = (MAX_MINUTES * 60_000) / sources.length;
  for (const src of sources) {
    if (Date.now() > deadline) break;
    console.log(`\n== ${src.name} (${src.startUrl})`);
    try {
      await crawlSource(src, { deadline: Math.min(deadline, Date.now() + share), log: console.log });
    } catch (err) {
      console.error(`${src.name}: failed`, err);
    }
  }
}

main().then(() => process.exit(0), (err) => { console.error(err); process.exit(1); });
