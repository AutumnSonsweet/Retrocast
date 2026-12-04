import { addDays } from '../lib/date.ts';
import {
  type ArchiveOf,
  type DayOf,
  DOMAIN_KEYS,
  type DomainDataMap,
  type HistoryOf,
  type KeysOf,
  type LatestOf,
  type ResultsOf,
  type SlotsOf,
  type Stats,
} from './schema.ts';

export const KEEP_DAYS = 60;
export const ARCHIVE_DAYS = 30;

/** What the history needs to know about an edition: its desks and how to count their facts. */
export interface Ledger<M> {
  keys: KeysOf<M>;
  /**
   * Facts a fresh slot of the desk recited correctly. `targetDate` is the day
   * the issue is about, so a desk can leave out a fact it already counted,
   * such as a draw that is still the newest one a day later.
   */
  count: { [K in keyof M]: (data: M[K], targetDate: string) => number };
}

function countSlot<M, K extends keyof M & string>(
  ledger: Ledger<M>,
  day: DayOf<M>,
  key: K,
): number {
  const slot = day.slots[key];
  return slot?.status === 'ok' ? ledger.count[key](slot.data, addDays(day.date, -1)) : 0;
}

/** How many individual facts a day recited correctly. Stale data does not count twice. */
export function countPredictionsOf<M>(ledger: Ledger<M>, day: DayOf<M>): number {
  let n = 0;
  for (const key of ledger.keys) n += countSlot(ledger, day, key);
  return n;
}

function lastGood<M, K extends keyof M>(
  days: readonly DayOf<M>[],
  key: K,
  before: string,
): SlotsOf<M>[K] | undefined {
  for (const day of days) {
    if (day.date >= before) continue;
    const slot = day.slots[key];
    if (slot) return slot;
  }
  return undefined;
}

function assignSlot<M, K extends keyof M>(
  slots: SlotsOf<M>,
  key: K,
  history: HistoryOf<M>,
  issueDate: string,
  results: ResultsOf<M>,
): void {
  const fresh = results[key];
  if (fresh !== undefined) {
    slots[key] = { status: 'ok', data: fresh as M[K], fetchedOn: issueDate } as SlotsOf<M>[K];
    return;
  }
  // A second run on the same day must not throw away a success from the first.
  const sameDay = history.days.find((d) => d.date === issueDate)?.slots[key];
  if (sameDay?.status === 'ok') {
    slots[key] = sameDay;
    return;
  }
  const previous = lastGood(history.days, key, issueDate);
  if (previous) slots[key] = { ...previous, status: 'stale' } as SlotsOf<M>[K];
}

/**
 * Merge one run's results into the history. Pure: returns a new object.
 * Failed desks carry the last good data forward, marked stale.
 */
export function mergeDayOf<M>(
  ledger: Ledger<M>,
  history: HistoryOf<M>,
  issueDate: string,
  results: ResultsOf<M>,
  generatedAt: string,
  keepDays = KEEP_DAYS,
): HistoryOf<M> {
  const slots: SlotsOf<M> = {};
  for (const key of ledger.keys) assignSlot(slots, key, history, issueDate, results);
  const entry: DayOf<M> = { date: issueDate, generatedAt, slots };
  const days = [entry, ...history.days.filter((d) => d.date !== issueDate)].sort((a, b) =>
    b.date.localeCompare(a.date),
  );
  const kept = days.slice(0, keepDays);
  const pruned = days.slice(keepDays);
  const archived = { ...history.archived };
  // Counted the way computeStatsOf counts the days still kept: only days with a fresh fact.
  for (const day of pruned) {
    const n = countPredictionsOf(ledger, day);
    if (n === 0) continue;
    archived.days += 1;
    archived.predictions += n;
    if (archived.since === null || day.date < archived.since) archived.since = day.date;
  }
  return { version: 1, updatedAt: generatedAt, days: kept, archived };
}

export function computeStatsOf<M>(ledger: Ledger<M>, history: HistoryOf<M>): Stats {
  let predictions = history.archived.predictions;
  let days = history.archived.days;
  let since = history.archived.since;
  for (const day of history.days) {
    const n = countPredictionsOf(ledger, day);
    predictions += n;
    if (n > 0) days += 1;
    if (n > 0 && (since === null || day.date < since)) since = day.date;
  }
  return { predictions, days, since };
}

export function toLatestOf<M>(ledger: Ledger<M>, history: HistoryOf<M>): LatestOf<M> {
  return { version: 1, day: history.days[0] ?? null, stats: computeStatsOf(ledger, history) };
}

export function toArchive<M>(history: HistoryOf<M>, n = ARCHIVE_DAYS + 1): ArchiveOf<M> {
  return { version: 1, days: history.days.slice(0, n) };
}

/* The Chinese edition ----------------------------------------------------- */

export const ZH_LEDGER: Ledger<DomainDataMap> = {
  keys: DOMAIN_KEYS,
  count: {
    weather: (d) => d.cities.length,
    market: (d) => d.indices.length,
    stocks: (d) => 1 + Math.min(d.top.length, 5),
    // No parity is set at weekends and holidays; the card then repeats the last one.
    fx: (d, targetDate) => (d.fixDate === targetDate ? d.rates.length : 0),
    // Draws are Tuesday, Thursday and Sunday; on the other days the card repeats the last one.
    lottery: (d, targetDate) => (d.date === targetDate ? 1 : 0),
    football: (d) => Math.max(1, d.matches.length),
  },
};

type ZhHistory = HistoryOf<DomainDataMap>;

export const countPredictions = (day: DayOf<DomainDataMap>) => countPredictionsOf(ZH_LEDGER, day);

export const mergeDay = (
  history: ZhHistory,
  issueDate: string,
  results: ResultsOf<DomainDataMap>,
  generatedAt: string,
  keepDays = KEEP_DAYS,
) => mergeDayOf(ZH_LEDGER, history, issueDate, results, generatedAt, keepDays);

export const computeStats = (history: ZhHistory) => computeStatsOf(ZH_LEDGER, history);

export const toLatest = (history: ZhHistory) => toLatestOf(ZH_LEDGER, history);
