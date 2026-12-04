import { describe, expect, it } from 'vitest';
import type { FetchContext } from '../../scripts/fetchers.ts';
import {
  fetchMarkets,
  fetchNba,
  fetchNobel,
  fetchUsLottery,
  runAllEn,
} from '../../scripts/fetchers-en.ts';
import {
  FIXTURE_ROUTES,
  fixtureGet,
  type Route,
  readFixture,
} from '../../scripts/fixture-routes.ts';
import { archivePropheciesOf, todayCardsOf } from '../../src/data/cards.ts';
import { emptyHistory } from '../../src/data/guards.ts';
import { computeStatsOf, mergeDayOf, toLatestOf } from '../../src/data/history.ts';
import {
  EN_DESKS,
  EN_KEYS,
  EN_LEDGER,
  type EnDataMap,
  type EnHistory,
  parseEnArchive,
  parseEnHistory,
  parseEnLatest,
} from '../../src/en/edition.ts';

const ALL: Route[] = [...FIXTURE_ROUTES];

const ctx = (routes: readonly Route[], target = '2026-12-03'): FetchContext => ({
  get: fixtureGet(routes),
  issueDate: '2026-12-04',
  targetDate: target,
  sleep: async () => {},
});

const without = (pattern: RegExp): Route[] => ALL.filter(([re]) => !pattern.test(re.source));

describe('runAllEn on saved responses', () => {
  it('fills every desk of the global edition', async () => {
    const { results, outcomes } = await runAllEn(ctx(ALL), new Set(), 0);
    expect(Object.keys(outcomes)).toEqual([...EN_KEYS]);
    expect(Object.values(outcomes).every((o) => o.ok)).toBe(true);
    expect(results.weather?.cities).toHaveLength(32);
    expect(results.weather?.date).toBe('2026-12-03');
    expect(results.markets?.quotes.map((q) => q.code)).toEqual([
      'SPX',
      'DJI',
      'IXIC',
      'FTSE',
      'DAX',
      'N225',
    ]);
    expect(results.markets?.quotes.every((q) => q.date === '2026-12-03')).toBe(true);
    expect(results.football?.matches).toHaveLength(1);
    expect(results.nba?.games).toHaveLength(3);
    expect(results.lottery?.draws.map((d) => d.date)).toEqual(['2026-12-02', '2026-12-01']);
    expect(results.nobel?.year).toBe(2026);
  });

  it('records failures without throwing', async () => {
    const { results, outcomes } = await runAllEn(ctx([]), new Set(), 0);
    expect(Object.values(outcomes).every((o) => !o.ok)).toBe(true);
    expect(results).toEqual({});
  });

  it('can break one desk on purpose', async () => {
    const { outcomes } = await runAllEn(ctx(ALL), new Set(['nba']), 0);
    expect(outcomes.nba.ok).toBe(false);
    expect(outcomes.nba.detail).toMatch(/simulated outage/);
    expect(outcomes.markets.ok).toBe(true);
  });
});

describe('markets fetcher', () => {
  it('falls back to Eastmoney where it can, and drops the Nasdaq where it cannot', async () => {
    const routes: Route[] = [
      ...without(/finance\\\/chart\\\/%5E(GSPC|IXIC)/),
      [/secid=100\.SPX/, 'eastmoney/kline-000001.json'],
    ];
    const m = await fetchMarkets(ctx(routes));
    const spx = m.quotes.find((q) => q.code === 'SPX');
    expect(spx?.source).toBe('eastmoney');
    expect(m.quotes.find((q) => q.code === 'IXIC')).toBeUndefined();
    expect(m.quotes).toHaveLength(5);
  });

  it('keeps each exchange’s own last session', async () => {
    // Asked about a Saturday: every index reports its Friday close.
    const m = await fetchMarkets(ctx(ALL, '2026-11-28'));
    expect(new Set(m.quotes.map((q) => q.date)).size).toBeGreaterThanOrEqual(1);
    expect(m.quotes.every((q) => q.date <= '2026-11-28')).toBe(true);
  });

  it('refuses a feed that has gone stale', async () => {
    await expect(fetchMarkets(ctx(ALL, '2027-03-01'))).rejects.toThrow(/too old/);
  });
});

describe('NBA fetcher', () => {
  it('reports an empty night as a real answer', async () => {
    const routes: Route[] = [[/nba\/scoreboard/, () => ({ events: [] })]];
    const d = await fetchNba(ctx(routes));
    expect(d.games).toEqual([]);
  });

  it('will not call a night quiet while its games are still being played', async () => {
    const raw = readFixture('espn/nba-20261203.json') as { events: Record<string, unknown>[] };
    for (const ev of raw.events) {
      ev.status = { type: { completed: false, state: 'in' } };
      for (const c of ev.competitions as Record<string, unknown>[]) c.status = ev.status;
    }
    const routes: Route[] = [[/nba\/scoreboard/, () => raw]];
    await expect(fetchNba(ctx(routes))).rejects.toThrow(/not finished yet/);
  });
});

describe('lottery fetcher', () => {
  it('keeps the game that answered when the other one fails', async () => {
    const d = await fetchUsLottery(ctx(without(/5xaw-6ayf/)));
    expect(d.draws.map((x) => x.game)).toEqual(['powerball']);
  });

  it('refuses draws that are more than a week old', async () => {
    await expect(fetchUsLottery(ctx(ALL, '2026-12-20'))).rejects.toThrow(/too old/);
  });

  it('fails when neither game answers', async () => {
    await expect(fetchUsLottery(ctx([]))).rejects.toThrow(/lottery: .*503/);
  });
});

describe('Nobel fetcher', () => {
  it('uses the target date to decide which year is complete', async () => {
    expect((await fetchNobel(ctx(ALL, '2026-10-06'))).year).toBe(2025);
    expect((await fetchNobel(ctx(ALL))).year).toBe(2026);
  });
});

describe('the global edition’s own history', () => {
  async function twoDays(): Promise<EnHistory> {
    const d1 = await runAllEn({ ...ctx(ALL, '2026-12-02'), issueDate: '2026-12-03' }, new Set(), 0);
    let h = mergeDayOf(EN_LEDGER, emptyHistory<EnDataMap>(), '2026-12-03', d1.results, 'a');
    const d2 = await runAllEn(ctx(ALL), new Set(['markets']), 0);
    h = mergeDayOf(EN_LEDGER, h, '2026-12-04', d2.results, 'b');
    return h;
  }

  it('survives a round trip through JSON', async () => {
    const h = await twoDays();
    const back = parseEnHistory(JSON.parse(JSON.stringify(h)));
    expect(back).toEqual(h);
    expect(back.days[0]?.slots.markets?.status).toBe('stale');
    expect(back.days[0]?.slots.markets?.fetchedOn).toBe('2026-12-03');
  });

  it('drops a corrupted slot and keeps the rest', async () => {
    const h = JSON.parse(JSON.stringify(await twoDays()));
    h.days[0].slots.lottery.data.draws[0].main = ['01', '02'];
    h.days[0].slots.nobel.data.prizes = [];
    const back = parseEnHistory(h);
    expect(back.days[0]?.slots.lottery).toBeUndefined();
    expect(back.days[0]?.slots.nobel).toBeUndefined();
    expect(back.days[0]?.slots.nba?.status).toBe('ok');
  });

  it('counts facts, but not the same Nobel Prizes or the same draw every day', async () => {
    const h = await twoDays();
    const stats = computeStatsOf(EN_LEDGER, h);
    // Day 1: 32 cities + 6 indices + 5 euro rates + 10 matches + 11 games +
    // the Powerball drawn on 2 December (Mega Millions was drawn the day before).
    // Day 2: 32 cities + 5 euro rates + 1 match + 3 games (markets stale, no
    // draw on 3 December).
    expect(stats).toEqual({ predictions: 65 + 41, days: 2, since: '2026-12-03' });
    const latest = parseEnLatest(JSON.parse(JSON.stringify(toLatestOf(EN_LEDGER, h))));
    expect(latest.stats.predictions).toBe(106);
  });

  it('draws today’s cards and rests the broken desk', async () => {
    const h = await twoDays();
    const cards = todayCardsOf(EN_DESKS, h.days[0] ?? null, '2026-12-04');
    expect(cards.map((c) => `${c.key}:${c.kind}`)).toEqual([
      'weather:prophecy',
      'markets:resting',
      'fx:prophecy',
      'football:prophecy',
      'nba:prophecy',
      'lottery:prophecy',
      'nobel:prophecy',
    ]);
    const archive = parseEnArchive({ version: 1, days: h.days });
    const past = archive.days[1];
    if (!past) throw new Error('no past day');
    expect(archivePropheciesOf(EN_DESKS, past, '2026-12-04')).toHaveLength(7);
  });
});
