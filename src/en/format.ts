/** English formatting for the global edition. Never prints NaN or undefined. */
import { diffDays, isIsoDate } from '../lib/date.ts';

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

function parts(date: string): { y: number; m: number; d: number; wd: number } {
  if (!isIsoDate(date)) throw new RangeError(`Invalid date: ${date}`);
  const t = new Date(`${date}T00:00:00Z`);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth(), d: t.getUTCDate(), wd: t.getUTCDay() };
}

/** `2026-12-03` → `December 3` */
export function enMonthDay(date: string): string {
  const { m, d } = parts(date);
  return `${MONTHS[m]} ${d}`;
}

/** `2026-12-03` → `Thursday` */
export function enWeekday(date: string): string {
  return WEEKDAYS[parts(date).wd] ?? '';
}

/** `2026-12-03` → `Thursday, December 3` */
export function enDayDate(date: string): string {
  return `${enWeekday(date)}, ${enMonthDay(date)}`;
}

/** `2026-12-03` → `Thursday, December 3, 2026` */
export function enFullDate(date: string): string {
  return `${enDayDate(date)}, ${parts(date).y}`;
}

/** `2026-12-03` → `Thu, Dec 3` */
export function enShortDate(date: string): string {
  const { m, d, wd } = parts(date);
  return `${(WEEKDAYS[wd] ?? '').slice(0, 3)}, ${(MONTHS[m] ?? '').slice(0, 3)} ${d}`;
}

/** Label for the reader: `Yesterday`, `Thu, Dec 3`, or a full date for anything long past. */
export function enRelativeDay(event: string, today: string): string {
  const diff = diffDays(event, today);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  if (diff > 300 || diff < 0) return `${enMonthDay(event)}, ${parts(event).y}`;
  return enShortDate(event);
}

/** For use mid-sentence: `yesterday`, `on Saturday`, `on November 28`. */
export function enWhen(event: string, today: string): string {
  const diff = diffDays(event, today);
  if (diff === 0) return 'today';
  if (diff === 1) return 'yesterday';
  if (diff > 1 && diff < 7) return `on ${enWeekday(event)}`;
  return `on ${enMonthDay(event)}`;
}

const MINUS = '−';

function signed(n: number, digits: number): string {
  const fixed = Math.abs(n).toFixed(digits);
  return n < 0 && Number(fixed) !== 0 ? `${MINUS}${fixed}` : fixed;
}

/** -4.12 → `−4.1°C` */
export function tempC(celsius: number): string {
  return `${signed(celsius, 1)}°C`;
}

/** -4.12 → `25°F` */
export function tempF(celsius: number): string {
  return `${signed((celsius * 9) / 5 + 32, 0)}°F`;
}

/** -4.12 → `−4.1°C (25°F)` */
export function tempBoth(celsius: number): string {
  return `${tempC(celsius)} (${tempF(celsius)})`;
}

/** A temperature difference: Fahrenheit degrees are 1.8 times as many, with no offset. */
export function rangeBoth(celsius: number): string {
  return `${signed(celsius, 1)}°C (${signed(celsius * 1.8, 0)}°F)`;
}

/** 7405.98 → `7,405.98` */
export function points(n: number): string {
  const [int = '0', frac = '00'] = Math.abs(n).toFixed(2).split('.');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${n < 0 ? MINUS : ''}${grouped}.${frac}`;
}

/** 1042 → `1,042` */
export function count(n: number): string {
  const safe = Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0;
  return safe.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** Signed percentage for tables: `+0.06%`, `−2.70%`, `0.00%`. */
export function pctSigned(changePct: number): string {
  const fixed = Math.abs(changePct).toFixed(2);
  if (Number(fixed) === 0) return '0.00%';
  return `${changePct > 0 ? '+' : MINUS}${fixed}%`;
}

export type Direction = 'up' | 'down' | 'flat';

export function direction(changePct: number): Direction {
  const fixed = Number(changePct.toFixed(2));
  if (fixed > 0) return 'up';
  if (fixed < 0) return 'down';
  return 'flat';
}

const SMALL = [
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
] as const;

/** Numbers up to twelve as words, the way a newsreader says them. */
export function numberWord(n: number): string {
  return SMALL[n] ?? count(n);
}

/** Newspaper style: one to nine in words, 10 and up in figures. */
export function apNumber(n: number): string {
  return n >= 0 && n <= 9 ? numberWord(n) : count(n);
}

/** `a`, `a and b`, `a, b, and c` */
export function listAnd(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(', ')}, and ${items.at(-1)}`;
}

/** `5 → 05` */
export function pad2(n: number | string): string {
  return String(n).padStart(2, '0');
}
