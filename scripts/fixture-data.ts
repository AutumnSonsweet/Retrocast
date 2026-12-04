/**
 * Offline demo data for CI and local end-to-end tests:
 *
 *   node scripts/fixture-data.ts [--clean]
 *
 * Builds two issues of each edition from the saved responses in
 * tests/fixtures. On the second day the market source of each edition is
 * broken on purpose, so the page shows one resting card, a stale-data path
 * and a non-empty archive. `--clean` leaves every source working, which is
 * what the screenshots use. Never touches the network.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { emptyHistory } from '../src/data/guards.ts';
import { type Ledger, mergeDayOf, toArchive, toLatestOf, ZH_LEDGER } from '../src/data/history.ts';
import type { HistoryOf } from '../src/data/schema.ts';
import { EN_LEDGER } from '../src/en/edition.ts';
import type { FetchContext, Outcome, RunReportOf } from './fetchers.ts';
import { runAll } from './fetchers.ts';
import { runAllEn } from './fetchers-en.ts';
import { fixtureGet } from './fixture-routes.ts';

const ROOT = resolve(import.meta.dirname, '..');
const clean = process.argv.includes('--clean');
const noSleep = async () => {};

/** The two issues, with the time each would have been generated. */
const ISSUES = [
  { issueDate: '2026-12-03', targetDate: '2026-12-02', at: '2026-12-02T22:17:00.000Z' },
  { issueDate: '2026-12-04', targetDate: '2026-12-03', at: '2026-12-03T22:17:00.000Z' },
] as const;

async function build<M>(
  name: string,
  outDir: string,
  ledger: Ledger<M>,
  run: (ctx: FetchContext, broken: ReadonlySet<string>) => Promise<RunReportOf<M>>,
  breakOnDay2: string,
): Promise<void> {
  const get = fixtureGet();
  let history: HistoryOf<M> = emptyHistory<M>();
  const lines: string[] = [];
  for (const [i, issue] of ISSUES.entries()) {
    const broken = new Set(i === 1 && !clean ? [breakOnDay2] : []);
    const report = await run(
      { get, issueDate: issue.issueDate, targetDate: issue.targetDate, sleep: noSleep },
      broken,
    );
    history = mergeDayOf(ledger, history, issue.issueDate, report.results, issue.at);
    const summary = Object.entries<Outcome>(report.outcomes)
      .map(([k, o]) => `${k}:${o.ok ? 'ok' : 'fail'}`)
      .join(' ');
    lines.push(`  ${issue.issueDate} ${summary}`);
  }
  await mkdir(outDir, { recursive: true });
  const write = (file: string, value: unknown) =>
    writeFile(resolve(outDir, file), `${JSON.stringify(value)}\n`, 'utf8');
  await write('history.json', history);
  await write('latest.json', toLatestOf(ledger, history));
  await write('archive.json', toArchive(history));
  console.log(`${name}: fixture data written to ${outDir.slice(ROOT.length + 1)}`);
  for (const l of lines) console.log(l);
}

async function main(): Promise<void> {
  await build('zh', resolve(ROOT, 'public/data'), ZH_LEDGER, runAll, 'market');
  await build(
    'en',
    resolve(ROOT, 'public/en/data'),
    EN_LEDGER,
    (ctx, b) => runAllEn(ctx, b, 0),
    'markets',
  );
}

main().catch((e: unknown) => {
  console.error(e);
  process.exitCode = 1;
});
