import { renderFootball } from '../domains/football.ts';
import { renderFx } from '../domains/fx.ts';
import { renderLottery } from '../domains/lottery.ts';
import { renderMarket } from '../domains/market.ts';
import { renderStocks } from '../domains/stocks.ts';
import type { Prophecy } from '../domains/types.ts';
import { renderNationalWeather } from '../domains/weather.ts';
import { diffDays } from '../lib/date.ts';
import type { DayEntry, DayOf, DomainDataMap, DomainKey, KeysOf } from './schema.ts';

export interface DomainMeta {
  desk: string;
  title: string;
  /** Optional desks vanish quietly when their source has been gone for a while. */
  optional: boolean;
}

/** An optional desk that has been stale this long is taken off the page. */
export const OPTIONAL_GRACE_DAYS = 7;

/** What the page needs to know about an edition's desks. */
export interface Desks<M> {
  /** Display order on the page. */
  order: KeysOf<M>;
  meta: Record<keyof M & string, DomainMeta>;
  /** `today` is the reader's date in the edition's clock. */
  render(day: DayOf<M>, key: keyof M & string, today: string): Prophecy | null;
}

export type CardModel =
  | { kind: 'prophecy'; key: string; meta: DomainMeta; prophecy: Prophecy }
  | { kind: 'resting'; key: string; meta: DomainMeta; lastSeen: string | null };

/** `undefined` when the desk's renderer throws on data that got past the guards. */
function tryRender<M>(
  desks: Desks<M>,
  day: DayOf<M>,
  key: keyof M & string,
  today: string,
): Prophecy | null | undefined {
  try {
    return desks.render(day, key, today);
  } catch {
    return undefined;
  }
}

/** Cards for today's issue. Fresh data becomes a prophecy; stale data becomes a resting card. */
export function todayCardsOf<M>(desks: Desks<M>, day: DayOf<M> | null, today: string): CardModel[] {
  const cards: CardModel[] = [];
  for (const key of desks.order) {
    const meta = desks.meta[key];
    const slot = day?.slots[key];
    if (day && slot?.status === 'ok') {
      const prophecy = tryRender(desks, day, key, today);
      if (prophecy) {
        cards.push({ kind: 'prophecy', key, meta, prophecy });
        continue;
      }
      // One desk's renderer failing rests that desk only, optional or not.
      if (prophecy === undefined) {
        cards.push({ kind: 'resting', key, meta, lastSeen: null });
        continue;
      }
    }
    const lastSeen = slot?.fetchedOn ?? null;
    if (meta.optional) {
      if (lastSeen === null) continue;
      if (day && diffDays(lastSeen, day.date) > OPTIONAL_GRACE_DAYS) continue;
    }
    cards.push({ kind: 'resting', key, meta, lastSeen });
  }
  return cards;
}

/** Prophecies of a past day, fresh slots only. One that fails to render is left out. */
export function archivePropheciesOf<M>(desks: Desks<M>, day: DayOf<M>, today: string): Prophecy[] {
  const out: Prophecy[] = [];
  for (const key of desks.order) {
    if (day.slots[key]?.status !== 'ok') continue;
    const p = tryRender(desks, day, key, today);
    if (p) out.push(p);
  }
  return out;
}

/**
 * Draw each card on its own. A card whose drawing throws becomes its desk's
 * resting card; if even that throws, the card is left out. The other cards,
 * and everything after them on the page, still get drawn.
 */
export function drawCards<T>(
  models: readonly CardModel[],
  draw: (m: CardModel) => T,
  rest: (m: CardModel) => T,
): T[] {
  const out: T[] = [];
  for (const m of models) {
    try {
      out.push(draw(m));
    } catch {
      try {
        out.push(rest(m));
      } catch {
        // Nothing to show for this desk today.
      }
    }
  }
  return out;
}

/* The Chinese edition ----------------------------------------------------- */

export const DOMAIN_META: Record<DomainKey, DomainMeta> = {
  weather: { desk: '气象台', title: '全国天气', optional: false },
  market: { desk: '财经频道', title: '大盘', optional: false },
  stocks: { desk: '财经频道', title: '涨停榜', optional: true },
  fx: { desk: '财经频道', title: '人民币中间价', optional: true },
  football: { desk: '体育频道', title: '足球', optional: true },
  lottery: { desk: '开奖直播间', title: '双色球', optional: true },
};

export const CARD_ORDER: readonly DomainKey[] = [
  'weather',
  'market',
  'stocks',
  'fx',
  'football',
  'lottery',
];

export function renderSlot(day: DayEntry, key: DomainKey, today: string): Prophecy | null {
  const s = day.slots;
  switch (key) {
    case 'weather':
      return s.weather ? renderNationalWeather(s.weather.data) : null;
    case 'market':
      return s.market ? renderMarket(s.market.data, today) : null;
    case 'stocks':
      return s.stocks ? renderStocks(s.stocks.data) : null;
    case 'fx':
      return s.fx ? renderFx(s.fx.data, today) : null;
    case 'lottery':
      return s.lottery ? renderLottery(s.lottery.data) : null;
    case 'football':
      return s.football ? renderFootball(s.football.data) : null;
  }
}

export const ZH_DESKS: Desks<DomainDataMap> = {
  order: CARD_ORDER,
  meta: DOMAIN_META,
  render: renderSlot,
};

export const todayCards = (day: DayEntry | null, today: string) =>
  todayCardsOf(ZH_DESKS, day, today);

export const archiveProphecies = (day: DayEntry, today: string) =>
  archivePropheciesOf(ZH_DESKS, day, today);
