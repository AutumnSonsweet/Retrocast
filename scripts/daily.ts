/**
 * The moving parts of the daily job, apart from its command line
 * (fetch-daily.ts): the `get` both editions share, the time budgets, and one
 * edition's run from loading its history to writing its files.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { emptyHistory } from '../src/data/guards.ts';
import { type Ledger, mergeDayOf, toArchive, toLatestOf } from '../src/data/history.ts';
import type { HistoryOf } from '../src/data/schema.ts';
import { addDays, isIsoDate } from '../src/lib/date.ts';
import { fetchJson, TimeoutError } from '../src/lib/http.ts';
import { errorMessage } from '../src/lib/validate.ts';
import type { FetchContext, Get, Outcome, RunReportOf } from './fetchers.ts';

/**
 * The whole fetch step. The workflow kills the step at 10 minutes and the job
 * at 20; a normal run takes about two.
 */
export const RUN_BUDGET_MS = 6 * 60_000;
/** One edition normally needs about a minute. */
export const EDITION_BUDGET_MS = 150_000;

/** An edition's time budget ran out. */
export class OutOfTime extends Error {
  override name = 'OutOfTime';
}

/** A host that timed out or could not be reached earlier in the run. */
export class SourceDown extends Error {
  override name = 'SourceDown';
}

const span = (ms: number) => (ms >= 1_000 ? `${Math.round(ms / 1_000)} s` : `${ms} ms`);

export interface Budget {
  signal: AbortSignal;
  /** Wait `ms`, or less if the budget runs out first. */
  sleep(ms: number): Promise<void>;
  /** Stop the clock once the work is done, so it does not hold the process open. */
  end(): void;
}

export function startBudget(ms: number, label: string): Budget {
  const controller = new AbortController();
  const { signal } = controller;
  const stop = () => controller.abort(new OutOfTime(`out of time: ${label} had ${span(ms)}`));
  const timer = ms > 0 ? setTimeout(stop, ms) : undefined;
  if (ms <= 0) stop();
  return {
    signal,
    sleep: (wait) =>
      new Promise<void>((resolve) => {
        if (signal.aborted) {
          resolve();
          return;
        }
        const done = () => {
          clearTimeout(t);
          signal.removeEventListener('abort', done);
          resolve();
        };
        const t = setTimeout(done, wait);
        signal.addEventListener('abort', done, { once: true });
      }),
    end: () => clearTimeout(timer),
  };
}

export interface SharedGetOptions {
  timeoutMs?: number;
  retries?: number;
  backoffMs?: number;
  headers?: Record<string, string>;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  log?: (msg: string) => void;
}

/**
 * The `get` both editions share within one run; give it an edition's budget
 * signal to stop that edition's requests when its time is up.
 *
 * Each URL is fetched once and its answer, a failure included, is kept for
 * the rest of the run: the global edition asks for the same football URLs as
 * the Chinese one. A host that timed out or could not be reached at all is not
 * asked again for anything that run. A request cut short by a budget is
 * forgotten, so the next edition may try it on its own time.
 */
export function sharedGet(options: SharedGetOptions = {}): (signal?: AbortSignal) => Get {
  const { log, ...fetchOptions } = options;
  const seen = new Map<string, Promise<unknown>>();
  const down = new Map<string, string>();
  return (signal) => (url) => {
    const known = seen.get(url);
    if (known) return known;
    const host = new URL(url).host;
    const why = down.get(host);
    if (why !== undefined) {
      return Promise.reject(new SourceDown(`${host} not asked again this run: ${why}`));
    }
    if (signal?.aborted) return Promise.reject(signal.reason);
    const p = fetchJson(url, { ...fetchOptions, signal });
    seen.set(url, p);
    p.catch((e: unknown) => {
      if (e instanceof OutOfTime) {
        seen.delete(url);
      } else if ((e instanceof TimeoutError || e instanceof TypeError) && !down.has(host)) {
        // A timeout, or no connection at all (fetch throws a TypeError).
        down.set(host, errorMessage(e));
        log?.(`  ${host} is down, skipped for the rest of this run`);
      }
    });
    return p;
  };
}

export interface Edition<M> {
  name: string;
  /** `today` on the edition's clock. */
  issueDate: (now: Date) => string;
  clock: string;
  outDir: string;
  cacheFile: string;
  remoteHistory: string;
  parse: (v: unknown) => HistoryOf<M>;
  ledger: Ledger<M>;
  /** `history` is what the edition had before this run. */
  run: (
    ctx: FetchContext,
    broken: ReadonlySet<string>,
    history: HistoryOf<M>,
  ) => Promise<RunReportOf<M>>;
}

export interface EditionOptions {
  /** The run's shared `get`, handed the edition's budget signal. */
  get: (signal: AbortSignal) => Get;
  now: Date;
  /** `--date`: build this issue instead of today's. */
  issueDate?: string | undefined;
  broken: ReadonlySet<string>;
  /** Download the deployed history first (`--no-remote` turns it off). */
  remote: boolean;
  budgetMs: number;
  headers?: Record<string, string>;
  fetchImpl?: typeof fetch;
  log: (msg: string) => void;
}

export interface EditionSummary {
  /** Nothing fresh came in, so the last issue was kept as it was. */
  kept: boolean;
}

function newestDay<M>(h: HistoryOf<M>): string {
  return h.days[0]?.date ?? '';
}

async function loadHistory<M>(
  ed: Edition<M>,
  opts: EditionOptions,
  signal: AbortSignal,
): Promise<HistoryOf<M>> {
  const candidates: { from: string; history: HistoryOf<M> }[] = [];
  if (opts.remote) {
    try {
      const raw = await fetchJson(ed.remoteHistory, {
        timeoutMs: 10_000,
        retries: 2,
        signal,
        headers: opts.headers,
        fetchImpl: opts.fetchImpl,
      });
      candidates.push({ from: 'deployed site', history: ed.parse(raw) });
    } catch (e) {
      opts.log(`[${ed.name}] history: deployed copy unavailable (${errorMessage(e)})`);
    }
  }
  try {
    const raw: unknown = JSON.parse(await readFile(ed.cacheFile, 'utf8'));
    candidates.push({ from: 'local cache', history: ed.parse(raw) });
  } catch {
    opts.log(`[${ed.name}] history: no local cache copy`);
  }
  // Prefer whichever copy has the newest day, then the one with more days.
  candidates.sort(
    (a, b) =>
      newestDay(b.history).localeCompare(newestDay(a.history)) ||
      b.history.days.length - a.history.days.length,
  );
  const best = candidates[0];
  if (!best) {
    opts.log(`[${ed.name}] history: starting fresh`);
    return emptyHistory<M>();
  }
  const n = best.history.days.length;
  opts.log(`[${ed.name}] history: using ${best.from} (${n} day${n === 1 ? '' : 's'})`);
  return best.history;
}

async function writeJson(path: string, value: unknown): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(value)}\n`, 'utf8');
}

async function writeEdition<M>(
  ed: Edition<M>,
  history: HistoryOf<M>,
  status: Record<string, unknown>,
): Promise<number> {
  const latest = toLatestOf(ed.ledger, history);
  await writeJson(resolve(ed.outDir, 'history.json'), history);
  await writeJson(resolve(ed.outDir, 'latest.json'), latest);
  await writeJson(resolve(ed.outDir, 'archive.json'), toArchive(history));
  await writeJson(resolve(ed.outDir, 'status.json'), status);
  await writeJson(ed.cacheFile, history);
  return latest.stats.predictions;
}

/**
 * Fetch, merge and write one edition. Desks still running when the budget
 * runs out are recorded as failed. When no desk has anything fresh, the last
 * issue is written back exactly as it was, rather than an issue of resting
 * cards (or, with no history to hand, an empty site).
 */
export async function runEdition<M>(ed: Edition<M>, opts: EditionOptions): Promise<EditionSummary> {
  const { log, now } = opts;
  const issueDate =
    opts.issueDate && isIsoDate(opts.issueDate) ? opts.issueDate : ed.issueDate(now);
  const targetDate = addDays(issueDate, -1);
  log(
    `[${ed.name}] issue ${issueDate}, predicting ${targetDate} (${ed.clock}), ${span(opts.budgetMs)} to do it`,
  );
  const budget = startBudget(opts.budgetMs, ed.name);
  try {
    const history = await loadHistory(ed, opts, budget.signal);
    const ctx: FetchContext = {
      get: opts.get(budget.signal),
      issueDate,
      targetDate,
      sleep: budget.sleep,
      signal: budget.signal,
      log,
    };
    const { results, outcomes } = await ed.run(ctx, opts.broken, history);
    for (const [key, o] of Object.entries<Outcome>(outcomes)) {
      log(`[${ed.name}] ${o.ok ? 'ok  ' : 'FAIL'} ${key.padEnd(9)} ${o.detail}`);
    }
    // The reasons stay in the run's log: the status file is public.
    const status = {
      issueDate,
      generatedAt: now.toISOString(),
      outcomes: Object.fromEntries(
        Object.entries<Outcome>(outcomes).map(([k, o]) => [k, { ok: o.ok }]),
      ),
    };
    const out = ed.outDir;
    if (Object.keys(results).length === 0) {
      const last = history.days[0];
      if (!last) {
        log(`[${ed.name}] nothing fresh and no earlier issue: ${out} left as it was`);
      } else {
        await writeEdition(ed, history, { ...status, kept: last.date });
        log(`[${ed.name}] nothing fresh: issue ${last.date} written back as it was`);
      }
      return { kept: true };
    }
    const merged = mergeDayOf(ed.ledger, history, issueDate, results, now.toISOString());
    const predictions = await writeEdition(ed, merged, status);
    const n = merged.days.length;
    log(
      `[${ed.name}] wrote ${out} (${n} day${n === 1 ? '' : 's'} kept, ${predictions} predictions so far)`,
    );
    return { kept: false };
  } finally {
    budget.end();
  }
}
