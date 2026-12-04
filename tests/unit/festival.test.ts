import { describe, expect, it } from 'vitest';
import festivalsJson from '../../data/festivals.json';
import {
  festivalsIn,
  ganzhi,
  lunarDay,
  parseTable,
  type TableDay,
} from '../../scripts/build-festivals.ts';
import { festivalOn, parseFestivals, renderFestival } from '../../src/domains/festival.ts';

const table = parseFestivals(festivalsJson);
const on = (date: string) => festivalOn(table, date)?.name ?? null;

/** Consecutive Gregorian days from `start`, one per lunar entry. */
function days(start: string, lunar: readonly string[]): TableDay[] {
  const t0 = Date.parse(`${start}T00:00:00Z`);
  return lunar.map((l, i) => ({
    date: new Date(t0 + i * 86_400_000).toISOString().slice(0, 10),
    lunar: l,
  }));
}

const month = (name: string, length: number) => [
  name,
  ...Array.from({ length: length - 1 }, (_, i) => lunarDay(i + 2)),
];

describe('reading the observatory’s tables', () => {
  it('writes days and years the way calendars do', () => {
    expect([1, 8, 10, 11, 15, 20, 21, 29, 30].map(lunarDay)).toEqual([
      '初一',
      '初八',
      '初十',
      '十一',
      '十五',
      '二十',
      '廿一',
      '廿九',
      '三十',
    ]);
    expect([2025, 2026, 2027, 2044].map(ganzhi)).toEqual(['乙巳', '丙午', '丁未', '甲子']);
  });

  it('reads a table as the observatory serves it', () => {
    const text =
      '﻿2027(丁未 - 肖羊)年公曆與農曆日期對照表\r\n\r\n公曆日期              農曆日期    星期        節氣\r\n' +
      '2027年2月5日          廿九        星期五              \r\n' +
      '2027年2月6日          正月        星期六              \r\n';
    expect(parseTable(text)).toEqual([
      { date: '2027-02-05', lunar: '廿九' },
      { date: '2027-02-06', lunar: '正月' },
    ]);
  });

  it('finds 除夕 on the last day of a short twelfth month', () => {
    const winter = days('2026-01-19', [...month('十二月', 29), ...month('正月', 15)]);
    // With no 正月 before it, the first twelfth month has no known year: nothing from it.
    expect(festivalsIn(winter).map(([, name]) => name)).toEqual(['春节', '元宵节']);
    const withYear = festivalsIn([...days('2025-01-29', month('正月', 30)), ...winter]);
    expect(withYear.map(([date, name, lunar]) => `${date} ${name} ${lunar}`)).toEqual([
      '2025-01-29 春节 乙巳年正月初一',
      '2025-02-12 元宵节 乙巳年正月十五',
      '2026-01-26 腊八节 乙巳年腊月初八',
      '2026-02-16 除夕 乙巳年腊月廿九',
      '2026-02-17 春节 丙午年正月初一',
      '2026-03-03 元宵节 丙午年正月十五',
    ]);
  });

  it('keeps no festival in a leap month', () => {
    const rows = festivalsIn([
      ...days('2025-01-29', month('正月', 30)),
      ...days('2025-05-27', [...month('五月', 30), ...month('閏五月', 29), ...month('六月', 30)]),
    ]);
    // 闰五月初五 is no 端午节: it falls once, in the fifth month proper.
    expect(rows.filter(([, n]) => n === '端午节').map(([d]) => d)).toEqual(['2025-05-31']);
  });

  it('refuses a column it cannot read', () => {
    expect(() => festivalsIn([{ date: '2026-01-01', lunar: '某月' }])).toThrow(/unknown month/);
    expect(() => festivalsIn([{ date: '2026-01-01', lunar: '?' }])).toThrow(/unknown day/);
  });
});

describe('the festival table', () => {
  it('keeps every row, in order, one festival a day', () => {
    expect(table).toHaveLength((festivalsJson as unknown[]).length);
    const dates = table.map((f) => f.date);
    expect(dates).toEqual([...dates].sort());
    expect(new Set(dates).size).toBe(dates.length);
  });

  it('matches the official holiday dates', () => {
    // State Council holiday notices for 2026, and the published dates for 2027 and 2030.
    expect(on('2026-02-17')).toBe('春节');
    expect(on('2026-06-19')).toBe('端午节');
    expect(on('2026-09-25')).toBe('中秋节');
    expect(on('2027-02-05')).toBe('除夕');
    expect(on('2027-02-06')).toBe('春节');
    expect(on('2027-09-15')).toBe('中秋节');
    expect(on('2030-02-03')).toBe('春节');
    expect(on('2026-12-04')).toBeNull();
  });

  it('has each festival once in every lunar year it covers', () => {
    for (let y = 2026; y <= 2045; y++) {
      const names = table.filter((f) => f.date.startsWith(`${y}-`)).map((f) => f.name);
      for (const n of ['春节', '元宵节', '端午节', '七夕', '中秋节', '重阳节'] as const) {
        expect(
          names.filter((x) => x === n),
          `${y} ${n}`,
        ).toHaveLength(1);
      }
    }
  });

  it('skips rows it cannot trust', () => {
    expect(
      parseFestivals([
        ['2026-09-25', '中秋节', '丙午年八月十五'],
        ['2026-09-26', '国庆节', '丙午年八月十六'],
        ['2026-13-01', '春节', '丙午年正月初一'],
        ['2026-09-25', '中秋节', '八月十五'],
        '2026-09-25',
      ]),
    ).toHaveLength(1);
    expect(parseFestivals({})).toEqual([]);
  });
});

describe('the festival card', () => {
  it('says the day, the lunar date and the festival', () => {
    const f = festivalOn(table, '2026-09-25');
    if (!f) throw new Error('no 中秋节');
    const p = renderFestival(f);
    expect(p).toMatchObject({ key: 'festival', title: '中秋节', eventDate: '2026-09-25' });
    expect(p.exhibit).toEqual({
      kind: 'pairs',
      items: [
        { label: '公历', value: '2026 年 9 月 25 日' },
        { label: '农历', value: '丙午年八月十五' },
        { label: '节日', value: '中秋节' },
      ],
    });
    expect(p.sources[0]?.label).toBe('香港天文台');
  });

  it('gives 除夕 its own last day of the year', () => {
    const f = festivalOn(table, '2030-02-02');
    if (!f) throw new Error('no 除夕');
    expect(f.lunar).toBe('己酉年腊月三十');
    expect(renderFestival(f).exhibit).toMatchObject({
      items: [{ value: '2030 年 2 月 2 日' }, { value: '己酉年腊月三十' }, { value: '除夕' }],
    });
  });
});
