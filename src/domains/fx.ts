/**
 * Exchange rates, from Frankfurter's v2 API. Asked for one provider at a time,
 * it returns only the days that provider actually published, so a weekend or
 * a holiday is simply missing rather than filled in with the day before.
 */
import { cnMonthDay, normalizeDate, relativeDay } from '../lib/date.ts';
import { pick } from '../lib/seed.ts';
import { spaceCjk } from '../lib/text.ts';
import { expectArray, isRecord, ParseError, toNumber, toText } from '../lib/validate.ts';
import { fxTemplates } from '../templates/fx.ts';
import { NO_ADVICE, type Prophecy, SOURCES } from './types.ts';

export interface RateRow {
  date: string;
  base: string;
  quote: string;
  rate: number;
}

/** One currency's rate on the day reported, and on the publication before it. */
export interface Fixing {
  code: string;
  rate: number;
  prev: number | null;
}

/** Both editions store their rates in this shape. */
export interface FxData {
  /** The day we wanted ("yesterday" relative to the issue). */
  targetDate: string;
  /** The day the rates were published; earlier than targetDate at weekends and holidays. */
  fixDate: string;
  rates: Fixing[];
}

export function frankfurterUrl(
  base: string,
  quotes: readonly string[],
  from: string,
  to: string,
  provider: string,
): string {
  const params = new URLSearchParams({
    base,
    quotes: quotes.join(','),
    from,
    to,
    providers: provider,
  });
  return `https://api.frankfurter.dev/v2/rates?${params.toString()}`;
}

/** `[{date, base, quote, rate}]`, oldest first. Unusable rows are skipped. */
export function parseRates(raw: unknown): RateRow[] {
  const rows: RateRow[] = [];
  for (const row of expectArray(raw, 'rates')) {
    if (!isRecord(row)) continue;
    const date = normalizeDate(toText(row.date) ?? '');
    const base = toText(row.base);
    const quote = toText(row.quote);
    const rate = toNumber(row.rate);
    if (date === null || !base || !quote || rate === null || !(rate > 0)) continue;
    rows.push({ date, base, quote, rate });
  }
  if (rows.length === 0) throw new ParseError('rates: no usable rows');
  return rows.sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * The newest rate for `base` → `quote` on or before `day`, with the one
 * published before it. Rows after `day` (a later fetch, a provider ahead of
 * us) are ignored.
 */
export function fixingOn(
  rows: readonly RateRow[],
  base: string,
  quote: string,
  day: string,
): { date: string; rate: number; prev: number | null } | null {
  const usable = rows.filter((r) => r.base === base && r.quote === quote && r.date <= day);
  const last = usable.at(-1);
  if (!last) return null;
  let prev: number | null = null;
  for (const r of usable) if (r.date < last.date) prev = r.rate;
  return { date: last.date, rate: last.rate, prev };
}

/* The Chinese edition: the RMB central parity rates ---------------------- */

export interface ParitySpec {
  code: string;
  name: string;
  /** The parity is quoted per 100 yen and per 1 of everything else. */
  unit: number;
  digits: number;
}

/** In the order the official announcement lists them. */
export const PARITIES: readonly ParitySpec[] = [
  { code: 'USD', name: '美元', unit: 1, digits: 4 },
  { code: 'EUR', name: '欧元', unit: 1, digits: 4 },
  { code: 'JPY', name: '日元', unit: 100, digits: 4 },
  { code: 'HKD', name: '港元', unit: 1, digits: 5 },
  { code: 'GBP', name: '英镑', unit: 1, digits: 4 },
];

export const CFETS = 'CFETS';

export function parityValue(spec: ParitySpec, rate: number): string {
  return (rate * spec.unit).toFixed(spec.digits);
}

/** One basis point is 0.0001 yuan. */
export function basisPoints(rate: number, prev: number): number {
  return Math.round((rate - prev) * 10_000);
}

/**
 * A lower dollar rate is a stronger yuan, which the announcement calls
 * 调升 and a higher one 调贬.
 */
export function parityMove(rate: number, prev: number | null): string {
  if (prev === null) return '';
  const bp = basisPoints(rate, prev);
  if (bp === 0) return '与上一交易日持平';
  return `较上一交易日${bp < 0 ? '调升' : '调贬'} ${Math.abs(bp)} 个基点`;
}

export function parityFacts(usd: Fixing): string {
  const spec = PARITIES[0] as ParitySpec;
  const move = parityMove(usd.rate, usd.prev);
  return `人民币对美元中间价报 ${parityValue(spec, usd.rate)}${move ? `，${move}` : ''}`;
}

/** `today` is the reader's Beijing date; it decides whether the closed day reads as "昨天". */
export function renderFx(d: FxData, today: string): Prophecy | null {
  const shown = PARITIES.flatMap((spec) => {
    const f = d.rates.find((r) => r.code === spec.code);
    return f ? [{ spec, f }] : [];
  });
  const usd = shown.find((s) => s.spec.code === 'USD');
  if (!usd) return null;
  const lines = pick(
    fxTemplates,
    `${d.targetDate}:fx`,
  )({
    date: cnMonthDay(d.fixDate),
    facts: parityFacts(usd.f),
  });
  const closedNote =
    d.fixDate < d.targetDate
      ? `${relativeDay(d.targetDate, today)}外汇市场休市，没有中间价。本台预测的是上一个交易日，同样准确。`
      : '';
  return {
    key: 'fx',
    desk: '财经频道',
    title: '人民币中间价',
    eventDate: d.fixDate,
    eventTime: '9:15 公布时',
    body: spaceCjk(closedNote + lines.body),
    closing: spaceCjk(lines.closing),
    exhibit: {
      kind: 'pairs',
      items: shown.map(({ spec, f }) => ({
        label: `${spec.unit} ${spec.name}`,
        value: `${parityValue(spec, f.rate)} 元`,
      })),
    },
    disclaimer: NO_ADVICE,
    sources: [SOURCES.cfets],
  };
}
