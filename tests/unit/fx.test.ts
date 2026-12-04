import { describe, expect, it } from 'vitest';
import { type FetchContext, fetchFx } from '../../scripts/fetchers.ts';
import { fetchEuroRates } from '../../scripts/fetchers-en.ts';
import { FIXTURE_ROUTES, fixtureGet, type Route } from '../../scripts/fixture-routes.ts';
import { isFxData } from '../../src/data/guards.ts';
import { ZH_LEDGER } from '../../src/data/history.ts';
import { type FxData, fixingOn, parityMove, parseRates, renderFx } from '../../src/domains/fx.ts';
import { EURO_RATES, ecbUrl, euroFacts, renderFxEn } from '../../src/en/domains/fx.ts';
import { EN_LEDGER } from '../../src/en/edition.ts';

const ALL: Route[] = [...FIXTURE_ROUTES];

const ctx = (target: string, routes: readonly Route[] = ALL): FetchContext => ({
  get: fixtureGet(routes),
  issueDate: target,
  targetDate: target,
  sleep: async () => {},
});

const row = (date: string, rate: unknown, base = 'USD', quote = 'CNY') => ({
  date,
  base,
  quote,
  rate,
});

describe('reading Frankfurter rates', () => {
  it('keeps usable rows, oldest first', () => {
    const rows = parseRates([
      row('2026-12-03', 6.7052),
      row('2026-12-02', 6.7079),
      row('2026-12-04', 'n/a'),
      row('2026-12-04', -1),
      row('not a date', 6.7),
      null,
    ]);
    expect(rows.map((r) => r.date)).toEqual(['2026-12-02', '2026-12-03']);
  });

  it('refuses a response with nothing usable in it', () => {
    expect(() => parseRates([])).toThrow();
    expect(() => parseRates({ message: 'not found' })).toThrow();
  });

  it('takes the newest rate on or before the day, and the one before it', () => {
    const rows = parseRates([
      row('2026-12-02', 6.7079),
      row('2026-12-03', 6.7052),
      row('2026-12-04', 6.705),
      row('2026-12-03', 7.2, 'EUR'),
    ]);
    expect(fixingOn(rows, 'USD', 'CNY', '2026-12-03')).toEqual({
      date: '2026-12-03',
      rate: 6.7052,
      prev: 6.7079,
    });
    // A Saturday: Friday's rate, compared with Thursday's.
    expect(fixingOn(rows, 'USD', 'CNY', '2026-12-05')).toMatchObject({ date: '2026-12-04' });
    expect(fixingOn(rows, 'EUR', 'CNY', '2026-12-05')).toEqual({
      date: '2026-12-03',
      rate: 7.2,
      prev: null,
    });
    expect(fixingOn(rows, 'USD', 'CNY', '2026-12-01')).toBeNull();
  });
});

describe('the RMB central parity desk', () => {
  it('words the dollar move the way the announcement does', () => {
    expect(parityMove(6.7052, 6.7079)).toBe('较上一交易日调升 27 个基点');
    expect(parityMove(6.7079, 6.7069)).toBe('较上一交易日调贬 10 个基点');
    expect(parityMove(6.705, 6.705)).toBe('与上一交易日持平');
    expect(parityMove(6.705, null)).toBe('');
  });

  it('fetches five parities for a weekday', async () => {
    const fx = await fetchFx(ctx('2026-12-03'));
    expect(fx.fixDate).toBe('2026-12-03');
    expect(fx.rates.map((r) => r.code)).toEqual(['USD', 'EUR', 'JPY', 'HKD', 'GBP']);
    expect(fx.rates[0]).toEqual({ code: 'USD', rate: 6.7052, prev: 6.7079 });
    expect(isFxData(JSON.parse(JSON.stringify(fx)))).toBe(true);
  });

  it('reports Friday on a Saturday, and does not count it twice', async () => {
    const fx = await fetchFx(ctx('2026-12-05'));
    expect(fx).toMatchObject({ targetDate: '2026-12-05', fixDate: '2026-12-04' });
    expect(ZH_LEDGER.count.fx(fx, '2026-12-05')).toBe(0);
    const weekday = await fetchFx(ctx('2026-12-04'));
    expect(ZH_LEDGER.count.fx(weekday, '2026-12-04')).toBe(5);
  });

  it('gets by without some currencies, but not without the dollar', async () => {
    const noYen = ALL.filter(
      ([re]) =>
        !re.test('https://api.frankfurter.dev/v2/rates?base=JPY&quotes=CNY&from=x&providers=CFETS'),
    );
    const logs: string[] = [];
    const fx = await fetchFx({ ...ctx('2026-12-03', noYen), log: (m) => logs.push(m) });
    expect(fx.rates.map((r) => r.code)).toEqual(['USD', 'EUR', 'HKD', 'GBP']);
    expect(logs.join()).toMatch(/JPY/);
    const noDollar = ALL.filter(
      ([re]) =>
        !re.test('https://api.frankfurter.dev/v2/rates?base=USD&quotes=CNY&from=x&providers=CFETS'),
    );
    await expect(fetchFx(ctx('2026-12-03', noDollar))).rejects.toThrow(/dollar/);
  });

  it('refuses a feed that stopped weeks ago', async () => {
    await expect(fetchFx(ctx('2027-01-20'))).rejects.toThrow(/too old/);
    await expect(fetchEuroRates(ctx('2027-01-20'))).rejects.toThrow(/too old/);
  });

  it('renders the announcement’s figures, per 100 yen and to five places for the HK dollar', async () => {
    const fx = await fetchFx(ctx('2026-12-03'));
    const p = renderFx(fx, '2026-12-04');
    expect(p?.eventDate).toBe('2026-12-03');
    expect(p?.body).toContain('人民币对美元中间价报 6.7052，较上一交易日调升 27 个基点');
    expect(p?.body).not.toContain('休市');
    expect(p?.exhibit).toEqual({
      kind: 'pairs',
      items: [
        { label: '1 美元', value: '6.7052 元' },
        { label: '1 欧元', value: '7.2447 元' },
        { label: '100 日元', value: '4.1668 元' },
        { label: '1 港元', value: '0.85583 元' },
        { label: '1 英镑', value: '8.6993 元' },
      ],
    });
  });

  it('says the market was closed when it reports an earlier day', async () => {
    const fx = await fetchFx(ctx('2026-12-05'));
    const p = renderFx(fx, '2026-12-06');
    expect(p?.body).toMatch(/^昨天外汇市场休市，没有中间价。本台预测的是上一个交易日，同样准确。/);
    expect(p?.eventDate).toBe('2026-12-04');
  });

  it('draws nothing without the dollar', () => {
    const d: FxData = {
      targetDate: '2026-12-03',
      fixDate: '2026-12-03',
      rates: [{ code: 'EUR', rate: 7.2447, prev: null }],
    };
    expect(renderFx(d, '2026-12-04')).toBeNull();
  });

  it('rejects stored data that cannot be right', () => {
    const good: FxData = {
      targetDate: '2026-12-03',
      fixDate: '2026-12-03',
      rates: [{ code: 'USD', rate: 6.7052, prev: null }],
    };
    expect(isFxData(good)).toBe(true);
    expect(isFxData({ ...good, fixDate: '2026-12-04' })).toBe(false);
    expect(isFxData({ ...good, rates: [] })).toBe(false);
    expect(isFxData({ ...good, rates: [{ code: 'USD', rate: 0, prev: null }] })).toBe(false);
    expect(isFxData({ ...good, rates: [{ code: 'USD', rate: 6.7, prev: 'x' }] })).toBe(false);
  });
});

describe('the euro reference rates desk', () => {
  it('asks for all five currencies in one request', () => {
    const url = new URL(ecbUrl('2026-11-18', '2026-12-03'));
    expect(url.searchParams.get('base')).toBe('EUR');
    expect(url.searchParams.get('quotes')).toBe(EURO_RATES.map((r) => r.code).join(','));
    expect(url.searchParams.get('providers')).toBe('ECB');
    expect(url.searchParams.get('to')).toBe('2026-12-03');
  });

  it('fetches the rates of the day', async () => {
    const fx = await fetchEuroRates(ctx('2026-12-03'));
    expect(fx.fixDate).toBe('2026-12-03');
    expect(fx.rates.map((r) => r.code)).toEqual(['USD', 'GBP', 'JPY', 'CHF', 'CNY']);
    expect(fx.rates[0]).toEqual({ code: 'USD', rate: 1.0827, prev: 1.0856 });
    expect(EN_LEDGER.count.fx(fx, '2026-12-03')).toBe(5);
  });

  it('words the move plainly', () => {
    const usd = EURO_RATES[0];
    if (!usd) throw new Error('no dollar');
    expect(euroFacts(usd, 1.0827, 1.0856)).toBe(
      'the euro was set at 1.0827 US dollars, down 0.27% from the day before',
    );
    expect(euroFacts(usd, 1.0856, 1.0827)).toBe(
      'the euro was set at 1.0856 US dollars, up 0.27% from the day before',
    );
    expect(euroFacts(usd, 1.08, 1.08)).toBe(
      'the euro was set at 1.0800 US dollars, unchanged from the day before',
    );
    expect(euroFacts(usd, 1.08, null)).toBe('the euro was set at 1.0800 US dollars');
  });

  it('renders a table with its own column heads', async () => {
    const p = renderFxEn(await fetchEuroRates(ctx('2026-12-03')), '2026-12-04');
    expect(p?.eventDate).toBe('2026-12-03');
    expect(p?.exhibit).toMatchObject({
      kind: 'quotes',
      heads: ['Currency', 'Per euro', 'Change'],
      rows: [
        { name: 'US dollar', close: '1.0827', move: '−0.27%', dir: 'down' },
        { name: 'Pound sterling', close: '0.83400' },
        { name: 'Japanese yen', close: '173.61' },
        { name: 'Swiss franc', close: '0.9187' },
        { name: 'Chinese yuan', close: '7.2094' },
      ],
    });
  });

  it('says when there were no rates, and does not count the repeat', async () => {
    const fx = await fetchEuroRates(ctx('2026-12-06'));
    expect(fx.fixDate).toBe('2026-12-04');
    expect(EN_LEDGER.count.fx(fx, '2026-12-06')).toBe(0);
    const p = renderFxEn(fx, '2026-12-07');
    expect(p?.body).toMatch(
      /^The ECB published no reference rates yesterday, so we forecast the previous ones instead\. They are just as accurate\. /,
    );
  });
});
