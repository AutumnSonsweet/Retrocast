import { describe, expect, it } from 'vitest';
import {
  csindexPerfUrl,
  type IndexQuote,
  marketTrend,
  parseCsindexPerf,
  parseEastmoneyKline,
  pickSession,
  renderMarket,
} from '../../src/domains/market.ts';
import {
  leaderText,
  parseZtPool,
  rankLimitUps,
  renderStocks,
  sealTime,
} from '../../src/domains/stocks.ts';
import { ParseError } from '../../src/lib/validate.ts';
import { fixture, fixtureRecord } from './fixture.ts';

describe('Eastmoney kline', () => {
  const bars = parseEastmoneyKline(fixture('eastmoney/kline-000001.json'));
  it('parses closes and changes', () => {
    expect(bars.find((b) => b.date === '2026-12-03')).toEqual({
      date: '2026-12-03',
      close: 3664.02,
      change: -3.74,
      changePct: -0.1,
    });
  });
  it('ignores today’s live bar when predicting yesterday', () => {
    expect(bars.at(-1)?.date).toBe('2026-12-04');
    expect(pickSession(bars, '2026-12-03')?.date).toBe('2026-12-03');
  });
  it('falls back to Friday when the target is a weekend', () => {
    expect(pickSession(bars, '2026-11-29')?.date).toBe('2026-11-27');
    expect(pickSession(bars, '2026-11-28')?.date).toBe('2026-11-27');
  });
  it('returns null when nothing is old enough', () => {
    expect(pickSession(bars, '2026-11-01')).toBeNull();
  });
  it('throws on the invalid-secid response (data: null)', () => {
    expect(() => parseEastmoneyKline(fixture('eastmoney/kline-invalid.json'))).toThrow(/no data/);
  });
  it('throws on empty klines and skips malformed lines', () => {
    const raw = fixtureRecord('eastmoney/kline-000300.json');
    const data = raw.data as Record<string, unknown>;
    data.klines = [];
    expect(() => parseEastmoneyKline(raw)).toThrow(ParseError);
    data.klines = ['garbage', '2026-12-03,1,2,3,4,5,6,7,-0.40,-16.16,0.4', 42];
    expect(parseEastmoneyKline(raw)).toEqual([
      { date: '2026-12-03', close: 2, change: -16.16, changePct: -0.4 },
    ]);
  });
});

describe('CSIndex backup', () => {
  it('parses 沪深300 and 上证指数', () => {
    const hs = parseCsindexPerf(fixture('csindex/perf-000300.json'));
    expect(pickSession(hs, '2026-12-03')).toEqual({
      date: '2026-12-03',
      close: 4059.93,
      change: -16.16,
      changePct: -0.4,
    });
    const sh = parseCsindexPerf(fixture('csindex/perf-000001.json'));
    expect(pickSession(sh, '2026-12-03')?.close).toBe(3664.02);
  });
  it('agrees with Eastmoney on the same session', () => {
    const em = pickSession(
      parseEastmoneyKline(fixture('eastmoney/kline-000300.json')),
      '2026-12-03',
    );
    const csi = pickSession(parseCsindexPerf(fixture('csindex/perf-000300.json')), '2026-12-03');
    expect(csi?.close).toBe(em?.close);
  });
  it('rejects error codes and empty data', () => {
    expect(() => parseCsindexPerf({ code: '500', msg: 'error', data: null })).toThrow(ParseError);
    expect(() => parseCsindexPerf({ code: '200', data: [] })).toThrow(ParseError);
  });
  it('builds compact dates', () => {
    const url = new URL(csindexPerfUrl('000300', '2026-11-18', '2026-12-03'));
    expect(url.searchParams.get('startDate')).toBe('20261118');
    expect(url.searchParams.get('endDate')).toBe('20261203');
  });
});

const quote = (code: string, name: string, changePct: number, date = '2026-12-03'): IndexQuote => ({
  code,
  name,
  date,
  close: 3664.02,
  change: changePct * 36,
  changePct,
  source: 'eastmoney',
});

describe('market card', () => {
  it('reads a normal trading day', () => {
    const p = renderMarket(
      {
        targetDate: '2026-12-03',
        tradeDate: '2026-12-03',
        indices: [quote('000001', '上证指数', -0.1), quote('000300', '沪深300', -0.4)],
      },
      '2026-12-04',
    );
    expect(p?.body).toContain('上证指数收于 3664.02 点，下跌 0.10%');
    expect(p?.body).toContain('沪深 300');
    expect(p?.body).not.toContain('休市');
    expect(p?.eventTime).toBe('15:00 收盘时');
    expect(p?.disclaimer).toBe('以上为已发生事实的复述，不构成任何投资或购彩建议。');
    expect(p).toMatchSnapshot();
  });
  it('says the market was closed yesterday on a Monday', () => {
    const p = renderMarket(
      {
        targetDate: '2026-11-29',
        tradeDate: '2026-11-27',
        indices: [quote('000001', '上证指数', 3.73, '2026-11-27')],
      },
      '2026-11-30',
    );
    expect(p?.body.startsWith('昨天休市。本台预测的是上一个交易日，同样准确。')).toBe(true);
    expect(p?.body).toContain('11 月 27 日');
    expect(p?.eventDate).toBe('2026-11-27');
    expect(p).toMatchSnapshot();
  });
  it('names the closed day when read later', () => {
    const p = renderMarket(
      {
        targetDate: '2026-11-29',
        tradeDate: '2026-11-27',
        indices: [quote('000001', '上证指数', 1)],
      },
      '2026-12-03',
    );
    expect(p?.body.startsWith('11 月 29 日休市。')).toBe(true);
  });
  it('renders nothing without indices', () => {
    expect(
      renderMarket(
        { targetDate: '2026-12-03', tradeDate: '2026-12-03', indices: [] },
        '2026-12-04',
      ),
    ).toBeNull();
  });
  it('describes the overall trend', () => {
    expect(marketTrend([quote('a', 'a', 1), quote('b', 'b', 2)])).toBe('普涨');
    expect(marketTrend([quote('a', 'a', -1), quote('b', 'b', -2)])).toBe('齐跌');
    expect(marketTrend([quote('a', 'a', 1), quote('b', 'b', -2)])).toBe('涨跌互现');
    expect(marketTrend([quote('a', 'a', 0), quote('b', 'b', 0.001)])).toBe('走平');
  });
});

describe('limit-up pool', () => {
  it('parses a trading day', () => {
    const pool = parseZtPool(fixture('eastmoney/ztpool-20261203.json'));
    expect(pool.total).toBe(88);
    expect(pool.stocks).toHaveLength(88);
    const top = rankLimitUps(pool.stocks);
    expect(top[0]).toMatchObject({ name: '常山北明', boards: 6, firstSeal: '09:25' });
    expect(top).toHaveLength(8);
    expect(top.map((s) => s.boards)).toEqual([...top.map((s) => s.boards)].sort((a, b) => b - a));
  });
  it('parses a weekend as an empty pool', () => {
    expect(parseZtPool(fixture('eastmoney/ztpool-20261128.json'))).toEqual({
      total: 0,
      stocks: [],
    });
  });
  it('treats data: null as empty and rejects junk', () => {
    expect(parseZtPool({ rc: 102, data: null })).toEqual({ total: 0, stocks: [] });
    expect(() => parseZtPool({ data: 'x' })).toThrow(ParseError);
    expect(() => parseZtPool([])).toThrow(ParseError);
  });
  it('skips rows missing a code or name', () => {
    const raw = fixtureRecord('eastmoney/ztpool-20261203.json');
    const data = raw.data as { pool: Record<string, unknown>[] };
    data.pool = [
      { n: '无代码' },
      { c: '000001' },
      { c: '600000', n: '浦发 银行', lbc: 'x', fbt: null },
    ];
    const pool = parseZtPool(raw);
    expect(pool.stocks).toEqual([
      { code: '600000', name: '浦发银行', boards: 1, pct: 0, firstSeal: null },
    ]);
  });
  it('formats seal times', () => {
    expect(sealTime(92500)).toBe('09:25');
    expect(sealTime(145659)).toBe('14:56');
    expect(sealTime(256000)).toBeNull();
    expect(sealTime('x')).toBeNull();
  });
  it('words the leader', () => {
    const s = (name: string, boards: number) => ({
      code: name,
      name,
      boards,
      pct: 10,
      firstSeal: '09:30',
    });
    expect(leaderText([s('甲', 1)])).toBe('当天涨停的全部是首板');
    expect(leaderText([s('甲', 3), s('乙', 2)])).toBe('连板最高的是甲，3 连板');
    expect(leaderText([s('甲', 2), s('乙', 2)])).toBe('连板最高的是甲、乙，均为 2 连板');
    expect(leaderText([s('甲', 2), s('乙', 2), s('丙', 2), s('丁', 2)])).toBe(
      '连板最高的是甲、乙、丙等 4 只，均为 2 连板',
    );
  });
  it('renders the card with a disclaimer', () => {
    const pool = parseZtPool(fixture('eastmoney/ztpool-20261203.json'));
    const p = renderStocks({
      targetDate: '2026-12-03',
      tradeDate: '2026-12-03',
      total: pool.total,
      top: rankLimitUps(pool.stocks),
    });
    expect(p?.body).toContain('88');
    expect(p?.disclaimer).toContain('不构成任何投资或购彩建议');
    expect(p).toMatchSnapshot();
  });
  it('renders nothing for an empty board', () => {
    expect(
      renderStocks({ targetDate: '2026-11-28', tradeDate: '2026-11-28', total: 0, top: [] }),
    ).toBeNull();
  });
});
