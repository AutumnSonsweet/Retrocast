/**
 * Rebuild data/festivals.json, the dates of the traditional festivals:
 *
 *   node scripts/build-festivals.ts
 *
 * Read from the Hong Kong Observatory's Gregorian–lunar conversion tables,
 * one text file a year. Run by hand before the table runs out; the result is
 * committed, the build never touches the network.
 *
 * Browsers can work out the lunar calendar themselves, but not reliably: ICU
 * puts the Spring Festival of 2027 a day late (that new moon falls four
 * minutes before midnight in Beijing) and the one of 2030 a day early.
 */
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { FestivalName, FestivalRow } from '../src/domains/festival.ts';

const FIRST_YEAR = 2026;
const LAST_YEAR = 2045;
const OUT = resolve(import.meta.dirname, '../data/festivals.json');

const tableUrl = (year: number) =>
  `https://www.hko.gov.hk/tc/gts/time/calendar/text/files/T${year}c.txt`;

/** One row of the observatory's table. */
export interface TableDay {
  date: string;
  /** A day such as 十五, or on the first day of a month its name: 八月, 閏六月. */
  lunar: string;
}

/** Lunar month and day → festival. 除夕 is the day before 正月初一, found separately. */
const FIXED = new Map<string, FestivalName>([
  ['1-1', '春节'],
  ['1-15', '元宵节'],
  ['5-5', '端午节'],
  ['7-7', '七夕'],
  ['8-15', '中秋节'],
  ['9-9', '重阳节'],
  ['12-8', '腊八节'],
]);

const DIGITS = '一二三四五六七八九十';
const MONTHS = ['正', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];
/** As the festivals are usually written: 腊月, not 十二月. */
const MONTH_NAMES = MONTHS.map((m, i) => (i === 10 ? '冬月' : i === 11 ? '腊月' : `${m}月`));

/** 1 → 初一, 15 → 十五, 20 → 二十, 29 → 廿九, 30 → 三十 */
export function lunarDay(n: number): string {
  if (n <= 10) return `初${DIGITS[n - 1]}`;
  if (n < 20) return `十${DIGITS[n - 11]}`;
  if (n === 20) return '二十';
  if (n < 30) return `廿${DIGITS[n - 21]}`;
  return '三十';
}

/** 2026 → 丙午 */
export function ganzhi(year: number): string {
  const i = (((year - 4) % 60) + 60) % 60;
  return `${'甲乙丙丁戊己庚辛壬癸'[i % 10]}${'子丑寅卯辰巳午未申酉戌亥'[i % 12]}`;
}

const DAY_NUMBERS = new Map(Array.from({ length: 30 }, (_, i) => [lunarDay(i + 1), i + 1]));

/** Walks the days in order, keeping track of the lunar year, month and day. */
export function festivalsIn(days: readonly TableDay[]): FestivalRow[] {
  const rows: FestivalRow[] = [];
  let year: number | null = null;
  let month = 0;
  let leap = false;
  let day = 0;
  let prev: { date: string; month: number; day: number } | null = null;
  for (const d of days) {
    const start = /^(閏)?(.+)月$/.exec(d.lunar);
    if (start) {
      leap = start[1] !== undefined;
      month = MONTHS.indexOf(start[2] as string) + 1;
      if (month === 0) throw new Error(`${d.date}: unknown month ${d.lunar}`);
      day = 1;
      if (month === 1 && !leap) {
        const newYear = Number(d.date.slice(0, 4));
        if (year !== null && prev) {
          if (prev.month !== 12) throw new Error(`${prev.date}: 除夕 outside the twelfth month`);
          rows.push([prev.date, '除夕', `${ganzhi(year)}年腊月${lunarDay(prev.day)}`]);
        }
        year = newYear;
      }
    } else {
      day = DAY_NUMBERS.get(d.lunar) ?? 0;
      if (day === 0) throw new Error(`${d.date}: unknown day ${d.lunar}`);
    }
    // Until the first 正月 the lunar year is unknown; a leap month holds no festival.
    const name = year !== null && !leap ? FIXED.get(`${month}-${day}`) : undefined;
    if (name && year !== null) {
      rows.push([d.date, name, `${ganzhi(year)}年${MONTH_NAMES[month - 1]}${lunarDay(day)}`]);
    }
    prev = { date: d.date, month: leap ? 0 : month, day };
  }
  return rows;
}

/** Reads one year's table: `2027年2月6日   正月   星期六`. */
export function parseTable(text: string): TableDay[] {
  const days: TableDay[] = [];
  for (const line of text.split(/\r?\n/)) {
    const m = /^(\d{4})年(\d{1,2})月(\d{1,2})日\s+(\S+)/.exec(line);
    if (!m) continue;
    const date = `${m[1]}-${(m[2] as string).padStart(2, '0')}-${(m[3] as string).padStart(2, '0')}`;
    days.push({ date, lunar: m[4] as string });
  }
  return days;
}

async function fetchYear(year: number): Promise<TableDay[]> {
  const res = await fetch(tableUrl(year), {
    headers: {
      'User-Agent': 'retrocast-festival-table/1.0 (https://github.com/AutumnSonsweet/Retrocast)',
    },
  });
  if (!res.ok) throw new Error(`${year}: HTTP ${res.status}`);
  const days = parseTable(await res.text());
  if (days.length < 365) throw new Error(`${year}: only ${days.length} days read`);
  return days;
}

async function main(): Promise<void> {
  // The year before says which lunar month the first of January falls in.
  const days: TableDay[] = [];
  for (let y = FIRST_YEAR - 1; y <= LAST_YEAR; y++) {
    days.push(...(await fetchYear(y)));
    await new Promise((r) => setTimeout(r, 300));
  }
  const rows = festivalsIn(days).filter(([date]) => {
    const y = Number(date.slice(0, 4));
    return y >= FIRST_YEAR && y <= LAST_YEAR;
  });
  // One festival a line, spaced as the formatter writes it.
  const body = rows.map((r) => `  [${r.map((v) => JSON.stringify(v)).join(', ')}]`).join(',\n');
  await writeFile(OUT, `[\n${body}\n]\n`, 'utf8');
  console.log(`${rows.length} festivals, ${rows[0]?.[0]} to ${rows.at(-1)?.[0]}`);
}

if (import.meta.main) await main();
