/**
 * The traditional festivals. Their dates come from a table built ahead of
 * time (scripts/build-festivals.ts) and the card is drawn in the page, like
 * the gaokao card: most days are no festival, and that is not news.
 */
import { cnFullDate, cnMonthDay, isIsoDate } from '../lib/date.ts';
import { pick } from '../lib/seed.ts';
import { spaceCjk } from '../lib/text.ts';
import { festivalTemplates } from '../templates/festival.ts';
import type { Prophecy, SourceLink } from './types.ts';

export const FESTIVAL_NAMES = [
  '除夕',
  '春节',
  '元宵节',
  '端午节',
  '七夕',
  '中秋节',
  '重阳节',
  '腊八节',
] as const;
export type FestivalName = (typeof FESTIVAL_NAMES)[number];

/** `['2026-09-25', '中秋节', '丙午年八月十五']`, as data/festivals.json stores it. */
export type FestivalRow = [date: string, name: FestivalName, lunar: string];

export interface Festival {
  date: string;
  name: FestivalName;
  /** `丙午年八月十五` */
  lunar: string;
}

const LUNAR = /^(.{2})年(.+月)(.{2})$/;

const isName = (v: unknown): v is FestivalName =>
  typeof v === 'string' && (FESTIVAL_NAMES as readonly string[]).includes(v);

/** Well-formed rows only, by date. */
export function parseFestivals(raw: unknown): Festival[] {
  if (!Array.isArray(raw)) return [];
  const out: Festival[] = [];
  for (const row of raw) {
    if (!Array.isArray(row)) continue;
    const [date, name, lunar] = row as unknown[];
    if (!isIsoDate(date) || !isName(name) || typeof lunar !== 'string' || !LUNAR.test(lunar))
      continue;
    out.push({ date, name, lunar });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

export function festivalOn(table: readonly Festival[], date: string): Festival | null {
  return table.find((f) => f.date === date) ?? null;
}

export const HKO_CALENDAR: SourceLink = {
  label: '香港天文台',
  href: 'https://www.hko.gov.hk/tc/gts/time/conversion1_text.htm',
  note: '公历与农历日期对照表',
};

/** `丙午年八月十五` → `八月十五` */
const monthDay = (lunar: string) => lunar.replace(/^.{2}年/, '');

export function renderFestival(f: Festival): Prophecy {
  const lines = pick(
    festivalTemplates,
    `${f.date}:festival`,
  )({
    date: cnMonthDay(f.date),
    name: f.name,
    lunar: monthDay(f.lunar),
  });
  return {
    key: 'festival',
    desk: '历法组',
    title: f.name,
    eventDate: f.date,
    eventTime: '0:00',
    body: spaceCjk(lines.body),
    closing: spaceCjk(lines.closing),
    exhibit: {
      kind: 'pairs',
      items: [
        { label: '公历', value: cnFullDate(f.date) },
        { label: '农历', value: f.lunar },
        { label: '节日', value: f.name },
      ],
    },
    sources: [HKO_CALENDAR],
  };
}
