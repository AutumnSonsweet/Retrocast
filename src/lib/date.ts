/**
 * Date helpers. The Chinese edition dates its issues in Beijing time
 * (UTC+8, no DST); the global edition uses UTC. Dates are plain
 * `YYYY-MM-DD` strings so they never drift with the visitor's own timezone.
 */

const DAY_MS = 86_400_000;
const BEIJING_OFFSET_MS = 8 * 3_600_000;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isIsoDate(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const m = ISO_DATE.exec(value);
  if (!m) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function toUtcMidnight(date: string): number {
  if (!isIsoDate(date)) throw new RangeError(`Invalid date: ${date}`);
  return Date.parse(`${date}T00:00:00Z`);
}

/** Calendar date in Beijing for a given instant. */
export function beijingDate(now: Date = new Date()): string {
  return new Date(now.getTime() + BEIJING_OFFSET_MS).toISOString().slice(0, 10);
}

/** Calendar date in UTC for a given instant. */
export function utcDate(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/** Parse a timestamp; one without a zone (TheSportsDB style) is UTC. */
function parseUtc(timestamp: string): number {
  const iso = /[zZ]|[+-]\d{2}:?\d{2}$/.test(timestamp) ? timestamp : `${timestamp}Z`;
  return Date.parse(iso);
}

/** UTC calendar date of a timestamp. */
export function utcDateOfTimestamp(timestamp: string): string | null {
  const t = parseUtc(timestamp);
  if (Number.isNaN(t)) return null;
  return utcDate(new Date(t));
}

export function addDays(date: string, days: number): string {
  return new Date(toUtcMidnight(date) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Whole days from `a` to `b` (positive when b is later). */
export function diffDays(a: string, b: string): number {
  return Math.round((toUtcMidnight(b) - toUtcMidnight(a)) / DAY_MS);
}

/** `2026-12-03` → `20261203` */
export function compactDate(date: string): string {
  return date.replaceAll('-', '');
}

/** `20261203` or `2026-12-03` → `2026-12-03`, or null if invalid. */
export function normalizeDate(raw: string | number): string | null {
  const s = String(raw).trim();
  const compact = /^(\d{4})(\d{2})(\d{2})$/.exec(s);
  const iso = compact ? `${compact[1]}-${compact[2]}-${compact[3]}` : s.slice(0, 10);
  return isIsoDate(iso) ? iso : null;
}

/** `2026-12-03` → `12 月 3 日` */
export function cnMonthDay(date: string): string {
  const [, m, d] = date.split('-');
  return `${Number(m)} 月 ${Number(d)} 日`;
}

/** `2026-12-03` → `2026 年 12 月 3 日` */
export function cnFullDate(date: string): string {
  return `${date.slice(0, 4)} 年 ${cnMonthDay(date)}`;
}

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'] as const;

/** Day of the week, 0 for Sunday: `2026-12-03` → 4 */
export function weekday(date: string): number {
  return new Date(toUtcMidnight(date)).getUTCDay();
}

/** `2026-12-03` → `星期四` */
export function cnWeekday(date: string): string {
  return `星期${WEEKDAYS[weekday(date)]}`;
}

/** Relative label from the reader's point of view. */
export function relativeDay(event: string, today: string): string {
  const diff = diffDays(event, today);
  if (diff === 0) return '今天';
  if (diff === 1) return '昨天';
  if (diff === 2) return '前天';
  return cnMonthDay(event);
}
