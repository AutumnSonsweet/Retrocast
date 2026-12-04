import type { FootballData } from '../domains/football.ts';
import type { FxData } from '../domains/fx.ts';
import type { SsqDraw } from '../domains/lottery.ts';
import type { MarketData } from '../domains/market.ts';
import type { LimitUpData } from '../domains/stocks.ts';
import type { NationalWeather } from '../domains/weather.ts';

/*
 * Every edition keeps the same shape of history: one entry per issue, one
 * slot per desk. `M` maps a desk key to the data that desk stores.
 */

export interface Slot<T> {
  /** `stale` means today's fetch failed and this is the last good data. */
  status: 'ok' | 'stale';
  data: T;
  /** Issue date on which this data was fetched. */
  fetchedOn: string;
}

export type SlotsOf<M> = { [K in keyof M]?: Slot<M[K]> };
export type ResultsOf<M> = { [K in keyof M]?: M[K] };

export interface DayOf<M> {
  /** Issue date in the edition's own clock. Everything in it is about the day before. */
  date: string;
  generatedAt: string;
  slots: SlotsOf<M>;
}

export interface ArchivedTotals {
  days: number;
  predictions: number;
  since: string | null;
}

export interface HistoryOf<M> {
  version: 1;
  updatedAt: string;
  /** Newest first. */
  days: DayOf<M>[];
  /** Totals of days pruned from `days`, so the running count never goes down. */
  archived: ArchivedTotals;
}

export interface Stats {
  predictions: number;
  days: number;
  since: string | null;
}

export interface LatestOf<M> {
  version: 1;
  day: DayOf<M> | null;
  stats: Stats;
}

export interface ArchiveOf<M> {
  version: 1;
  days: DayOf<M>[];
}

/** Desk keys of an edition, in a fixed order. */
export type KeysOf<M> = readonly (keyof M & string)[];

/* The Chinese edition ----------------------------------------------------- */

export const DOMAIN_KEYS = ['weather', 'market', 'stocks', 'fx', 'lottery', 'football'] as const;
export type DomainKey = (typeof DOMAIN_KEYS)[number];

export interface DomainDataMap {
  weather: NationalWeather;
  market: MarketData;
  stocks: LimitUpData;
  fx: FxData;
  lottery: SsqDraw;
  football: FootballData;
}

export type DaySlots = SlotsOf<DomainDataMap>;
export type DomainResults = ResultsOf<DomainDataMap>;
/** An issue of the Chinese edition, dated in Beijing time. */
export type DayEntry = DayOf<DomainDataMap>;
export type History = HistoryOf<DomainDataMap>;
export type Latest = LatestOf<DomainDataMap>;
export type Archive = ArchiveOf<DomainDataMap>;
