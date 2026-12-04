import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  formatCount,
  formatMm,
  formatMove,
  formatPoints,
  formatTemp,
  pad2,
} from '../../src/lib/format.ts';
import { hashString, mulberry32, pick, seededIndex } from '../../src/lib/seed.ts';
import { spaceCjk } from '../../src/lib/text.ts';

describe('seeded choice', () => {
  it('is deterministic', () => {
    expect(seededIndex('2026-12-03:market', 10)).toBe(seededIndex('2026-12-03:market', 10));
    expect(pick(['a', 'b', 'c'], 'x')).toBe(pick(['a', 'b', 'c'], 'x'));
  });
  it('always lands inside the list', () => {
    fc.assert(
      fc.property(fc.string(), fc.integer({ min: 1, max: 50 }), (seed, n) => {
        const i = seededIndex(seed, n);
        expect(i).toBeGreaterThanOrEqual(0);
        expect(i).toBeLessThan(n);
      }),
    );
  });
  it('uses every one of ten templates over a year of dates', () => {
    const seen = new Set<number>();
    for (let d = 0; d < 365; d++) {
      const date = new Date(Date.UTC(2026, 0, 1 + d)).toISOString().slice(0, 10);
      seen.add(seededIndex(`${date}:market`, 10));
    }
    expect(seen.size).toBe(10);
  });
  it('refuses an empty list', () => {
    expect(() => pick([], 'x')).toThrow(RangeError);
  });
  it('hash and prng are stable across runs', () => {
    expect(hashString('马后炮')).toBe(hashString('马后炮'));
    const a = mulberry32(42);
    const b = mulberry32(42);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
});

describe('number formatting', () => {
  it('uses the real minus sign for temperatures', () => {
    expect(formatTemp(-4.12)).toBe('−4.1℃');
    expect(formatTemp(6.25)).toBe('6.3℃');
    expect(formatTemp(-0.04)).toBe('0.0℃');
    expect(formatTemp(0)).toBe('0.0℃');
  });
  it('never prints NaN', () => {
    fc.assert(
      fc.property(fc.double({ min: -80, max: 60, noNaN: true }), (t) => {
        expect(formatTemp(t)).not.toMatch(/NaN|undefined/);
      }),
    );
    expect(formatCount(Number.NaN)).toBe('0');
  });
  it('groups thousands', () => {
    expect(formatCount(1042)).toBe('1,042');
    expect(formatCount(1234567)).toBe('1,234,567');
    expect(formatCount(7)).toBe('7');
  });
  it('words index moves', () => {
    expect(formatMove(1.886)).toBe('上涨 1.89%');
    expect(formatMove(-0.1)).toBe('下跌 0.10%');
    expect(formatMove(0.001)).toBe('平收');
    expect(formatPoints(3664.02)).toBe('3664.02 点');
  });
  it('trims millimetres', () => {
    expect(formatMm(2)).toBe('2');
    expect(formatMm(2.44)).toBe('2.4');
    expect(pad2(3)).toBe('03');
  });
});

describe('CJK spacing', () => {
  it('spaces numbers from Chinese characters', () => {
    expect(spaceCjk('北京时间12 月 3 日')).toBe('北京时间 12 月 3 日');
    expect(spaceCjk('最低−4.1℃至6.2℃')).toBe('最低 −4.1℃ 至 6.2℃');
    expect(spaceCjk('以100%的置信度')).toBe('以 100% 的置信度');
  });
  it('leaves letters and punctuation alone', () => {
    expect(spaceCjk('新课标I卷')).toBe('新课标I卷');
    expect(spaceCjk('ST华微，100%。')).toBe('ST华微，100%。');
  });
  it('never touches quoted text', () => {
    expect(spaceCjk('原题：“2035年的你”，共3道')).toBe('原题：“2035年的你”，共 3 道');
  });
  it('is idempotent', () => {
    fc.assert(
      fc.property(fc.string(), (s) => {
        expect(spaceCjk(spaceCjk(s))).toBe(spaceCjk(s));
      }),
    );
  });
});
