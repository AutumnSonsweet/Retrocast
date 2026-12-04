import { describe, expect, it } from 'vitest';
import {
  type FetchContext,
  fetchFootball,
  fetchLottery,
  fetchMarket,
  fetchStocks,
  heldDraw,
  lotteryOf,
  runAll,
} from '../../scripts/fetchers.ts';
import { FIXTURE_ROUTES, fixtureGet, type Route } from '../../scripts/fixture-routes.ts';
import { HttpError } from '../../src/lib/http.ts';

const ALL: Route[] = [...FIXTURE_ROUTES];
const router = (routes: readonly Route[]) => fixtureGet(routes);

const ctx = (routes: Route[], target = '2026-12-03'): FetchContext => ({
  get: router(routes),
  issueDate: '2026-12-04',
  targetDate: target,
  sleep: async () => {},
});

describe('runAll on saved responses', () => {
  it('fills every desk', async () => {
    const { results, outcomes } = await runAll(ctx(ALL));
    expect(Object.values(outcomes).every((o) => o.ok)).toBe(true);
    expect(results.weather?.cities).toHaveLength(32);
    expect(results.market?.indices.map((i) => i.source)).toEqual(['eastmoney', 'eastmoney']);
    expect(results.stocks).toMatchObject({ tradeDate: '2026-12-03', total: 88 });
    expect(results.lottery?.issue).toBe('2026139');
    // Matchday 3 December (UTC): only Spurs v Fulham, which ended at 05:55 in Beijing on the 4th.
    expect(results.football?.matches.map((m) => m.home)).toEqual(['Tottenham Hotspur']);
  });
  it('never throws, even when everything is down', async () => {
    const { results, outcomes } = await runAll(ctx([]));
    expect(results).toEqual({});
    expect(Object.values(outcomes).some((o) => o.ok)).toBe(false);
  });
  it('simulates an outage on request', async () => {
    const { results, outcomes } = await runAll(ctx(ALL), new Set(['market']));
    expect(results.market).toBeUndefined();
    expect(outcomes.market.detail).toContain('simulated outage');
    // Stocks no longer knows the session date and walks back on its own.
    expect(results.stocks?.tradeDate).toBe('2026-12-03');
  });
});

describe('market fallbacks', () => {
  it('uses CSIndex when Eastmoney is blocked', async () => {
    const routes = ALL.filter(([p]) => !p.source.includes('kline'));
    const m = await fetchMarket(ctx(routes));
    expect(m.indices.map((i) => `${i.code}:${i.source}:${i.close}`)).toEqual([
      '000001:csindex:3664.02',
      '000300:csindex:4059.93',
    ]);
  });
  it('treats Eastmoney returning an HTML block page like an outage', async () => {
    const routes: Route[] = [
      [
        /kline/,
        () => {
          throw new SyntaxError('Response is not JSON');
        },
      ],
      ...ALL.filter(([p]) => !p.source.includes('kline')),
    ];
    expect((await fetchMarket(ctx(routes))).indices).toHaveLength(2);
  });
  it('reports the previous trading day for a Sunday target', async () => {
    const m = await fetchMarket(ctx(ALL, '2026-11-29'));
    expect(m).toMatchObject({ targetDate: '2026-11-29', tradeDate: '2026-11-27' });
  });
  it('keeps one index when the other has no source at all', async () => {
    const routes = ALL.filter(([p]) => !p.source.includes('000300'));
    const m = await fetchMarket(ctx(routes));
    expect(m.indices.map((i) => i.code)).toEqual(['000001']);
  });
  it('fails when both sources are down', async () => {
    await expect(fetchMarket(ctx([]))).rejects.toThrow(/eastmoney.*csindex/);
  });
});

describe('stocks', () => {
  it('fails rather than invent a board when the pool is empty', async () => {
    await expect(
      fetchStocks(ctx([[/getTopicZTPool/, 'eastmoney/ztpool-20261128.json']]), '2026-11-28'),
    ).rejects.toThrow(/no limit-up pool/);
  });
  it('walks back from a weekend to the last trading day', async () => {
    const routes: Route[] = [
      [/date=20261203/, 'eastmoney/ztpool-20261203.json'],
      [/getTopicZTPool/, 'eastmoney/ztpool-20261128.json'],
    ];
    const s = await fetchStocks(ctx(routes, '2026-12-05'));
    expect(s.tradeDate).toBe('2026-12-03');
  });
});

describe('lottery', () => {
  it('accepts a draw from the target day', async () => {
    expect((await fetchLottery(ctx(ALL))).date).toBe('2026-12-03');
  });
  it('rejects a draw that is too old to be the latest', async () => {
    await expect(fetchLottery(ctx(ALL, '2026-12-20'))).rejects.toThrow(/out of range/);
  });
  it('rejects a draw from the future', async () => {
    await expect(fetchLottery(ctx(ALL, '2026-12-01'))).rejects.toThrow(/out of range/);
  });
});

describe('when the lottery desk asks', () => {
  const counted = (target: string) => {
    const c = ctx(ALL, target);
    const get = c.get;
    let calls = 0;
    c.get = (url) => {
      calls += 1;
      return get(url);
    };
    return { c, calls: () => calls };
  };

  it('asks on the morning after a draw', async () => {
    const { c, calls } = counted('2026-12-03');
    expect((await lotteryOf(c, undefined)).date).toBe('2026-12-03');
    expect(calls()).toBe(1);
  });
  it('shows the draw it holds until the next one is due, without asking', async () => {
    const held = await fetchLottery(ctx(ALL));
    for (const target of ['2026-12-03', '2026-12-04', '2026-12-05']) {
      const { c, calls } = counted(target);
      await expect(lotteryOf(c, held)).resolves.toBe(held);
      expect(calls()).toBe(0);
    }
  });
  it('does not ask between draws for one it missed', async () => {
    const older = { ...(await fetchLottery(ctx(ALL))), date: '2026-11-30' };
    const { c, calls } = counted('2026-12-04');
    await expect(lotteryOf(c, older)).rejects.toThrow(/2026-12-03 never came in/);
    await expect(lotteryOf(c, undefined)).rejects.toThrow(/never came in/);
    expect(calls()).toBe(0);
  });
  it('holds the newest draw that came in fresh, not a stale copy', async () => {
    const draw = await fetchLottery(ctx(ALL));
    const old = { ...draw, date: '2026-12-01' };
    const day = (date: string, status: 'ok' | 'stale', data: typeof draw) => ({
      date,
      generatedAt: `${date}T00:00:00Z`,
      slots: { lottery: { status, data, fetchedOn: date } },
    });
    const history = {
      version: 1 as const,
      updatedAt: '',
      days: [
        day('2026-12-05', 'stale', old),
        day('2026-12-04', 'ok', draw),
        day('2026-12-02', 'ok', old),
      ],
      archived: { days: 0, predictions: 0, since: null },
    };
    expect(heldDraw(history)).toBe(draw);
    expect(heldDraw(undefined)).toBeUndefined();
  });
});

describe('football', () => {
  it('only asks for rounds of leagues that played recently', async () => {
    const asked: string[] = [];
    const get = router(ALL);
    await fetchFootball(
      {
        ...ctx(ALL, '2026-12-02'),
        get: (u) => {
          asked.push(u);
          return get(u);
        },
      },
      0,
    );
    expect(asked.filter((u) => u.includes('eventsround'))).toHaveLength(2);
  });
  it('paces requests to stay under the free rate limit', async () => {
    const waits: number[] = [];
    await fetchFootball(
      {
        ...ctx(ALL),
        sleep: async (ms) => {
          waits.push(ms);
        },
      },
      2500,
    );
    expect(waits.length).toBeGreaterThan(5);
    expect(waits.every((w) => w === 2500)).toBe(true);
  });
  it('reports a quiet day as zero matches when every league answered', async () => {
    const quiet = await fetchFootball(ctx(ALL, '2026-11-10'), 0);
    expect(quiet.matches).toEqual([]);
  });
  it('refuses to call it a quiet day when some leagues failed', async () => {
    const routes = ALL.filter(([p]) => !p.source.includes('4328'));
    await expect(fetchFootball(ctx(routes, '2026-11-10'), 0)).rejects.toThrow(/refusing/);
  });
  it('keeps partial results when one league is rate-limited', async () => {
    const routes: Route[] = [
      [
        /id=4335/,
        () => {
          throw new HttpError(429, 'x');
        },
      ],
      ...ALL,
    ];
    const f = await fetchFootball(ctx(routes, '2026-12-02'), 0);
    expect(f.matches.every((m) => m.leagueId === '4328')).toBe(true);
    expect(f.matches).toHaveLength(8);
  });
  it('fails when every league is down', async () => {
    await expect(fetchFootball(ctx([]), 0)).rejects.toThrow(/every league/);
  });
});
