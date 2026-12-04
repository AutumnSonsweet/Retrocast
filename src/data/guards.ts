/**
 * Validation for baked JSON. The page never trusts files blindly: a slot that
 * fails its check is dropped and its card shows the "resting" state instead.
 */
import type { FootballData, Match } from '../domains/football.ts';
import type { Fixing, FxData } from '../domains/fx.ts';
import type { SsqDraw } from '../domains/lottery.ts';
import type { IndexQuote, MarketData } from '../domains/market.ts';
import type { LimitUpData, LimitUpStock } from '../domains/stocks.ts';
import type { CityDay, NationalWeather } from '../domains/weather.ts';
import { isIsoDate } from '../lib/date.ts';
import { isRecord } from '../lib/validate.ts';
import {
  type Archive,
  type ArchiveOf,
  type DayEntry,
  type DayOf,
  DOMAIN_KEYS,
  type DomainDataMap,
  type DomainKey,
  type History,
  type HistoryOf,
  type KeysOf,
  type Latest,
  type LatestOf,
  type Slot,
  type SlotsOf,
  type Stats,
} from './schema.ts';

export const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
export const str = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
export const numOrNull = (v: unknown): v is number | null => v === null || num(v);
export const strOrNull = (v: unknown): v is string | null => v === null || str(v);

export function list<T>(v: unknown, check: (x: unknown) => x is T): v is T[] {
  return Array.isArray(v) && v.every((x) => check(x));
}

export function isCityDay(v: unknown): v is CityDay {
  return (
    isRecord(v) &&
    str(v.id) &&
    str(v.name) &&
    isIsoDate(v.date) &&
    num(v.code) &&
    num(v.tmax) &&
    num(v.tmin) &&
    numOrNull(v.wind) &&
    numOrNull(v.windDir) &&
    num(v.precip)
  );
}

export function isNationalWeather(v: unknown): v is NationalWeather {
  return isRecord(v) && isIsoDate(v.date) && list(v.cities, isCityDay) && v.cities.length > 0;
}

function isIndexQuote(v: unknown): v is IndexQuote {
  return (
    isRecord(v) &&
    str(v.code) &&
    str(v.name) &&
    isIsoDate(v.date) &&
    num(v.close) &&
    num(v.change) &&
    num(v.changePct) &&
    (v.source === 'eastmoney' || v.source === 'csindex')
  );
}

export function isMarketData(v: unknown): v is MarketData {
  return (
    isRecord(v) &&
    isIsoDate(v.targetDate) &&
    isIsoDate(v.tradeDate) &&
    list(v.indices, isIndexQuote) &&
    v.indices.length > 0
  );
}

function isLimitUpStock(v: unknown): v is LimitUpStock {
  return (
    isRecord(v) &&
    str(v.code) &&
    str(v.name) &&
    num(v.boards) &&
    num(v.pct) &&
    strOrNull(v.firstSeal)
  );
}

export function isLimitUpData(v: unknown): v is LimitUpData {
  return (
    isRecord(v) &&
    isIsoDate(v.targetDate) &&
    isIsoDate(v.tradeDate) &&
    num(v.total) &&
    v.total > 0 &&
    list(v.top, isLimitUpStock) &&
    v.top.length > 0
  );
}

const ball = (v: unknown): v is string => typeof v === 'string' && /^\d{2}$/.test(v);

export function isSsqDraw(v: unknown): v is SsqDraw {
  return (
    isRecord(v) &&
    str(v.issue) &&
    isIsoDate(v.date) &&
    list(v.red, ball) &&
    v.red.length === 6 &&
    list(v.blue, ball) &&
    v.blue.length === 1 &&
    numOrNull(v.firstPrizeCount)
  );
}

export function isMatch(v: unknown): v is Match {
  return (
    isRecord(v) &&
    str(v.leagueId) &&
    numOrNull(v.round) &&
    strOrNull(v.season) &&
    str(v.home) &&
    str(v.away) &&
    num(v.homeScore) &&
    num(v.awayScore) &&
    str(v.kickoff) &&
    !Number.isNaN(Date.parse(v.kickoff))
  );
}

function isFixing(v: unknown): v is Fixing {
  return isRecord(v) && str(v.code) && num(v.rate) && v.rate > 0 && numOrNull(v.prev);
}

/** Shared by both editions: the RMB central parity and the ECB's euro rates. */
export function isFxData(v: unknown): v is FxData {
  return (
    isRecord(v) &&
    isIsoDate(v.targetDate) &&
    isIsoDate(v.fixDate) &&
    v.fixDate <= v.targetDate &&
    list(v.rates, isFixing) &&
    v.rates.length > 0
  );
}

export function isFootballData(v: unknown): v is FootballData {
  return isRecord(v) && isIsoDate(v.targetDate) && list(v.matches, isMatch);
}

/** What the parsers need to know about an edition: its desks and a guard per desk. */
export interface Shelf<M> {
  keys: KeysOf<M>;
  guards: { [K in keyof M]: (v: unknown) => v is M[K] };
}

export const ZH_SHELF: Shelf<DomainDataMap> = {
  keys: DOMAIN_KEYS,
  guards: {
    weather: isNationalWeather,
    market: isMarketData,
    stocks: isLimitUpData,
    fx: isFxData,
    lottery: isSsqDraw,
    football: isFootballData,
  },
};

export function isDomainData<K extends DomainKey>(key: K, v: unknown): v is DomainDataMap[K] {
  return ZH_SHELF.guards[key](v);
}

function parseSlot<M, K extends keyof M>(shelf: Shelf<M>, key: K, v: unknown): Slot<M[K]> | null {
  if (!isRecord(v)) return null;
  if (v.status !== 'ok' && v.status !== 'stale') return null;
  if (!isIsoDate(v.fetchedOn)) return null;
  const data = v.data;
  if (!shelf.guards[key](data)) return null;
  return { status: v.status, data, fetchedOn: v.fetchedOn };
}

/** Bad slots are dropped one by one; only a missing/invalid date sinks the whole day. */
export function parseDayOf<M>(shelf: Shelf<M>, v: unknown): DayOf<M> | null {
  if (!isRecord(v) || !isIsoDate(v.date)) return null;
  const slots: SlotsOf<M> = {};
  const rawSlots = isRecord(v.slots) ? v.slots : {};
  for (const key of shelf.keys) {
    const slot = parseSlot(shelf, key, rawSlots[key]);
    if (slot) slots[key] = slot as SlotsOf<M>[typeof key];
  }
  return {
    date: v.date,
    generatedAt: typeof v.generatedAt === 'string' ? v.generatedAt : '',
    slots,
  };
}

function parseDays<M>(shelf: Shelf<M>, v: unknown): DayOf<M>[] {
  if (!Array.isArray(v)) return [];
  const byDate = new Map<string, DayOf<M>>();
  for (const raw of v) {
    const day = parseDayOf(shelf, raw);
    if (day && !byDate.has(day.date)) byDate.set(day.date, day);
  }
  return [...byDate.values()].sort((a, b) => b.date.localeCompare(a.date));
}

export function emptyHistory<M = DomainDataMap>(now = new Date()): HistoryOf<M> {
  return {
    version: 1,
    updatedAt: now.toISOString(),
    days: [],
    archived: { days: 0, predictions: 0, since: null },
  };
}

export function parseHistoryOf<M>(shelf: Shelf<M>, v: unknown): HistoryOf<M> {
  if (!isRecord(v)) return emptyHistory<M>();
  const archived = isRecord(v.archived) ? v.archived : {};
  return {
    version: 1,
    updatedAt: typeof v.updatedAt === 'string' ? v.updatedAt : '',
    days: parseDays(shelf, v.days),
    archived: {
      days: num(archived.days) ? Math.max(0, Math.round(archived.days)) : 0,
      predictions: num(archived.predictions) ? Math.max(0, Math.round(archived.predictions)) : 0,
      since: isIsoDate(archived.since) ? archived.since : null,
    },
  };
}

function parseStats(v: unknown): Stats {
  if (!isRecord(v)) return { predictions: 0, days: 0, since: null };
  return {
    predictions: num(v.predictions) ? Math.max(0, Math.round(v.predictions)) : 0,
    days: num(v.days) ? Math.max(0, Math.round(v.days)) : 0,
    since: isIsoDate(v.since) ? v.since : null,
  };
}

export function parseLatestOf<M>(shelf: Shelf<M>, v: unknown): LatestOf<M> {
  if (!isRecord(v)) return { version: 1, day: null, stats: parseStats(null) };
  return { version: 1, day: parseDayOf(shelf, v.day), stats: parseStats(v.stats) };
}

export function parseArchiveOf<M>(shelf: Shelf<M>, v: unknown): ArchiveOf<M> {
  return { version: 1, days: isRecord(v) ? parseDays(shelf, v.days) : [] };
}

/* The Chinese edition ----------------------------------------------------- */

export const parseDayEntry = (v: unknown): DayEntry | null => parseDayOf(ZH_SHELF, v);
export const parseHistory = (v: unknown): History => parseHistoryOf(ZH_SHELF, v);
export const parseLatest = (v: unknown): Latest => parseLatestOf(ZH_SHELF, v);
export const parseArchive = (v: unknown): Archive => parseArchiveOf(ZH_SHELF, v);
