/**
 * Daily job, run by GitHub Actions at 22:17 UTC (06:17 Beijing), at 06:37 UTC
 * and on every push. Every run rebuilds both editions:
 *
 * - Chinese edition, issue dated in Beijing time. The 22:17 UTC run makes the
 *   new issue; the 06:37 UTC run refreshes it.
 * - Global edition, issue dated in UTC. The 06:37 UTC run makes the new issue;
 *   the 22:17 UTC run refreshes it with anything that came in late.
 *
 *   node scripts/fetch-daily.ts [--date=YYYY-MM-DD] [--no-remote] [--only=zh|en]
 *
 * For each edition (scripts/daily.ts):
 * 1. Load history: the deployed site's history.json, falling back to the
 *    Actions cache copy, falling back to an empty history.
 * 2. Run every fetcher (10 s timeout, up to 3 retries with backoff, a timeout
 *    retried once). A host that times out is skipped for the rest of the run,
 *    and every answer is shared between the editions.
 * 3. Merge: failed desks keep their last good data, marked stale. With
 *    nothing fresh at all, the last issue is written back as it was.
 * 4. Write {history,latest,archive,status}.json and the cache copy.
 *
 * Each edition gets 2.5 minutes and the whole run 6, well inside the
 * workflow's 10-minute step limit; desks still running then are marked failed.
 * A failing source never fails the job. RETROCAST_BREAK=market,lottery
 * simulates outages for testing the page's degraded state.
 */
import { resolve, sep } from 'node:path';
import { parseHistory } from '../src/data/guards.ts';
import { ZH_LEDGER } from '../src/data/history.ts';
import { EN_LEDGER, parseEnHistory } from '../src/en/edition.ts';
import { beijingDate, utcDate } from '../src/lib/date.ts';
import { errorMessage } from '../src/lib/validate.ts';
import {
  EDITION_BUDGET_MS,
  type EditionOptions,
  RUN_BUDGET_MS,
  runEdition,
  sharedGet,
} from './daily.ts';
import { runAll } from './fetchers.ts';
import { runAllEn } from './fetchers-en.ts';

const ROOT = resolve(import.meta.dirname, '..');
const CACHE_DIR = resolve(ROOT, process.env.RETROCAST_CACHE_DIR ?? '.cache/retrocast');
const SITE = process.env.RETROCAST_SITE_URL ?? 'https://autumnsonsweet.github.io/Retrocast/';
const USER_AGENT = 'Retrocast/0.2 (+https://github.com/AutumnSonsweet/Retrocast)';

const args = new Set(process.argv.slice(2));
const dateArg = process.argv.find((a) => a.startsWith('--date='))?.slice('--date='.length);
const only = process.argv.find((a) => a.startsWith('--only='))?.slice('--only='.length);

const log = (msg: string) => console.log(msg.replaceAll(`${ROOT}${sep}`, ''));

async function main(): Promise<void> {
  const started = Date.now();
  const now = new Date();
  const get = sharedGet({
    timeoutMs: 10_000,
    retries: 3,
    backoffMs: 1_000,
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/json, text/plain, */*' },
    log,
  });
  const broken = new Set(
    (process.env.RETROCAST_BREAK ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );
  const options = (): EditionOptions => ({
    get,
    now,
    issueDate: dateArg,
    broken,
    remote: !args.has('--no-remote'),
    budgetMs: Math.min(EDITION_BUDGET_MS, started + RUN_BUDGET_MS - Date.now()),
    headers: { 'User-Agent': USER_AGENT },
    log,
  });
  // One edition crashing must not stop the other.
  const failures: string[] = [];
  if (only !== 'en') {
    await runEdition(
      {
        name: 'zh',
        issueDate: beijingDate,
        clock: 'Beijing time',
        outDir: resolve(ROOT, 'public/data'),
        cacheFile: resolve(CACHE_DIR, 'history.json'),
        remoteHistory: process.env.RETROCAST_HISTORY_URL ?? `${SITE}data/history.json`,
        parse: parseHistory,
        ledger: ZH_LEDGER,
        run: runAll,
      },
      options(),
    ).catch((e: unknown) => failures.push(`zh: ${errorMessage(e)}`));
  }
  if (only !== 'zh') {
    await runEdition(
      {
        name: 'en',
        issueDate: utcDate,
        clock: 'UTC',
        outDir: resolve(ROOT, 'public/en/data'),
        cacheFile: resolve(CACHE_DIR, 'en-history.json'),
        remoteHistory: process.env.RETROCAST_EN_HISTORY_URL ?? `${SITE}en/data/history.json`,
        parse: parseEnHistory,
        ledger: EN_LEDGER,
        run: (ctx, broken) => runAllEn(ctx, broken),
      },
      options(),
    ).catch((e: unknown) => failures.push(`en: ${errorMessage(e)}`));
  }
  log(`fetch-daily: done in ${Math.round((Date.now() - started) / 1_000)} s`);
  if (failures.length > 0) throw new Error(failures.join('; '));
}

main().catch((e: unknown) => {
  // Even an unexpected crash leaves the build able to run: the page copes without data.
  console.error(`fetch-daily crashed: ${errorMessage(e)}`);
  process.exitCode = 1;
});
