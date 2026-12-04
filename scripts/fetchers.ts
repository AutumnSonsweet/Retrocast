/**
 * One fetcher per desk. Each takes a `get(url)` so tests can feed it saved
 * responses. A fetcher either returns validated data or throws; the caller
 * decides what a failure means (keep yesterday's data, mark it stale).
 */
import {
  DOMAIN_KEYS,
  type DomainDataMap,
  type History,
  type KeysOf,
  type ResultsOf,
} from '../src/data/schema.ts';
import { CITIES } from '../src/domains/cities.ts';
import {
  type FootballData,
  LEAGUES,
  type League,
  type Match,
  matchdayOf,
  matchesOnMatchday,
  parseEvents,
  pastLeagueUrl,
  roundUrl,
  sortMatches,
} from '../src/domains/football.ts';
import {
  CFETS,
  type Fixing,
  type FxData,
  fixingOn,
  frankfurterUrl,
  PARITIES,
  parseRates,
} from '../src/domains/fx.ts';
import { CWL_SSQ_URL, lastDrawDay, parseCwlSsq, type SsqDraw } from '../src/domains/lottery.ts';
import {
  type Bar,
  csindexPerfUrl,
  eastmoneyKlineUrl,
  INDICES,
  type IndexQuote,
  type MarketData,
  parseCsindexPerf,
  parseEastmoneyKline,
  pickSession,
} from '../src/domains/market.ts';
import { type LimitUpData, parseZtPool, rankLimitUps, ztPoolUrl } from '../src/domains/stocks.ts';
import { forecastUrlMany, type NationalWeather, parseNational } from '../src/domains/weather.ts';
import { addDays, diffDays } from '../src/lib/date.ts';
import { unlessAborted } from '../src/lib/http.ts';
import { errorMessage, ParseError } from '../src/lib/validate.ts';

export type Get = (url: string) => Promise<unknown>;

export interface FetchContext {
  get: Get;
  /** Issue date, in the edition's clock (Beijing for the Chinese edition, UTC for the global one). */
  issueDate: string;
  /** The day being predicted: issueDate − 1. */
  targetDate: string;
  sleep?: (ms: number) => Promise<void>;
  /** Aborts when the edition's time budget runs out. */
  signal?: AbortSignal;
  log?: (msg: string) => void;
}

/** Sessions older than this are not "the previous trading day", they are a broken feed. */
export const MAX_SESSION_GAP_DAYS = 15;

export async function fetchWeather(ctx: FetchContext): Promise<NationalWeather> {
  const raw = await ctx.get(forecastUrlMany(CITIES));
  return parseNational(raw, CITIES, ctx.targetDate);
}

async function sessionFor(
  ctx: FetchContext,
  code: string,
  secid: string,
): Promise<{ bar: Bar; source: IndexQuote['source'] }> {
  const errors: string[] = [];
  try {
    const bar = pickSession(
      parseEastmoneyKline(await ctx.get(eastmoneyKlineUrl(secid))),
      ctx.targetDate,
    );
    if (bar) return { bar, source: 'eastmoney' };
    errors.push('eastmoney: no session on or before target');
  } catch (e) {
    errors.push(`eastmoney: ${errorMessage(e)}`);
  }
  try {
    const start = addDays(ctx.targetDate, -MAX_SESSION_GAP_DAYS);
    const bar = pickSession(
      parseCsindexPerf(await ctx.get(csindexPerfUrl(code, start, ctx.targetDate))),
      ctx.targetDate,
    );
    if (bar) return { bar, source: 'csindex' };
    errors.push('csindex: no session on or before target');
  } catch (e) {
    errors.push(`csindex: ${errorMessage(e)}`);
  }
  throw new Error(`${code}: ${errors.join('; ')}`);
}

export async function fetchMarket(ctx: FetchContext): Promise<MarketData> {
  const quotes: IndexQuote[] = [];
  const errors: string[] = [];
  for (const spec of INDICES) {
    try {
      const { bar, source } = await sessionFor(ctx, spec.code, spec.secid);
      quotes.push({ ...bar, code: spec.code, name: spec.name, source });
    } catch (e) {
      errors.push(errorMessage(e));
    }
  }
  if (quotes.length === 0) throw new Error(`market: ${errors.join(' | ')}`);
  // If the two indices disagree on the session, keep only the newest one.
  const tradeDate =
    quotes
      .map((q) => q.date)
      .sort()
      .at(-1) ?? ctx.targetDate;
  if (diffDays(tradeDate, ctx.targetDate) > MAX_SESSION_GAP_DAYS) {
    throw new ParseError(`market: latest session ${tradeDate} is too old`);
  }
  for (const e of errors) ctx.log?.(`  market partial: ${e}`);
  return {
    targetDate: ctx.targetDate,
    tradeDate,
    indices: quotes.filter((q) => q.date === tradeDate),
  };
}

/**
 * Limit-up pool for the session we report. With the market's session date we
 * ask once; without it we walk back day by day until a non-empty pool shows up.
 */
export async function fetchStocks(ctx: FetchContext, tradeDate?: string): Promise<LimitUpData> {
  const candidates = tradeDate
    ? [tradeDate]
    : Array.from({ length: 10 }, (_, i) => addDays(ctx.targetDate, -i));
  for (const date of candidates) {
    const pool = parseZtPool(await ctx.get(ztPoolUrl(date)));
    if (pool.total > 0 && pool.stocks.length > 0) {
      return {
        targetDate: ctx.targetDate,
        tradeDate: date,
        total: pool.total,
        top: rankLimitUps(pool.stocks),
      };
    }
  }
  throw new ParseError('stocks: no limit-up pool found for the session');
}

/**
 * The RMB central parity of each currency, one request each: Frankfurter
 * keeps CFETS's own figures only when asked in the direction CFETS quotes.
 * Each request covers a fortnight, enough to reach back over a Golden Week.
 */
export async function fetchFx(ctx: FetchContext): Promise<FxData> {
  const from = addDays(ctx.targetDate, -MAX_SESSION_GAP_DAYS);
  const found: (Fixing & { date: string })[] = [];
  const errors: string[] = [];
  for (const spec of PARITIES) {
    try {
      const rows = parseRates(
        await ctx.get(frankfurterUrl(spec.code, ['CNY'], from, ctx.targetDate, CFETS)),
      );
      const f = fixingOn(rows, spec.code, 'CNY', ctx.targetDate);
      if (!f) throw new ParseError(`${spec.code}: no parity on or before target`);
      found.push({ code: spec.code, rate: f.rate, prev: f.prev, date: f.date });
    } catch (e) {
      errors.push(`${spec.code}: ${errorMessage(e)}`);
    }
  }
  const fixDate =
    found
      .map((f) => f.date)
      .sort()
      .at(-1) ?? null;
  if (fixDate === null || !found.some((f) => f.code === 'USD' && f.date === fixDate)) {
    throw new Error(`fx: no dollar parity for the latest day (${errors.join(' | ')})`);
  }
  if (diffDays(fixDate, ctx.targetDate) > MAX_SESSION_GAP_DAYS) {
    throw new ParseError(`fx: latest parity ${fixDate} is too old`);
  }
  for (const e of errors) ctx.log?.(`  fx partial: ${e}`);
  return {
    targetDate: ctx.targetDate,
    fixDate,
    rates: found
      .filter((f) => f.date === fixDate)
      .map(({ code, rate, prev }) => ({ code, rate, prev })),
  };
}

export async function fetchLottery(ctx: FetchContext): Promise<SsqDraw> {
  const draw = parseCwlSsq(await ctx.get(CWL_SSQ_URL));
  // Draws are Tue/Thu/Sun; anything newer than the target or older than a week is suspicious.
  const age = diffDays(draw.date, ctx.targetDate);
  if (age < 0 || age > 7) throw new ParseError(`lottery: draw date ${draw.date} is out of range`);
  return draw;
}

/**
 * The 双色球 desk asks the lottery's site only on the morning after a draw,
 * the one time a draw it does not hold yet can be there. On other days the
 * newest draw it holds is still the newest there is, and is shown again.
 * cwl.gov.cn turns GitHub's runners away, so this keeps the refusals to a few
 * a week rather than two a day.
 */
export function lotteryOf(ctx: FetchContext, held: SsqDraw | undefined): Promise<SsqDraw> {
  const due = lastDrawDay(ctx.targetDate);
  if (held && held.date >= due) return Promise.resolve(held);
  if (due !== ctx.targetDate) {
    return Promise.reject(new Error(`lottery: the draw of ${due} never came in, not asking again`));
  }
  return fetchLottery(ctx);
}

/** The newest draw the history got fresh. */
export function heldDraw(history: History | undefined): SsqDraw | undefined {
  return history?.days.find((d) => d.slots.lottery?.status === 'ok')?.slots.lottery?.data;
}

export async function fetchFootball(
  ctx: FetchContext,
  pauseMs = 2_500,
  leagues: readonly League[] = LEAGUES,
): Promise<FootballData> {
  const sleep = ctx.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const found: Match[] = [];
  let failures = 0;
  let first = true;
  const politeGet = async (url: string) => {
    if (!first) await sleep(pauseMs);
    first = false;
    return ctx.get(url);
  };
  for (const league of leagues) {
    try {
      const recent = parseEvents(await politeGet(pastLeagueUrl(league.id)));
      found.push(...matchesOnMatchday(recent, ctx.targetDate));
      const latest = recent.sort((a, b) => b.kickoff.localeCompare(a.kickoff))[0];
      if (!latest || latest.round === null || latest.season === null) continue;
      const latestDay = matchdayOf(latest);
      if (latestDay === null || latestDay < ctx.targetDate) continue;
      const round = parseEvents(await politeGet(roundUrl(league.id, latest.round, latest.season)));
      found.push(...matchesOnMatchday(round, ctx.targetDate));
    } catch (e) {
      failures += 1;
      ctx.log?.(`  football ${league.name}: ${errorMessage(e)}`);
    }
  }
  if (failures === leagues.length) throw new Error('football: every league request failed');
  if (found.length === 0 && failures > 0) {
    throw new Error(
      'football: no matches found and some leagues failed, refusing to claim a quiet day',
    );
  }
  return { targetDate: ctx.targetDate, matches: sortMatches(found) };
}

export type Outcome = { ok: boolean; detail: string };

export interface RunReportOf<M> {
  results: ResultsOf<M>;
  outcomes: Record<keyof M & string, Outcome>;
}

/** One job per desk. Each sees the results of the desks run before it. */
export type JobsOf<M> = {
  [K in keyof M & string]: (done: ResultsOf<M>) => Promise<M[K]>;
};

/**
 * Run an edition's desks in order. Failures are recorded, never thrown.
 * `broken` simulates outages. Once `signal` aborts, the desk in progress and
 * every desk after it fail with the signal's reason, even if a source ignores it.
 */
export async function runDesks<M>(
  keys: KeysOf<M>,
  jobs: JobsOf<M>,
  broken: ReadonlySet<string> = new Set(),
  signal?: AbortSignal,
): Promise<RunReportOf<M>> {
  const results: ResultsOf<M> = {};
  const outcomes = {} as Record<keyof M & string, Outcome>;
  for (const key of keys) {
    try {
      if (broken.has(key)) throw new Error('simulated outage (RETROCAST_BREAK)');
      results[key] = await unlessAborted(jobs[key](results), signal);
      outcomes[key] = { ok: true, detail: 'ok' };
    } catch (e) {
      outcomes[key] = { ok: false, detail: errorMessage(e) };
    }
  }
  return { results, outcomes };
}

export type RunReport = RunReportOf<DomainDataMap>;

/** The Chinese edition. The limit-up board follows the index session it reports. */
export function runAll(
  ctx: FetchContext,
  broken: ReadonlySet<string> = new Set(),
  history?: History,
): Promise<RunReport> {
  return runDesks<DomainDataMap>(
    DOMAIN_KEYS,
    {
      weather: () => fetchWeather(ctx),
      market: () => fetchMarket(ctx),
      stocks: (done) => fetchStocks(ctx, done.market?.tradeDate),
      fx: () => fetchFx(ctx),
      lottery: () => lotteryOf(ctx, heldDraw(history)),
      football: () => fetchFootball(ctx),
    },
    broken,
    ctx.signal,
  );
}
