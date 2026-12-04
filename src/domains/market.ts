import { cnMonthDay, compactDate, normalizeDate, relativeDay } from '../lib/date.ts';
import { formatMove, formatPoints } from '../lib/format.ts';
import { pick } from '../lib/seed.ts';
import { spaceCjk } from '../lib/text.ts';
import {
  expectArray,
  expectRecord,
  isRecord,
  ParseError,
  toNumber,
  toText,
} from '../lib/validate.ts';
import { marketTemplates } from '../templates/market.ts';
import { NO_ADVICE, type Prophecy, SOURCES, type SourceLink } from './types.ts';

export interface IndexSpec {
  code: string;
  /** Eastmoney secid, e.g. `1.000001`. */
  secid: string;
  name: string;
  /** How the name is read out in copy. */
  spoken: string;
}

export const INDICES: readonly IndexSpec[] = [
  { code: '000001', secid: '1.000001', name: '上证指数', spoken: '上证指数' },
  { code: '000300', secid: '1.000300', name: '沪深300', spoken: '沪深 300' },
];

export interface Bar {
  date: string;
  close: number;
  change: number;
  changePct: number;
}

export interface IndexQuote extends Bar {
  code: string;
  name: string;
  source: 'eastmoney' | 'csindex';
}

export interface MarketData {
  /** The day we wanted ("yesterday" relative to the issue). */
  targetDate: string;
  /** The session actually reported; earlier than targetDate when the market was closed. */
  tradeDate: string;
  indices: IndexQuote[];
}

export function eastmoneyKlineUrl(secid: string, limit = 10): string {
  const params = new URLSearchParams({
    secid,
    fields1: 'f1,f2,f3,f4,f5,f6',
    fields2: 'f51,f52,f53,f54,f55,f56,f57,f58,f59,f60,f61',
    klt: '101',
    fqt: '1',
    end: '20500101',
    lmt: String(limit),
  });
  return `https://push2his.eastmoney.com/api/qt/stock/kline/get?${params.toString()}`;
}

export function csindexPerfUrl(code: string, start: string, end: string): string {
  const params = new URLSearchParams({
    indexCode: code,
    startDate: compactDate(start),
    endDate: compactDate(end),
  });
  return `https://www.csindex.com.cn/csindex-home/perf/index-perf?${params.toString()}`;
}

/**
 * Eastmoney daily klines. Each line is
 * `date,open,close,high,low,volume,amount,amplitude,pct,change,turnover`.
 */
export function parseEastmoneyKline(raw: unknown): Bar[] {
  const root = expectRecord(raw, 'kline');
  if (!isRecord(root.data)) throw new ParseError(`kline: no data (rc=${String(root.rc)})`);
  const lines = expectArray(root.data.klines, 'kline.data.klines');
  const bars: Bar[] = [];
  for (const line of lines) {
    if (typeof line !== 'string') continue;
    const parts = line.split(',');
    const date = normalizeDate(parts[0] ?? '');
    const close = toNumber(parts[2]);
    const changePct = toNumber(parts[8]);
    const change = toNumber(parts[9]);
    if (date === null || close === null || changePct === null || change === null) continue;
    bars.push({ date, close, change, changePct });
  }
  if (bars.length === 0) throw new ParseError('kline: no usable bars');
  return bars.sort((a, b) => a.date.localeCompare(b.date));
}

/** CSIndex index-perf: `{code:"200", data:[{tradeDate:"20261203", close, change, changePct}]}` */
export function parseCsindexPerf(raw: unknown): Bar[] {
  const root = expectRecord(raw, 'csindex');
  if (String(root.code) !== '200') throw new ParseError(`csindex: code ${String(root.code)}`);
  const rows = expectArray(root.data, 'csindex.data');
  const bars: Bar[] = [];
  for (const row of rows) {
    if (!isRecord(row)) continue;
    const date = normalizeDate(toText(row.tradeDate) ?? '');
    const close = toNumber(row.close);
    const change = toNumber(row.change);
    const changePct = toNumber(row.changePct);
    if (date === null || close === null || change === null || changePct === null) continue;
    bars.push({ date, close, change, changePct });
  }
  if (bars.length === 0) throw new ParseError('csindex: no usable rows');
  return bars.sort((a, b) => a.date.localeCompare(b.date));
}

/** Latest bar on or before the target date. Later bars (today's live session) are ignored. */
export function pickSession(bars: readonly Bar[], targetDate: string): Bar | null {
  let best: Bar | null = null;
  for (const bar of bars) {
    if (bar.date <= targetDate && (best === null || bar.date > best.date)) best = bar;
  }
  return best;
}

export function marketTrend(indices: readonly IndexQuote[]): string {
  const ups = indices.filter((i) => Number(i.changePct.toFixed(2)) > 0).length;
  const downs = indices.filter((i) => Number(i.changePct.toFixed(2)) < 0).length;
  if (ups === indices.length) return '普涨';
  if (downs === indices.length) return '齐跌';
  if (ups === 0 && downs === 0) return '走平';
  return '涨跌互现';
}

function spokenName(q: IndexQuote): string {
  return INDICES.find((i) => i.code === q.code)?.spoken ?? q.name;
}

export function marketFacts(indices: readonly IndexQuote[]): string {
  return indices
    .map((q) => {
      const move = formatMove(q.changePct);
      return `${spokenName(q)}收于 ${formatPoints(q.close)}，${move}`;
    })
    .join('；');
}

/** `today` is the reader's Beijing date; it decides whether the closed day reads as "昨天". */
export function renderMarket(m: MarketData, today: string): Prophecy | null {
  if (m.indices.length === 0) return null;
  const template = pick(marketTemplates, `${m.targetDate}:market`);
  const lines = template({
    date: cnMonthDay(m.tradeDate),
    facts: marketFacts(m.indices),
    trend: marketTrend(m.indices),
  });
  const closedNote =
    m.tradeDate < m.targetDate
      ? `${relativeDay(m.targetDate, today)}休市。本台预测的是上一个交易日，同样准确。`
      : '';
  const sources: SourceLink[] = [];
  if (m.indices.some((i) => i.source === 'eastmoney')) sources.push(SOURCES.eastmoney);
  if (m.indices.some((i) => i.source === 'csindex')) sources.push(SOURCES.csindex);
  return {
    key: 'market',
    desk: '财经频道',
    title: '大盘',
    eventDate: m.tradeDate,
    eventTime: '15:00 收盘时',
    body: spaceCjk(closedNote + lines.body),
    closing: spaceCjk(lines.closing),
    disclaimer: NO_ADVICE,
    sources,
  };
}
