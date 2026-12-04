/**
 * The daily job's time budget, against a fake network where one source hangs.
 */
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  type Edition,
  OutOfTime,
  runEdition,
  SourceDown,
  sharedGet,
  startBudget,
} from '../../scripts/daily.ts';
import { runAll, runDesks } from '../../scripts/fetchers.ts';
import { runAllEn } from '../../scripts/fetchers-en.ts';
import { FIXTURE_ROUTES, readFixture } from '../../scripts/fixture-routes.ts';
import { emptyHistory, parseHistory } from '../../src/data/guards.ts';
import { mergeDay, ZH_LEDGER } from '../../src/data/history.ts';
import type { DomainDataMap, History } from '../../src/data/schema.ts';
import { CITIES } from '../../src/domains/cities.ts';
import { parseNational } from '../../src/domains/weather.ts';
import { TimeoutError } from '../../src/lib/http.ts';

const noSleep = async () => {};

/**
 * Serves the saved responses by URL. `extra` answers first; requests to hosts
 * matching `slow` never answer until they are aborted.
 */
function fakeNetwork(slow: RegExp | null, extra: Record<string, unknown> = {}) {
  const calls: string[] = [];
  const impl = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = String(input);
    calls.push(url);
    if (url in extra) return new Response(JSON.stringify(extra[url]));
    if (slow?.test(new URL(url).host)) {
      return new Promise<Response>((_, reject) => {
        init?.signal?.addEventListener('abort', () =>
          reject(new DOMException('aborted', 'AbortError')),
        );
      });
    }
    for (const [pattern, target] of FIXTURE_ROUTES) {
      if (pattern.test(url)) {
        const body = typeof target === 'string' ? readFixture(target) : target();
        return new Response(JSON.stringify(body));
      }
    }
    return new Response('not here', { status: 404 });
  };
  return { fetchImpl: impl as typeof fetch, calls };
}

const fast = { timeoutMs: 30, retries: 3, backoffMs: 1, sleep: noSleep };

describe('the get both editions share in one run', () => {
  it('asks a host that timed out once (and one retry), then never again that run', async () => {
    const net = fakeNetwork(/slow\.test/);
    const shared = sharedGet({ ...fast, fetchImpl: net.fetchImpl });
    const zh = shared();
    await expect(zh('https://slow.test/a')).rejects.toBeInstanceOf(TimeoutError);
    await expect(zh('https://slow.test/b')).rejects.toBeInstanceOf(SourceDown);
    const en = shared();
    await expect(en('https://slow.test/a')).rejects.toBeInstanceOf(TimeoutError);
    await expect(en('https://slow.test/c')).rejects.toBeInstanceOf(SourceDown);
    expect(net.calls).toEqual(['https://slow.test/a', 'https://slow.test/a']);
  });

  it('still serves what a host answered before it went down', async () => {
    const net = fakeNetwork(/slow\.test/, { 'https://slow.test/ok': { v: 1 } });
    const shared = sharedGet({ ...fast, fetchImpl: net.fetchImpl });
    const zh = shared();
    await expect(zh('https://slow.test/ok')).resolves.toEqual({ v: 1 });
    await expect(zh('https://slow.test/a')).rejects.toBeInstanceOf(TimeoutError);
    const en = shared();
    await expect(en('https://slow.test/ok')).resolves.toEqual({ v: 1 });
    await expect(en('https://slow.test/b')).rejects.toBeInstanceOf(SourceDown);
    expect(net.calls).toHaveLength(3);
  });

  it('remembers every answer per URL, failures included', async () => {
    const net = fakeNetwork(null, { 'https://ok.test/x': { a: 1 } });
    const shared = sharedGet({ ...fast, fetchImpl: net.fetchImpl });
    const zh = shared();
    const en = shared();
    await expect(zh('https://ok.test/x')).resolves.toEqual({ a: 1 });
    await expect(zh('https://ok.test/missing')).rejects.toMatchObject({ status: 404 });
    await expect(en('https://ok.test/x')).resolves.toEqual({ a: 1 });
    await expect(en('https://ok.test/missing')).rejects.toMatchObject({ status: 404 });
    // A 404 is about one URL, not the host: other URLs are still asked.
    await expect(en('https://ok.test/other')).rejects.toMatchObject({ status: 404 });
    expect(net.calls).toEqual([
      'https://ok.test/x',
      'https://ok.test/missing',
      'https://ok.test/other',
    ]);
  });

  it('lets the next edition ask again for what the last one ran out of time on', async () => {
    const net = fakeNetwork(/slow\.test/);
    const shared = sharedGet({ fetchImpl: net.fetchImpl, timeoutMs: 5_000, retries: 0 });
    const budget = startBudget(20, 'zh');
    await expect(shared(budget.signal)('https://slow.test/a')).rejects.toBeInstanceOf(OutOfTime);
    budget.end();
    const next = startBudget(20, 'en');
    await expect(shared(next.signal)('https://slow.test/a')).rejects.toBeInstanceOf(OutOfTime);
    next.end();
    expect(net.calls).toHaveLength(2);
  });

  it('does not repeat a hanging source in the second edition', async () => {
    // TheSportsDB hangs; both editions ask it for every league.
    const net = fakeNetwork(/thesportsdb/);
    const shared = sharedGet({ ...fast, fetchImpl: net.fetchImpl });
    const base = { issueDate: '2026-12-04', targetDate: '2026-12-03', sleep: noSleep };
    const zh = await runAll({ ...base, get: shared() });
    const en = await runAllEn({ ...base, get: shared() }, new Set(), 0);
    expect(zh.outcomes.football.ok).toBe(false);
    expect(en.outcomes.football.ok).toBe(false);
    expect(zh.results.weather?.cities).toHaveLength(32);
    expect(en.results.nba).toBeDefined();
    expect(net.calls.filter((u) => u.includes('thesportsdb'))).toHaveLength(2);
  });
});

describe('the time budget of an edition', () => {
  it('records the desks it had no time for as failed and returns on time', async () => {
    const budget = startBudget(50, 'zh');
    const started = Date.now();
    const report = await runDesks<{ a: number; b: number; c: number }>(
      ['a', 'b', 'c'],
      {
        a: async () => 1,
        // A fake slow source that ignores every signal.
        b: () => new Promise<number>(() => {}),
        c: async () => 3,
      },
      new Set(),
      budget.signal,
    );
    budget.end();
    expect(Date.now() - started).toBeLessThan(1_000);
    expect(report.results).toEqual({ a: 1 });
    expect(report.outcomes.b).toMatchObject({ ok: false, detail: expect.stringMatching(/time/) });
    expect(report.outcomes.c).toMatchObject({ ok: false, detail: expect.stringMatching(/time/) });
  });
});

describe('running one edition', () => {
  let dir = '';
  afterEach(async () => {
    if (dir) await rm(dir, { recursive: true, force: true });
    dir = '';
  });

  const weather = parseNational(
    readFixture('open-meteo/forecast-cities.json'),
    CITIES,
    '2026-12-03',
  );
  const deployed: History = mergeDay(
    emptyHistory(),
    '2026-12-03',
    { weather },
    '2026-12-02T23:00:00Z',
  );
  const REMOTE = 'https://site.test/data/history.json';

  async function edition(run: Edition<DomainDataMap>['run']): Promise<Edition<DomainDataMap>> {
    dir = await mkdtemp(join(tmpdir(), 'retrocast-'));
    return {
      name: 'zh',
      issueDate: () => '2026-12-04',
      clock: 'Beijing time',
      outDir: join(dir, 'data'),
      cacheFile: join(dir, 'cache', 'history.json'),
      remoteHistory: REMOTE,
      parse: parseHistory,
      ledger: ZH_LEDGER,
      run,
    };
  }
  const read = async (file: string) => JSON.parse(await readFile(join(dir, 'data', file), 'utf8'));

  it('stops a hanging source at the budget and still publishes the rest', async () => {
    const net = fakeNetwork(/thesportsdb/, { [REMOTE]: deployed });
    const ed = await edition(runAll);
    const started = Date.now();
    const summary = await runEdition(ed, {
      get: sharedGet({ fetchImpl: net.fetchImpl, timeoutMs: 10_000, retries: 3 }),
      fetchImpl: net.fetchImpl,
      now: new Date('2026-12-03T22:17:00Z'),
      broken: new Set(),
      remote: true,
      budgetMs: 300,
      log: () => {},
    });
    expect(Date.now() - started).toBeLessThan(3_000);
    expect(summary.kept).toBe(false);
    const status = await read('status.json');
    expect(status.outcomes.football).toMatchObject({ ok: false });
    expect(status.outcomes.weather).toMatchObject({ ok: true });
    const latest = await read('latest.json');
    expect(latest.day.date).toBe('2026-12-04');
  });

  it('keeps the deployed issue when nothing fresh came in', async () => {
    const net = fakeNetwork(null, { [REMOTE]: deployed });
    const ed = await edition(async () => ({
      results: {},
      outcomes: {
        weather: { ok: false, detail: 'down' },
        market: { ok: false, detail: 'down' },
        stocks: { ok: false, detail: 'down' },
        fx: { ok: false, detail: 'down' },
        lottery: { ok: false, detail: 'down' },
        football: { ok: false, detail: 'down' },
      },
    }));
    const summary = await runEdition(ed, {
      get: () => async () => {
        throw new Error('offline');
      },
      fetchImpl: net.fetchImpl,
      now: new Date('2026-12-03T22:17:00Z'),
      broken: new Set(),
      remote: true,
      budgetMs: 5_000,
      log: () => {},
    });
    expect(summary.kept).toBe(true);
    expect(parseHistory(await read('history.json'))).toEqual(deployed);
    const latest = await read('latest.json');
    expect(latest.day.date).toBe('2026-12-03');
    expect(latest.day.slots.weather.status).toBe('ok');
    expect((await read('archive.json')).days).toHaveLength(1);
  });

  it('writes nothing at all when there is neither fresh data nor an earlier issue', async () => {
    const net = fakeNetwork(null);
    const ed = await edition(async () => ({
      results: {},
      outcomes: {} as Record<keyof DomainDataMap, { ok: boolean; detail: string }>,
    }));
    const summary = await runEdition(ed, {
      get: () => async () => {
        throw new Error('offline');
      },
      fetchImpl: net.fetchImpl,
      now: new Date('2026-12-03T22:17:00Z'),
      broken: new Set(),
      remote: true,
      budgetMs: 5_000,
      log: () => {},
    });
    expect(summary.kept).toBe(true);
    await expect(read('latest.json')).rejects.toThrow();
  });
});
