/**
 * The global edition's desks: what each stores, how it is checked when read
 * back, how its facts are counted and how it is drawn. Issues are dated in UTC.
 */
import type { Desks, DomainMeta } from '../data/cards.ts';
import {
  isFootballData,
  isFxData,
  isNationalWeather,
  list,
  num,
  numOrNull,
  parseArchiveOf,
  parseHistoryOf,
  parseLatestOf,
  type Shelf,
  str,
} from '../data/guards.ts';
import type { Ledger } from '../data/history.ts';
import type { ArchiveOf, DayOf, HistoryOf, LatestOf } from '../data/schema.ts';
import type { FootballData } from '../domains/football.ts';
import type { FxData } from '../domains/fx.ts';
import type { Prophecy } from '../domains/types.ts';
import type { NationalWeather } from '../domains/weather.ts';
import { isIsoDate } from '../lib/date.ts';
import { isRecord } from '../lib/validate.ts';
import { renderFootballEn } from './domains/football.ts';
import { renderFxEn } from './domains/fx.ts';
import { renderUsLottery, type UsDraw, type UsLotteryData } from './domains/lottery.ts';
import { isGlobalQuote, type MarketsData, renderMarkets } from './domains/markets.ts';
import { type Game, type NbaData, renderNba } from './domains/nba.ts';
import { type NobelData, type NobelPrize, renderNobel } from './domains/nobel.ts';
import { renderWorldWeather } from './domains/weather.ts';

export const EN_KEYS = ['weather', 'markets', 'fx', 'football', 'nba', 'lottery', 'nobel'] as const;
export type EnKey = (typeof EN_KEYS)[number];

export interface EnDataMap {
  weather: NationalWeather;
  markets: MarketsData;
  fx: FxData;
  football: FootballData;
  nba: NbaData;
  lottery: UsLotteryData;
  nobel: NobelData;
}

export type EnDay = DayOf<EnDataMap>;
export type EnHistory = HistoryOf<EnDataMap>;
export type EnLatest = LatestOf<EnDataMap>;
export type EnArchive = ArchiveOf<EnDataMap>;

/* Guards ------------------------------------------------------------------ */

export function isMarketsData(v: unknown): v is MarketsData {
  return (
    isRecord(v) && isIsoDate(v.targetDate) && list(v.quotes, isGlobalQuote) && v.quotes.length > 0
  );
}

function isGame(v: unknown): v is Game {
  return (
    isRecord(v) &&
    str(v.home) &&
    str(v.away) &&
    str(v.homeShort) &&
    str(v.awayShort) &&
    num(v.homeScore) &&
    num(v.awayScore) &&
    num(v.overtime) &&
    str(v.tipoff) &&
    !Number.isNaN(Date.parse(v.tipoff))
  );
}

export function isNbaData(v: unknown): v is NbaData {
  return isRecord(v) && isIsoDate(v.targetDate) && list(v.games, isGame);
}

const ball = (v: unknown): v is string => typeof v === 'string' && /^\d{2}$/.test(v);

function isUsDraw(v: unknown): v is UsDraw {
  return (
    isRecord(v) &&
    (v.game === 'powerball' || v.game === 'megamillions') &&
    isIsoDate(v.date) &&
    list(v.main, ball) &&
    v.main.length === 5 &&
    ball(v.bonus) &&
    numOrNull(v.multiplier)
  );
}

export function isUsLotteryData(v: unknown): v is UsLotteryData {
  return isRecord(v) && isIsoDate(v.targetDate) && list(v.draws, isUsDraw) && v.draws.length > 0;
}

function isNobelPrize(v: unknown): v is NobelPrize {
  return (
    isRecord(v) &&
    str(v.category) &&
    isIsoDate(v.date) &&
    list(v.laureates, str) &&
    v.laureates.length > 0
  );
}

export function isNobelData(v: unknown): v is NobelData {
  return (
    isRecord(v) &&
    isIsoDate(v.targetDate) &&
    num(v.year) &&
    list(v.prizes, isNobelPrize) &&
    v.prizes.length > 0
  );
}

export const EN_SHELF: Shelf<EnDataMap> = {
  keys: EN_KEYS,
  guards: {
    weather: isNationalWeather,
    markets: isMarketsData,
    fx: isFxData,
    football: isFootballData,
    nba: isNbaData,
    lottery: isUsLotteryData,
    nobel: isNobelData,
  },
};

export const parseEnHistory = (v: unknown): EnHistory => parseHistoryOf(EN_SHELF, v);
export const parseEnLatest = (v: unknown): EnLatest => parseLatestOf(EN_SHELF, v);
export const parseEnArchive = (v: unknown): EnArchive => parseArchiveOf(EN_SHELF, v);

/* Counting ---------------------------------------------------------------- */

/**
 * The Nobel card restates the same prizes every day of the year, so it adds
 * nothing to the running count. A draw counts once, in the issue about the
 * day it was drawn.
 */
export const EN_LEDGER: Ledger<EnDataMap> = {
  keys: EN_KEYS,
  count: {
    weather: (d) => d.cities.length,
    markets: (d) => d.quotes.length,
    // No reference rates at weekends and on TARGET holidays; the card then repeats the last ones.
    fx: (d, targetDate) => (d.fixDate === targetDate ? d.rates.length : 0),
    football: (d) => Math.max(1, d.matches.length),
    nba: (d) => Math.max(1, d.games.length),
    lottery: (d, targetDate) => d.draws.filter((x) => x.date === targetDate).length,
    nobel: () => 0,
  },
};

/* Drawing ----------------------------------------------------------------- */

export const EN_META: Record<EnKey, DomainMeta> = {
  weather: { desk: 'Weather Desk', title: 'World weather', optional: false },
  markets: { desk: 'Markets Desk', title: 'Global markets', optional: false },
  fx: { desk: 'Currency Desk', title: 'Euro reference rates', optional: true },
  football: { desk: 'Sports Desk', title: 'European football', optional: true },
  nba: { desk: 'Sports Desk', title: 'NBA', optional: true },
  lottery: { desk: 'Lottery Desk', title: 'Powerball and Mega Millions', optional: true },
  nobel: { desk: 'Nobel Desk', title: 'Nobel Prizes', optional: true },
};

export function renderEnSlot(day: EnDay, key: EnKey, today: string): Prophecy | null {
  const s = day.slots;
  switch (key) {
    case 'weather':
      return s.weather ? renderWorldWeather(s.weather.data) : null;
    case 'markets':
      return s.markets ? renderMarkets(s.markets.data, today) : null;
    case 'fx':
      return s.fx ? renderFxEn(s.fx.data, today) : null;
    case 'football':
      return s.football ? renderFootballEn(s.football.data) : null;
    case 'nba':
      return s.nba ? renderNba(s.nba.data) : null;
    case 'lottery':
      return s.lottery ? renderUsLottery(s.lottery.data) : null;
    case 'nobel':
      return s.nobel ? renderNobel(s.nobel.data) : null;
  }
}

export const EN_DESKS: Desks<EnDataMap> = {
  order: EN_KEYS,
  meta: EN_META,
  render: renderEnSlot,
};
