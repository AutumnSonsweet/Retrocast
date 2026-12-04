/**
 * Fetchers of the global edition. Issues are dated in UTC: on issue day D
 * every desk reports on D − 1, each in the clock its own world keeps.
 *
 * - weather: 32 world cities, the UTC day (Open-Meteo, timezone=GMT)
 * - markets: each index's last session on or before D − 1, exchange time
 * - fx: the ECB's last reference rates on or before D − 1
 * - football: the matchday D − 1 (UTC date of kick-off)
 * - nba: the US night D − 1, Eastern time, as ESPN and the league date it
 * - lottery: the newest Powerball and Mega Millions draws on or before D − 1, US Eastern
 * - nobel: the newest year whose prizes were all announced by D − 1
 */
import { type FxData, fixingOn, parseRates } from '../src/domains/fx.ts';
import { type Bar, pickSession } from '../src/domains/market.ts';
import { forecastUrlMany, type NationalWeather, parseNational } from '../src/domains/weather.ts';
import { WORLD_CITIES } from '../src/en/cities.ts';
import { LEAGUES_EN } from '../src/en/domains/football.ts';
import { EURO_RATES, ecbUrl } from '../src/en/domains/fx.ts';
import {
  MEGA_MILLIONS_URL,
  POWERBALL_URL,
  parseMegaMillions,
  parsePowerball,
  type UsDraw,
  type UsLotteryData,
} from '../src/en/domains/lottery.ts';
import {
  eastmoneyKlineUrl,
  GLOBAL_INDICES,
  type GlobalIndexSpec,
  type GlobalQuote,
  type MarketsData,
  parseEastmoneyKline,
  parseYahooChart,
  yahooChartUrl,
} from '../src/en/domains/markets.ts';
import {
  countUnfinished,
  espnScoreboardUrl,
  type NbaData,
  parseEspnScoreboard,
} from '../src/en/domains/nba.ts';
import { NOBEL_URL, type NobelData, parseNobel } from '../src/en/domains/nobel.ts';
import { EN_KEYS, type EnDataMap } from '../src/en/edition.ts';
import { addDays, diffDays } from '../src/lib/date.ts';
import { errorMessage, ParseError } from '../src/lib/validate.ts';
import {
  type FetchContext,
  fetchFootball,
  MAX_SESSION_GAP_DAYS,
  type RunReportOf,
  runDesks,
} from './fetchers.ts';

export async function fetchWorldWeather(ctx: FetchContext): Promise<NationalWeather> {
  const raw = await ctx.get(forecastUrlMany(WORLD_CITIES, 'GMT'));
  return parseNational(raw, WORLD_CITIES, ctx.targetDate);
}

async function sessionOf(
  ctx: FetchContext,
  spec: GlobalIndexSpec,
): Promise<{ bar: Bar; source: GlobalQuote['source'] }> {
  const errors: string[] = [];
  try {
    const bar = pickSession(
      parseYahooChart(await ctx.get(yahooChartUrl(spec.yahoo))),
      ctx.targetDate,
    );
    if (bar) return { bar, source: 'yahoo' };
    errors.push('yahoo: no session on or before target');
  } catch (e) {
    errors.push(`yahoo: ${errorMessage(e)}`);
  }
  if (spec.eastmoney !== null) {
    try {
      const bar = pickSession(
        parseEastmoneyKline(await ctx.get(eastmoneyKlineUrl(spec.eastmoney))),
        ctx.targetDate,
      );
      if (bar) return { bar, source: 'eastmoney' };
      errors.push('eastmoney: no session on or before target');
    } catch (e) {
      errors.push(`eastmoney: ${errorMessage(e)}`);
    }
  }
  throw new Error(`${spec.code}: ${errors.join('; ')}`);
}

/** Exchanges keep different holidays, so each index keeps its own last session. */
export async function fetchMarkets(ctx: FetchContext): Promise<MarketsData> {
  const quotes: GlobalQuote[] = [];
  const errors: string[] = [];
  for (const spec of GLOBAL_INDICES) {
    try {
      const { bar, source } = await sessionOf(ctx, spec);
      if (diffDays(bar.date, ctx.targetDate) > MAX_SESSION_GAP_DAYS) {
        throw new ParseError(`${spec.code}: last session ${bar.date} is too old`);
      }
      quotes.push({ ...bar, code: spec.code, name: spec.name, source });
    } catch (e) {
      errors.push(errorMessage(e));
    }
  }
  if (quotes.length === 0) throw new Error(`markets: ${errors.join(' | ')}`);
  for (const e of errors) ctx.log?.(`  markets partial: ${e}`);
  return { targetDate: ctx.targetDate, quotes };
}

/**
 * The ECB's reference rates of the last publication on or before D − 1, in
 * one request. Easter closes TARGET for four days, well inside the window.
 */
export async function fetchEuroRates(ctx: FetchContext): Promise<FxData> {
  const rows = parseRates(
    await ctx.get(ecbUrl(addDays(ctx.targetDate, -MAX_SESSION_GAP_DAYS), ctx.targetDate)),
  );
  const found = EURO_RATES.flatMap((spec) => {
    const f = fixingOn(rows, 'EUR', spec.code, ctx.targetDate);
    return f ? [{ code: spec.code, ...f }] : [];
  });
  const fixDate = found.find((f) => f.code === 'USD')?.date;
  if (fixDate === undefined) throw new ParseError('fx: no euro-dollar rate on or before target');
  if (diffDays(fixDate, ctx.targetDate) > MAX_SESSION_GAP_DAYS) {
    throw new ParseError(`fx: latest reference rates ${fixDate} are too old`);
  }
  return {
    targetDate: ctx.targetDate,
    fixDate,
    rates: found
      .filter((f) => f.date === fixDate)
      .map(({ code, rate, prev }) => ({ code, rate, prev })),
  };
}

/** An empty night is a real answer (the off-season, the All-Star break), not a failure. */
export async function fetchNba(ctx: FetchContext): Promise<NbaData> {
  const raw = await ctx.get(espnScoreboardUrl(ctx.targetDate));
  const games = parseEspnScoreboard(raw);
  const unfinished = countUnfinished(raw);
  if (games.length === 0 && unfinished > 0) {
    throw new ParseError(
      `nba: ${unfinished} games not finished yet, refusing to call a quiet night`,
    );
  }
  if (unfinished > 0) ctx.log?.(`  nba: ${unfinished} games still going, left out`);
  return { targetDate: ctx.targetDate, games };
}

/** Powerball draws three nights a week and Mega Millions two, so a week is already a broken feed. */
const MAX_DRAW_AGE_DAYS = 7;

export async function fetchUsLottery(ctx: FetchContext): Promise<UsLotteryData> {
  const draws: UsDraw[] = [];
  const errors: string[] = [];
  const games: [string, (raw: unknown, onOrBefore: string) => UsDraw][] = [
    [POWERBALL_URL, parsePowerball],
    [MEGA_MILLIONS_URL, parseMegaMillions],
  ];
  for (const [url, parse] of games) {
    try {
      const draw = parse(await ctx.get(url), ctx.targetDate);
      const age = diffDays(draw.date, ctx.targetDate);
      if (age > MAX_DRAW_AGE_DAYS)
        throw new ParseError(`${draw.game}: newest draw ${draw.date} is too old`);
      draws.push(draw);
    } catch (e) {
      errors.push(errorMessage(e));
    }
  }
  if (draws.length === 0) throw new Error(`lottery: ${errors.join(' | ')}`);
  for (const e of errors) ctx.log?.(`  lottery partial: ${e}`);
  return { targetDate: ctx.targetDate, draws };
}

export async function fetchNobel(ctx: FetchContext): Promise<NobelData> {
  return parseNobel(await ctx.get(NOBEL_URL), ctx.targetDate);
}

export type RunReportEn = RunReportOf<EnDataMap>;

export function runAllEn(
  ctx: FetchContext,
  broken: ReadonlySet<string> = new Set(),
  footballPauseMs?: number,
): Promise<RunReportEn> {
  return runDesks<EnDataMap>(
    EN_KEYS,
    {
      weather: () => fetchWorldWeather(ctx),
      markets: () => fetchMarkets(ctx),
      fx: () => fetchEuroRates(ctx),
      football: () => fetchFootball(ctx, footballPauseMs, LEAGUES_EN),
      nba: () => fetchNba(ctx),
      lottery: () => fetchUsLottery(ctx),
      nobel: () => fetchNobel(ctx),
    },
    broken,
    ctx.signal,
  );
}
