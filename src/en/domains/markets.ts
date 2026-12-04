/**
 * Six major indices. Yahoo's chart endpoint is the main source (keyless,
 * unofficial); Eastmoney's kline feed is the backup for the five indices
 * whose Eastmoney codes are unambiguous.
 */
import { type Bar, eastmoneyKlineUrl, parseEastmoneyKline } from '../../domains/market.ts';
import type { Prophecy, QuoteRow, SourceLink } from '../../domains/types.ts';
import { isIsoDate } from '../../lib/date.ts';
import { pick } from '../../lib/seed.ts';
import {
  expectArray,
  expectRecord,
  isRecord,
  ParseError,
  toNumber,
  toText,
} from '../../lib/validate.ts';
import {
  direction,
  enDayDate,
  enShortDate,
  enWhen,
  numberWord,
  pctSigned,
  points,
} from '../format.ts';
import { NO_ADVICE_EN, SOURCES_EN } from '../sources.ts';
import { marketsTemplates } from '../templates/markets.ts';

export interface GlobalIndexSpec {
  code: string;
  /** Table name. */
  name: string;
  /** How it is read out mid-sentence. */
  spoken: string;
  yahoo: string;
  /** Eastmoney secid, or null where we cannot be sure which index Eastmoney means. */
  eastmoney: string | null;
}

export const GLOBAL_INDICES: readonly GlobalIndexSpec[] = [
  { code: 'SPX', name: 'S&P 500', spoken: 'the S&P 500', yahoo: '^GSPC', eastmoney: '100.SPX' },
  { code: 'DJI', name: 'Dow Jones', spoken: 'the Dow', yahoo: '^DJI', eastmoney: '100.DJIA' },
  {
    code: 'IXIC',
    name: 'Nasdaq Composite',
    spoken: 'the Nasdaq Composite',
    yahoo: '^IXIC',
    eastmoney: null,
  },
  { code: 'FTSE', name: 'FTSE 100', spoken: 'the FTSE 100', yahoo: '^FTSE', eastmoney: '100.FTSE' },
  { code: 'DAX', name: 'DAX', spoken: 'the DAX', yahoo: '^GDAXI', eastmoney: '100.GDAXI' },
  {
    code: 'N225',
    name: 'Nikkei 225',
    spoken: 'the Nikkei 225',
    yahoo: '^N225',
    eastmoney: '100.N225',
  },
];

export interface GlobalQuote extends Bar {
  code: string;
  name: string;
  source: 'yahoo' | 'eastmoney';
}

export interface MarketsData {
  /** The UTC day asked about. */
  targetDate: string;
  /** Each index's own last session on or before the target. Sessions can differ by exchange. */
  quotes: GlobalQuote[];
}

export function yahooChartUrl(symbol: string): string {
  return `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=1mo&interval=1d`;
}

export { eastmoneyKlineUrl };

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Calendar date of an instant on the exchange's own clock. */
function exchangeDate(seconds: number, timeZone: string | null, gmtoffset: number): string | null {
  const t = new Date(seconds * 1000);
  if (timeZone) {
    try {
      const d = new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(t);
      if (isIsoDate(d)) return d;
    } catch {
      // Unknown zone name: fall back to the fixed offset below.
    }
  }
  const d = new Date((seconds + gmtoffset) * 1000).toISOString().slice(0, 10);
  return isIsoDate(d) ? d : null;
}

/**
 * Yahoo chart: parallel arrays of session timestamps and closes. The change
 * of each session is worked out from the close before it, the first one from
 * `chartPreviousClose`.
 */
export function parseYahooChart(raw: unknown): Bar[] {
  const root = expectRecord(expectRecord(raw, 'yahoo').chart, 'yahoo.chart');
  if (root.error !== null && root.error !== undefined) {
    throw new ParseError(`yahoo: ${JSON.stringify(root.error).slice(0, 120)}`);
  }
  const [result] = expectArray(root.result, 'yahoo.chart.result');
  const r = expectRecord(result, 'yahoo.chart.result[0]');
  const meta = expectRecord(r.meta, 'yahoo meta');
  const stamps = expectArray(r.timestamp, 'yahoo timestamp');
  const indicators = expectRecord(r.indicators, 'yahoo indicators');
  const [quote] = expectArray(indicators.quote, 'yahoo quote');
  const closes = expectArray(expectRecord(quote, 'yahoo quote[0]').close, 'yahoo close');
  const tz = toText(meta.exchangeTimezoneName);
  const offset = toNumber(meta.gmtoffset) ?? 0;
  const byDate = new Map<string, number>();
  stamps.forEach((s, i) => {
    const seconds = toNumber(s);
    const close = toNumber(closes[i]);
    if (seconds === null || close === null || close <= 0) return;
    const date = exchangeDate(seconds, tz, offset);
    if (date) byDate.set(date, round2(close));
  });
  const dates = [...byDate.keys()].sort();
  let prev = toNumber(meta.chartPreviousClose);
  const bars: Bar[] = [];
  for (const date of dates) {
    const close = byDate.get(date);
    if (close === undefined) continue;
    if (prev !== null && prev > 0) {
      const change = round2(close - prev);
      bars.push({ date, close, change, changePct: Math.round((change / prev) * 1e6) / 1e4 });
    }
    prev = close;
  }
  if (bars.length === 0) throw new ParseError('yahoo: no usable sessions');
  return bars;
}

export { parseEastmoneyKline };

function spoken(q: GlobalQuote): string {
  return GLOBAL_INDICES.find((i) => i.code === q.code)?.spoken ?? q.name;
}

/** `the S&P 500 closed at 7,405.98, up 0.06%` */
export function leadText(q: GlobalQuote): string {
  const pct = Math.abs(q.changePct).toFixed(2);
  switch (direction(q.changePct)) {
    case 'up':
      return `${spoken(q)} closed at ${points(q.close)}, up ${pct}%`;
    case 'down':
      return `${spoken(q)} closed at ${points(q.close)}, down ${pct}%`;
    case 'flat':
      return `${spoken(q)} closed unchanged at ${points(q.close)}`;
  }
}

/** The biggest mover other than the lead, as a whole sentence with a leading space. */
export function elsewhereText(quotes: readonly GlobalQuote[], lead: GlobalQuote): string {
  const others = quotes.filter((q) => q !== lead);
  const [first] = others;
  if (!first) return '';
  const mover = others.reduce(
    (a, b) => (Math.abs(b.changePct) > Math.abs(a.changePct) ? b : a),
    first,
  );
  const of = `of the ${numberWord(quotes.length)}`;
  const pct = Math.abs(mover.changePct).toFixed(2);
  switch (direction(mover.changePct)) {
    case 'up':
      return ` Elsewhere, ${spoken(mover)} had the best day ${of}, up ${pct}%.`;
    case 'down':
      return ` Elsewhere, ${spoken(mover)} had the roughest day ${of}, down ${pct}%.`;
    case 'flat':
      return ` Elsewhere, nothing moved much. ${capitalize(spoken(mover))} finished flat.`;
  }
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function renderMarkets(m: MarketsData, today: string): Prophecy | null {
  const quotes = GLOBAL_INDICES.map((spec) => m.quotes.find((q) => q.code === spec.code)).filter(
    (q): q is GlobalQuote => q !== undefined,
  );
  if (quotes.length === 0) return null;
  const session =
    quotes
      .map((q) => q.date)
      .sort()
      .at(-1) ?? m.targetDate;
  // The lead is the first index (S&P 500 when present) that traded in the latest session.
  const lead = quotes.find((q) => q.date === session) ?? quotes[0];
  if (!lead) return null;
  const template = pick(marketsTemplates, `${m.targetDate}:markets`);
  const lines = template({
    date: enDayDate(session),
    lead: leadText(lead),
    elsewhere: elsewhereText(
      quotes.filter((q) => q.date === session),
      lead,
    ),
  });
  const closedNote =
    session < m.targetDate
      ? `Markets were closed ${enWhen(m.targetDate, today)}, so we forecast the previous session instead. It is just as accurate. `
      : '';
  const rows: QuoteRow[] = quotes.map((q) => ({
    name: q.name,
    close: points(q.close),
    move: pctSigned(q.changePct),
    dir: direction(q.changePct),
    note: q.date < session ? `last close ${enShortDate(q.date)}` : null,
  }));
  const sources: SourceLink[] = [];
  if (quotes.some((q) => q.source === 'yahoo')) sources.push(SOURCES_EN.yahoo);
  if (quotes.some((q) => q.source === 'eastmoney')) sources.push(SOURCES_EN.eastmoney);
  return {
    key: 'markets',
    desk: 'Markets Desk',
    title: 'Global markets',
    eventDate: session,
    eventTime: 'at the close',
    body: closedNote + lines.body,
    closing: lines.closing,
    exhibit: { kind: 'quotes', rows },
    disclaimer: NO_ADVICE_EN,
    sources,
  };
}

export function isGlobalQuote(v: unknown): v is GlobalQuote {
  return (
    isRecord(v) &&
    typeof v.code === 'string' &&
    typeof v.name === 'string' &&
    isIsoDate(v.date) &&
    [v.close, v.change, v.changePct].every((n) => typeof n === 'number' && Number.isFinite(n)) &&
    (v.source === 'yahoo' || v.source === 'eastmoney')
  );
}
