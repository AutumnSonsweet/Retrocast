/**
 * The deploy workflow's schedule against what the pages promise, and against
 * when each edition's data is complete.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { addDays, beijingDate, utcDate } from '../../src/lib/date.ts';

const ROOT = resolve(import.meta.dirname, '../..');
const read = (path: string) => readFileSync(resolve(ROOT, path), 'utf8');

const DAY = 24 * 60;
/** GitHub often starts a scheduled run 10 to 60 minutes late. */
const WORST_DELAY = 60;
/** npm ci, the checks, the fetch (about a minute a run) and the deploy. */
const JOB = 10;

const crons = [
  ...read('.github/workflows/deploy.yml').matchAll(/cron: "(\d+) (\d+) \* \* \*"/g),
].map(([, m, h]) => ({ minute: Number(m), at: Number(h) * 60 + Number(m) }));
/** The Chinese edition's new issue: early morning in Beijing, late evening UTC. */
const zhRun = crons.find((c) => c.at >= 16 * 60);
/** The global edition's new issue: early morning UTC. */
const enRun = crons.find((c) => c.at < 12 * 60);

const minutes = (hhmm: string) => {
  const [h = 0, m = 0] = hhmm.split(':').map(Number);
  return h * 60 + m;
};
const instant = (date: string, at: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + at * 60_000);

const zhPromise = /每天北京时间 (\d{1,2}:\d{2}) 前更新/.exec(read('index.html'))?.[1];
const enPromise = /Updated daily before (\d{2}:\d{2}) UTC/.exec(read('en/index.html'))?.[1];

it('runs once for each edition, off the hour', () => {
  expect(crons).toHaveLength(2);
  expect(zhRun).toBeDefined();
  expect(enRun).toBeDefined();
  for (const c of crons) expect(c.minute).not.toBe(0);
});

describe('the Chinese edition', () => {
  const at = zhRun?.at ?? 0;

  it('keeps the page’s promise even when the run starts an hour late', () => {
    expect(zhPromise).toBeDefined();
    const promisedUtc = (minutes(zhPromise ?? '0:00') - 8 * 60 + DAY) % DAY;
    expect(at + WORST_DELAY + JOB).toBeLessThanOrEqual(promisedUtc);
  });

  it('starts after the last of yesterday’s data is in', () => {
    // Weather ends at Beijing midnight (16:00 UTC), the A-share close is
    // 07:00 UTC and the 双色球 draw 13:15 UTC. The latest European kick-off
    // is 20:00 UTC; a run that comes before extra time ends leaves the match
    // to the afternoon pass.
    expect(at).toBeGreaterThanOrEqual(minutes('22:00'));
  });

  it('makes the next Beijing day’s issue, about the day before, however late it starts', () => {
    for (const delay of [0, WORST_DELAY]) {
      const issue = beijingDate(instant('2026-12-03', at + delay));
      expect(issue).toBe('2026-12-04');
      expect(addDays(issue, -1)).toBe('2026-12-03');
    }
  });

  it('refreshes the same Beijing issue on the global edition’s run', () => {
    expect(beijingDate(instant('2026-12-04', enRun?.at ?? 0))).toBe('2026-12-04');
  });
});

describe('the global edition', () => {
  const at = enRun?.at ?? 0;

  it('keeps the page’s promise even when the run starts an hour late', () => {
    expect(enPromise).toBeDefined();
    expect(at + WORST_DELAY + JOB).toBeLessThanOrEqual(minutes(enPromise ?? '00:00'));
  });

  it('starts once the NBA night is over', () => {
    // The last West Coast tip-off is 22:30 Eastern, 03:30 UTC in winter;
    // with overtime the game is over by about 06:30 UTC. Wall Street closed
    // at 21:00 UTC the day before.
    expect(at).toBeGreaterThanOrEqual(minutes('06:30'));
  });

  it('makes the UTC day’s issue, about the day before, however late it starts', () => {
    for (const delay of [0, WORST_DELAY]) {
      const issue = utcDate(instant('2026-12-04', at + delay));
      expect(issue).toBe('2026-12-04');
      expect(addDays(issue, -1)).toBe('2026-12-03');
    }
  });

  it('refreshes the same UTC issue on the Chinese edition’s run', () => {
    expect(utcDate(instant('2026-12-04', zhRun?.at ?? 0))).toBe('2026-12-04');
  });
});
