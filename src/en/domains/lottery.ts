/**
 * Powerball and Mega Millions from New York State's open data portal
 * (Socrata, keyless). Draw dates are US Eastern dates.
 */
import type { DrawRow, Prophecy } from '../../domains/types.ts';
import { normalizeDate } from '../../lib/date.ts';
import { pick } from '../../lib/seed.ts';
import { expectArray, isRecord, ParseError, toNumber, toText } from '../../lib/validate.ts';
import { enDayDate, enShortDate, listAnd, pad2 } from '../format.ts';
import { NO_ADVICE_EN, SOURCES_EN } from '../sources.ts';
import { lotteryTemplatesEn } from '../templates/lottery.ts';

export type UsGame = 'powerball' | 'megamillions';

export interface UsDraw {
  game: UsGame;
  date: string;
  /** Five white balls, two digits each. */
  main: string[];
  /** The Powerball or the Mega Ball. */
  bonus: string;
  multiplier: number | null;
}

export interface UsLotteryData {
  targetDate: string;
  /** Newest first, at most one per game. */
  draws: UsDraw[];
}

const NEWEST = '$order=draw_date%20DESC&$limit=5';
export const POWERBALL_URL = `https://data.ny.gov/resource/d6yy-54nr.json?${NEWEST}`;
export const MEGA_MILLIONS_URL = `https://data.ny.gov/resource/5xaw-6ayf.json?${NEWEST}`;

interface GameSpec {
  name: string;
  bonusName: string;
  mainMax: number;
  bonusMax: number;
  tone: DrawRow['tone'];
}

export const GAMES: Record<UsGame, GameSpec> = {
  powerball: { name: 'Powerball', bonusName: 'Powerball', mainMax: 69, bonusMax: 26, tone: 'red' },
  // The Mega Ball ran to 25 before April 2025 and to 24 since.
  megamillions: {
    name: 'Mega Millions',
    bonusName: 'Mega Ball',
    mainMax: 70,
    bonusMax: 25,
    tone: 'gold',
  },
};

function ball(raw: string, max: number, what: string): string {
  const n = toNumber(raw);
  if (n === null || !Number.isInteger(n) || n < 1 || n > max) {
    throw new ParseError(`${what}: bad ball ${raw}`);
  }
  return pad2(n);
}

/** The newest draw, ignoring any dated after `onOrBefore`. */
function newestRow(raw: unknown, what: string, onOrBefore = '9999-12-31'): Record<string, unknown> {
  const rows = expectArray(raw, what).filter(isRecord);
  let best: Record<string, unknown> | null = null;
  let bestDate = '';
  for (const row of rows) {
    const date = normalizeDate(toText(row.draw_date) ?? '');
    if (date !== null && date <= onOrBefore && date > bestDate) {
      best = row;
      bestDate = date;
    }
  }
  if (!best) throw new ParseError(`${what}: no dated rows`);
  return best;
}

/** `winning_numbers` holds the five white balls and then the Powerball. */
export function parsePowerball(raw: unknown, onOrBefore?: string): UsDraw {
  const row = newestRow(raw, 'powerball', onOrBefore);
  const spec = GAMES.powerball;
  const date = normalizeDate(toText(row.draw_date) ?? '');
  const nums = (toText(row.winning_numbers) ?? '').split(/\s+/).filter(Boolean);
  if (date === null || nums.length !== 6) throw new ParseError('powerball: malformed row');
  return {
    game: 'powerball',
    date,
    main: nums.slice(0, 5).map((n) => ball(n, spec.mainMax, 'powerball')),
    bonus: ball(nums[5] ?? '', spec.bonusMax, 'powerball'),
    multiplier: toNumber(row.multiplier),
  };
}

/** `winning_numbers` holds the five white balls; the Mega Ball has its own column. */
export function parseMegaMillions(raw: unknown, onOrBefore?: string): UsDraw {
  const row = newestRow(raw, 'megamillions', onOrBefore);
  const spec = GAMES.megamillions;
  const date = normalizeDate(toText(row.draw_date) ?? '');
  const nums = (toText(row.winning_numbers) ?? '').split(/\s+/).filter(Boolean);
  if (date === null || nums.length !== 5) throw new ParseError('megamillions: malformed row');
  return {
    game: 'megamillions',
    date,
    main: nums.map((n) => ball(n, spec.mainMax, 'megamillions')),
    bonus: ball(toText(row.mega_ball) ?? '', spec.bonusMax, 'megamillions'),
    multiplier: toNumber(row.multiplier),
  };
}

/** `the Powerball draw on Wednesday, December 2 came up 1, 28, 34, 39, and 44, with a Powerball of 16` */
export function drawText(d: UsDraw): string {
  const spec = GAMES[d.game];
  const whites = listAnd(d.main.map((n) => String(Number(n))));
  return `the ${spec.name} draw on ${enDayDate(d.date)} came up ${whites}, with a ${spec.bonusName} of ${Number(d.bonus)}`;
}

export function renderUsLottery(d: UsLotteryData): Prophecy | null {
  const draws = [...d.draws].sort((a, b) => b.date.localeCompare(a.date));
  const [newest] = draws;
  if (!newest) return null;
  const template = pick(
    lotteryTemplatesEn,
    `${d.targetDate}:${draws.map((x) => x.date).join(':')}:us-lottery`,
  );
  const lines = template({ facts: draws.map(drawText).join('; ') });
  const games = draws.map((x) => GAMES[x.game].name);
  return {
    key: 'lottery',
    desk: 'Lottery Desk',
    title: listAnd(games),
    eventDate: newest.date,
    eventTime: 'at the draw',
    ...lines,
    exhibit: {
      kind: 'draws',
      rows: draws.map((x) => ({
        game: GAMES[x.game].name,
        date: enShortDate(x.date),
        main: x.main,
        bonus: x.bonus,
        bonusName: GAMES[x.game].bonusName,
        tone: GAMES[x.game].tone,
      })),
    },
    disclaimer: NO_ADVICE_EN,
    sources: [SOURCES_EN.nyLottery],
  };
}
