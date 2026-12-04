/** Nobel Prizes from the Nobel Prize API (keyless, CC0). Annual, so the card stands all year. */
import type { Prophecy } from '../../domains/types.ts';
import { isIsoDate } from '../../lib/date.ts';
import { pick } from '../../lib/seed.ts';
import {
  expectArray,
  expectRecord,
  isRecord,
  ParseError,
  toNumber,
  toText,
} from '../../lib/validate.ts';
import { enMonthDay, listAnd, numberWord } from '../format.ts';
import { SOURCES_EN } from '../sources.ts';
import { nobelTemplates } from '../templates/nobel.ts';

export interface NobelPrize {
  /** As the API names it: `Physics`, `Physiology or Medicine`, `Economic Sciences`. */
  category: string;
  /** Announcement date. */
  date: string;
  laureates: string[];
}

export interface NobelData {
  targetDate: string;
  year: number;
  prizes: NobelPrize[];
}

/** The two most recent years, newest first. */
export const NOBEL_URL = 'https://api.nobelprize.org/2.1/nobelPrizes?sort=desc&limit=12';

const ORDER = [
  'Physics',
  'Chemistry',
  'Physiology or Medicine',
  'Literature',
  'Peace',
  'Economic Sciences',
];

const SHORT: Record<string, string> = {
  'Physiology or Medicine': 'Medicine',
  'Economic Sciences': 'Economics',
};

export function categoryLabel(category: string): string {
  return SHORT[category] ?? category;
}

function laureateName(v: unknown): string | null {
  if (!isRecord(v)) return null;
  const known = isRecord(v.knownName) ? toText(v.knownName.en) : null;
  const org = isRecord(v.orgName) ? toText(v.orgName.en) : null;
  return known ?? org;
}

/**
 * The newest year whose prizes were all announced by the target date. During
 * announcement week the new year is incomplete, so the card keeps last year's
 * until every prize is in.
 */
export function parseNobel(raw: unknown, targetDate: string): NobelData {
  const root = expectRecord(raw, 'nobel');
  const list = expectArray(root.nobelPrizes, 'nobel.nobelPrizes');
  const byYear = new Map<number, NobelPrize[]>();
  for (const item of list) {
    if (!isRecord(item) || !isRecord(item.category)) continue;
    const year = toNumber(item.awardYear);
    const category = toText(item.category.en);
    const date = toText(item.dateAwarded);
    if (year === null || category === null || !isIsoDate(date)) continue;
    const laureates = Array.isArray(item.laureates)
      ? item.laureates.map(laureateName).filter((n): n is string => n !== null)
      : [];
    const prizes = byYear.get(year) ?? [];
    prizes.push({ category, date, laureates });
    byYear.set(year, prizes);
  }
  const years = [...byYear.keys()].sort((a, b) => b - a);
  for (const year of years) {
    const prizes = byYear.get(year) ?? [];
    const awarded = prizes.filter((p) => p.laureates.length > 0);
    if (prizes.length >= 5 && prizes.every((p) => p.date <= targetDate) && awarded.length > 0) {
      awarded.sort((a, b) => ORDER.indexOf(a.category) - ORDER.indexOf(b.category));
      return { targetDate, year, prizes: awarded };
    }
  }
  throw new ParseError('nobel: no complete year announced by the target date');
}

function prizePhrase(p: NobelPrize, first: boolean): string {
  const label = p.category === 'Peace' ? 'Peace Prize' : `${categoryLabel(p.category)} prize`;
  const names = listAnd(p.laureates);
  return first ? `the ${label} went to ${names}` : `the ${label} to ${names}`;
}

/** Literature and Peace are the names most readers know; fall back to whatever was awarded. */
export function leadText(prizes: readonly NobelPrize[]): string {
  const featured = ['Literature', 'Peace']
    .map((c) => prizes.find((p) => p.category === c))
    .filter((p): p is NobelPrize => p !== undefined);
  const chosen = featured.length > 0 ? featured : prizes.slice(0, 2);
  return chosen.map((p, i) => prizePhrase(p, i === 0)).join(' and ');
}

export function renderNobel(d: NobelData): Prophecy | null {
  const dates = d.prizes.map((p) => p.date).sort();
  const first = dates[0];
  const last = dates.at(-1);
  if (!first || !last) return null;
  const lines = pick(
    nobelTemplates,
    `${d.targetDate}:nobel:${d.year}`,
  )({
    year: d.year,
    count: numberWord(d.prizes.length),
    lead: leadText(d.prizes),
    first: enMonthDay(first),
    last: enMonthDay(last),
  });
  return {
    key: 'nobel',
    desk: 'Nobel Desk',
    title: `We called every ${d.year} Nobel Prize`,
    eventDate: last,
    eventTime: 'at the announcement',
    ...lines,
    exhibit: {
      kind: 'pairs',
      items: d.prizes.map((p) => ({
        label: categoryLabel(p.category),
        value: listAnd(p.laureates),
      })),
    },
    sources: [SOURCES_EN.nobel],
  };
}
