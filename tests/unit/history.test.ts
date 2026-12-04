import { describe, expect, it } from 'vitest';
import {
  archiveProphecies,
  archivePropheciesOf,
  type CardModel,
  type Desks,
  drawCards,
  OPTIONAL_GRACE_DAYS,
  todayCards,
  todayCardsOf,
  ZH_DESKS,
} from '../../src/data/cards.ts';
import {
  emptyHistory,
  parseArchive,
  parseDayEntry,
  parseHistory,
  parseLatest,
} from '../../src/data/guards.ts';
import {
  computeStats,
  countPredictions,
  mergeDay,
  toArchive,
  toLatest,
} from '../../src/data/history.ts';
import type { DomainDataMap, DomainResults, History } from '../../src/data/schema.ts';
import { CITIES } from '../../src/domains/cities.ts';
import { parseCwlSsq } from '../../src/domains/lottery.ts';
import { parseNational } from '../../src/domains/weather.ts';
import { addDays } from '../../src/lib/date.ts';
import { fixture } from './fixture.ts';

const weather = parseNational(fixture('open-meteo/forecast-cities.json'), CITIES, '2026-12-03');
const lottery = parseCwlSsq(fixture('cwl/ssq.json'));
const market = {
  targetDate: '2026-12-03',
  tradeDate: '2026-12-03',
  indices: [
    {
      code: '000001',
      name: '上证指数',
      date: '2026-12-03',
      close: 3664.02,
      change: -3.74,
      changePct: -0.1,
      source: 'eastmoney' as const,
    },
  ],
};
const full: DomainResults = { weather, market, lottery };
const T = '2026-12-04T08:30:00.000Z';

describe('mergeDay', () => {
  it('stores fresh results as ok', () => {
    const h = mergeDay(emptyHistory(), '2026-12-04', full, T);
    expect(h.days).toHaveLength(1);
    expect(h.days[0]?.slots.weather).toMatchObject({ status: 'ok', fetchedOn: '2026-12-04' });
    expect(h.days[0]?.slots.stocks).toBeUndefined();
  });
  it('carries yesterday’s data forward as stale when a source fails', () => {
    const day1 = mergeDay(emptyHistory(), '2026-12-03', full, T);
    const day2 = mergeDay(day1, '2026-12-04', { weather }, T);
    expect(day2.days[0]?.slots.weather?.status).toBe('ok');
    expect(day2.days[0]?.slots.market).toMatchObject({ status: 'stale', fetchedOn: '2026-12-03' });
    expect(day2.days[0]?.slots.lottery?.status).toBe('stale');
  });
  it('keeps a morning success when the afternoon rerun fails', () => {
    const morning = mergeDay(emptyHistory(), '2026-12-04', full, T);
    const rerun = mergeDay(morning, '2026-12-04', {}, T);
    expect(rerun.days).toHaveLength(1);
    expect(rerun.days[0]?.slots.market?.status).toBe('ok');
  });
  it('replaces a same-day entry instead of duplicating it', () => {
    const a = mergeDay(emptyHistory(), '2026-12-04', { weather }, T);
    const b = mergeDay(a, '2026-12-04', full, T);
    expect(b.days).toHaveLength(1);
    expect(b.days[0]?.slots.lottery?.status).toBe('ok');
  });
  it('prunes old days into the archived totals, so the count never drops', () => {
    let h: History = emptyHistory();
    for (let i = 0; i < 5; i++) h = mergeDay(h, addDays('2026-12-01', i), full, T, 3);
    expect(h.days.map((d) => d.date)).toEqual(['2026-12-05', '2026-12-04', '2026-12-03']);
    expect(h.archived.days).toBe(2);
    expect(h.archived.since).toBe('2026-12-01');
    // 32 cities and one index a day; the 3 December draw only in the 4 December issue.
    expect(computeStats(h)).toEqual({ predictions: 33 * 5 + 1, days: 5, since: '2026-12-01' });
  });
  it('keeps the issue number steady when a day with nothing fresh ages out', () => {
    let h: History = emptyHistory();
    const runs: [string, DomainResults][] = [
      ['2026-12-01', full],
      ['2026-12-02', {}],
      ['2026-12-03', full],
      ['2026-12-04', full],
    ];
    const issues: number[] = [];
    for (const [date, results] of runs) {
      h = mergeDay(h, date, results, T, 2);
      issues.push(computeStats(h).days);
    }
    expect(issues).toEqual([1, 1, 2, 3]);
    expect(h.archived).toMatchObject({ days: 1, since: '2026-12-01' });
  });
  it('counts a draw once, in the issue the morning after it', () => {
    const drawDay = mergeDay(emptyHistory(), '2026-12-04', { lottery }, T);
    const nextDay = mergeDay(drawDay, '2026-12-05', { lottery }, T);
    expect(countPredictions(nextDay.days[1] ?? { date: '', generatedAt: '', slots: {} })).toBe(1);
    expect(countPredictions(nextDay.days[0] ?? { date: '', generatedAt: '', slots: {} })).toBe(0);
    expect(computeStats(nextDay)).toEqual({ predictions: 1, days: 1, since: '2026-12-04' });
  });
  it('does not count stale data', () => {
    const day1 = mergeDay(emptyHistory(), '2026-12-03', full, T);
    const day2 = mergeDay(day1, '2026-12-04', {}, T);
    expect(countPredictions(day2.days[0] ?? { date: '', generatedAt: '', slots: {} })).toBe(0);
    expect(computeStats(day2).days).toBe(1);
  });
  it('counts 32 cities, one index and one draw', () => {
    const h = mergeDay(emptyHistory(), '2026-12-04', full, T);
    expect(toLatest(h).stats.predictions).toBe(34);
  });
});

describe('guards', () => {
  const good = mergeDay(emptyHistory(), '2026-12-04', full, T);
  it('round-trips through JSON', () => {
    expect(parseHistory(JSON.parse(JSON.stringify(good)))).toEqual(good);
  });
  it('turns garbage into an empty history', () => {
    for (const junk of [null, 'x', 42, [], { days: 'no' }]) {
      const h = parseHistory(junk);
      expect(h.days).toEqual([]);
      expect(h.archived).toEqual({ days: 0, predictions: 0, since: null });
    }
  });
  it('drops one broken slot and keeps the rest', () => {
    const raw = JSON.parse(JSON.stringify(good.days[0]));
    raw.slots.weather.data.cities[0].tmax = 'hot';
    raw.slots.lottery.data.red = ['1'];
    raw.slots.market.status = 'maybe';
    const day = parseDayEntry(raw);
    expect(day?.slots.weather).toBeUndefined();
    expect(day?.slots.lottery).toBeUndefined();
    expect(day?.slots.market).toBeUndefined();
  });
  it('drops a day without a valid date and duplicate dates', () => {
    const raw = JSON.parse(JSON.stringify(good));
    raw.days.push({ ...raw.days[0] }, { date: '2026-02-30', slots: {} });
    expect(parseHistory(raw).days).toHaveLength(1);
  });
  it('parses latest and archive payloads defensively', () => {
    expect(parseLatest(JSON.parse(JSON.stringify(toLatest(good)))).day?.date).toBe('2026-12-04');
    expect(parseLatest(undefined)).toEqual({
      version: 1,
      day: null,
      stats: { predictions: 0, days: 0, since: null },
    });
    expect(parseArchive(JSON.parse(JSON.stringify(toArchive(good)))).days).toHaveLength(1);
    expect(parseArchive('nope').days).toEqual([]);
  });
});

describe('today’s cards', () => {
  it('shows fresh desks and hides optional desks that never worked', () => {
    const h = mergeDay(emptyHistory(), '2026-12-04', full, T);
    const cards = todayCards(h.days[0] ?? null, '2026-12-04');
    expect(cards.map((c) => `${c.key}:${c.kind}`)).toEqual([
      'weather:prophecy',
      'market:prophecy',
      'lottery:prophecy',
    ]);
  });
  it('rests a desk whose source failed today', () => {
    const day1 = mergeDay(emptyHistory(), '2026-12-03', full, T);
    const day2 = mergeDay(day1, '2026-12-04', { weather, lottery }, T);
    const cards = todayCards(day2.days[0] ?? null, '2026-12-04');
    expect(cards.find((c) => c.key === 'market')).toMatchObject({
      kind: 'resting',
      lastSeen: '2026-12-03',
    });
    expect(cards.find((c) => c.key === 'weather')?.kind).toBe('prophecy');
  });
  it('rests core desks even with no data at all', () => {
    const cards = todayCards(null, '2026-12-04');
    expect(cards.map((c) => `${c.key}:${c.kind}`)).toEqual(['weather:resting', 'market:resting']);
  });
  it('takes an optional desk off the page after a week of failures', () => {
    let h = mergeDay(emptyHistory(), '2026-11-20', full, T);
    h = mergeDay(h, addDays('2026-11-20', OPTIONAL_GRACE_DAYS), {}, T);
    expect(todayCards(h.days[0] ?? null, '2026-12-04').some((c) => c.key === 'lottery')).toBe(true);
    h = mergeDay(h, addDays('2026-11-20', OPTIONAL_GRACE_DAYS + 1), {}, T);
    const keys = todayCards(h.days[0] ?? null, '2026-12-04').map((c) => c.key);
    expect(keys).not.toContain('lottery');
    expect(keys).toContain('market');
  });
  it('lists only fresh prophecies in the archive', () => {
    const day1 = mergeDay(emptyHistory(), '2026-12-03', full, T);
    const day2 = mergeDay(day1, '2026-12-04', { weather }, T);
    expect(
      archiveProphecies(day2.days[0] ?? { date: '', generatedAt: '', slots: {} }, '2026-12-05').map(
        (p) => p.key,
      ),
    ).toEqual(['weather']);
  });
});

describe('one card failing', () => {
  /** The Chinese desks, except that `broken` throws while it renders. */
  const failing = (...broken: string[]): Desks<DomainDataMap> => ({
    ...ZH_DESKS,
    render: (day, key, today) => {
      if (broken.includes(key)) throw new TypeError(`cannot read ${key}`);
      return ZH_DESKS.render(day, key, today);
    },
  });
  const day = mergeDay(emptyHistory(), '2026-12-04', full, T).days[0] ?? null;

  it('rests that desk and keeps every other card', () => {
    const cards = todayCardsOf(failing('market', 'lottery'), day, '2026-12-04');
    expect(cards.map((c) => `${c.key}:${c.kind}`)).toEqual([
      'weather:prophecy',
      'market:resting',
      'lottery:resting',
    ]);
    expect(cards.find((c) => c.key === 'lottery')).toMatchObject({ lastSeen: null });
  });

  it('leaves it out of the archive and keeps the rest', () => {
    const past = day ?? { date: '', generatedAt: '', slots: {} };
    expect(archivePropheciesOf(failing('weather'), past, '2026-12-05').map((p) => p.key)).toEqual([
      'market',
      'lottery',
    ]);
  });

  it('draws a resting card in place of one whose drawing throws', () => {
    const models = todayCards(day, '2026-12-04');
    const drawn = drawCards(
      models,
      (m) => {
        if (m.key === 'market') throw new Error('no canvas');
        return `${m.key}:${m.kind}`;
      },
      (m: CardModel) => `${m.key}:resting`,
    );
    expect(drawn).toEqual(['weather:prophecy', 'market:resting', 'lottery:prophecy']);
  });

  it('leaves a card out when even its resting card cannot be drawn', () => {
    const models = todayCards(day, '2026-12-04');
    const drawn = drawCards(
      models,
      (m) => {
        if (m.key === 'market') throw new Error('no canvas');
        return m.key;
      },
      (m) => {
        throw new Error(`no ${m.key} either`);
      },
    );
    expect(drawn).toEqual(['weather', 'lottery']);
  });
});
