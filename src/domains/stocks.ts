import { cnMonthDay, compactDate } from '../lib/date.ts';
import { pick } from '../lib/seed.ts';
import { spaceCjk } from '../lib/text.ts';
import { expectRecord, isRecord, ParseError, toNumber, toText } from '../lib/validate.ts';
import { stocksTemplates } from '../templates/stocks.ts';
import { NO_ADVICE, type Prophecy, SOURCES } from './types.ts';

export interface LimitUpStock {
  code: string;
  name: string;
  /** Consecutive limit-up days (连板数). */
  boards: number;
  pct: number;
  /** First time the price sealed at the limit, `HH:MM`. */
  firstSeal: string | null;
}

export interface LimitUpData {
  targetDate: string;
  tradeDate: string;
  total: number;
  /** Top of the board: most consecutive days first, earliest seal next. */
  top: LimitUpStock[];
}

export const TOP_N = 8;

export function ztPoolUrl(date: string): string {
  const params = new URLSearchParams({
    ut: '7eea3edcaed734bea9cbfc24409ed989',
    dpt: 'wz.ztzt',
    Pageindex: '0',
    pagesize: '500',
    sort: 'fbt:asc',
    date: compactDate(date),
  });
  return `https://push2ex.eastmoney.com/getTopicZTPool?${params.toString()}`;
}

/** 92500 → `09:25` */
export function sealTime(raw: unknown): string | null {
  const n = toNumber(raw);
  if (n === null || n < 0) return null;
  const s = String(Math.round(n)).padStart(6, '0');
  const hh = Number(s.slice(0, 2));
  const mm = Number(s.slice(2, 4));
  if (hh > 23 || mm > 59) return null;
  return `${s.slice(0, 2)}:${s.slice(2, 4)}`;
}

export interface ZtPool {
  total: number;
  stocks: LimitUpStock[];
}

/** Eastmoney limit-up pool. An empty pool (weekend, holiday) parses to total 0. */
export function parseZtPool(raw: unknown): ZtPool {
  const root = expectRecord(raw, 'ztpool');
  if (root.data === null || root.data === undefined) return { total: 0, stocks: [] };
  if (!isRecord(root.data)) throw new ParseError('ztpool: data is not an object');
  const pool = Array.isArray(root.data.pool) ? root.data.pool : [];
  const stocks: LimitUpStock[] = [];
  for (const item of pool) {
    if (!isRecord(item)) continue;
    const code = toText(item.c);
    const name = toText(item.n);
    if (code === null || name === null) continue;
    stocks.push({
      code,
      name: name.replace(/\s+/g, ''),
      boards: Math.max(1, Math.round(toNumber(item.lbc) ?? 1)),
      pct: toNumber(item.zdp) ?? 0,
      firstSeal: sealTime(item.fbt),
    });
  }
  const reported = toNumber(root.data.tc);
  const total = Math.max(stocks.length, reported === null ? 0 : Math.round(reported));
  return { total, stocks };
}

export function rankLimitUps(stocks: readonly LimitUpStock[], n = TOP_N): LimitUpStock[] {
  return [...stocks]
    .sort(
      (a, b) =>
        b.boards - a.boards ||
        (a.firstSeal ?? '99:99').localeCompare(b.firstSeal ?? '99:99') ||
        a.code.localeCompare(b.code),
    )
    .slice(0, n);
}

export function leaderText(top: readonly LimitUpStock[]): string {
  const [first] = top;
  if (!first || first.boards < 2) return '当天涨停的全部是首板';
  const tied = top.filter((s) => s.boards === first.boards);
  if (tied.length === 1) return `连板最高的是${first.name}，${first.boards} 连板`;
  const names = tied
    .slice(0, 3)
    .map((s) => s.name)
    .join('、');
  const suffix = tied.length > 3 ? `等 ${tied.length} 只` : '';
  return `连板最高的是${names}${suffix}，均为 ${first.boards} 连板`;
}

export function renderStocks(d: LimitUpData): Prophecy | null {
  if (d.total <= 0 || d.top.length === 0) return null;
  const template = pick(stocksTemplates, `${d.targetDate}:stocks`);
  const { body, closing } = template({
    date: cnMonthDay(d.tradeDate),
    total: d.total,
    leader: leaderText(d.top),
    names: d.top
      .slice(0, 3)
      .map((s) => s.name)
      .join('、'),
  });
  return {
    key: 'stocks',
    desk: '财经频道',
    title: '涨停榜',
    eventDate: d.tradeDate,
    eventTime: '15:00 收盘时',
    body: spaceCjk(body),
    closing: spaceCjk(closing),
    exhibit: {
      kind: 'list',
      items: d.top
        .slice(0, 5)
        .map((s) => (s.boards >= 2 ? `${s.name} ${s.boards} 连板` : `${s.name} 首板`)),
    },
    disclaimer: NO_ADVICE,
    sources: [SOURCES.eastmoney],
  };
}
