import { addDays, cnMonthDay, normalizeDate, weekday } from '../lib/date.ts';
import { pad2 } from '../lib/format.ts';
import { pick } from '../lib/seed.ts';
import { spaceCjk } from '../lib/text.ts';
import {
  expectArray,
  expectRecord,
  isRecord,
  ParseError,
  toNumber,
  toText,
} from '../lib/validate.ts';
import { lotteryTemplates } from '../templates/lottery.ts';
import { NO_ADVICE, type Prophecy, SOURCES } from './types.ts';

export interface SsqDraw {
  issue: string;
  date: string;
  red: string[];
  blue: string[];
  /** Number of first-prize tickets; null when the notice does not say. */
  firstPrizeCount: number | null;
}

export const CWL_SSQ_URL =
  'https://www.cwl.gov.cn/cwl_admin/front/cwlkj/search/kjxx/findDrawNotice?name=ssq&issueCount=1';

/** 双色球 is drawn on Sundays, Tuesdays and Thursdays. */
const DRAW_WEEKDAYS: ReadonlySet<number> = new Set([0, 2, 4]);

/** The newest regular draw day on or before `date`. */
export function lastDrawDay(date: string): string {
  let d = date;
  while (!DRAW_WEEKDAYS.has(weekday(d))) d = addDays(d, -1);
  return d;
}

function parseBalls(raw: unknown, count: number, max: number, what: string): string[] {
  const text = toText(raw);
  if (text === null) throw new ParseError(`ssq: missing ${what}`);
  const balls = text.split(/[,，\s]+/).filter(Boolean);
  if (balls.length !== count) throw new ParseError(`ssq: expected ${count} ${what} balls`);
  return balls.map((b) => {
    const n = toNumber(b);
    if (n === null || !Number.isInteger(n) || n < 1 || n > max) {
      throw new ParseError(`ssq: bad ${what} ball ${b}`);
    }
    return pad2(n);
  });
}

/** CWL draw notice. Takes the newest draw in `result`. */
export function parseCwlSsq(raw: unknown): SsqDraw {
  const root = expectRecord(raw, 'cwl');
  if (toNumber(root.state) !== 0) throw new ParseError(`cwl: state ${String(root.state)}`);
  const list = expectArray(root.result, 'cwl.result');
  const first = list[0];
  if (!isRecord(first)) throw new ParseError('cwl: empty result');
  const issue = toText(first.code);
  const date = normalizeDate(toText(first.date) ?? '');
  if (issue === null || !/^\d{7}$/.test(issue)) throw new ParseError('cwl: bad issue code');
  if (date === null) throw new ParseError('cwl: bad date');
  let firstPrizeCount: number | null = null;
  if (Array.isArray(first.prizegrades)) {
    for (const grade of first.prizegrades) {
      if (isRecord(grade) && toNumber(grade.type) === 1) {
        firstPrizeCount = toNumber(grade.typenum);
      }
    }
  }
  return {
    issue,
    date,
    red: parseBalls(first.red, 6, 33, 'red'),
    blue: parseBalls(first.blue, 1, 16, 'blue'),
    firstPrizeCount,
  };
}

export function prizeText(count: number | null): string {
  if (count === null) return '';
  if (count === 0) return '一等奖无人中出。';
  return `一等奖开出 ${count} 注。`;
}

export function renderLottery(d: SsqDraw): Prophecy {
  const template = pick(lotteryTemplates, `${d.date}:${d.issue}:ssq`);
  const { body, closing } = template({
    date: cnMonthDay(d.date),
    issue: d.issue,
    red: d.red.join(' '),
    blue: d.blue.join(' '),
    prize: prizeText(d.firstPrizeCount),
  });
  return {
    key: 'lottery',
    desk: '开奖直播间',
    title: `双色球第 ${d.issue} 期`,
    eventDate: d.date,
    eventTime: '21:15 开奖时',
    body: spaceCjk(body),
    closing: spaceCjk(closing),
    exhibit: { kind: 'balls', red: d.red, blue: d.blue },
    disclaimer: NO_ADVICE,
    sources: [SOURCES.cwl],
  };
}
