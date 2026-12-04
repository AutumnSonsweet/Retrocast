/**
 * After the daily fetch: list the desks whose source has brought nothing new
 * for STALE_AFTER_DAYS days or more. The page copes with that on its own
 * (resting cards, optional desks leaving the page), so nobody would notice;
 * the workflow turns the run red once the site is deployed, and GitHub sends
 * the usual failure email.
 *
 *   node scripts/check-fresh.ts
 *
 * Prints what it found, and adds `stale=…` to $GITHUB_OUTPUT when there is any.
 * It never fails itself: a missing or unreadable file is reported, not thrown.
 */
import { appendFile, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseHistory } from '../src/data/guards.ts';
import { DOMAIN_KEYS, type HistoryOf } from '../src/data/schema.ts';
import { EN_KEYS, parseEnHistory } from '../src/en/edition.ts';
import { beijingDate, diffDays, utcDate } from '../src/lib/date.ts';
import { errorMessage } from '../src/lib/validate.ts';

export const STALE_AFTER_DAYS = 3;

interface Shelf {
  name: string;
  file: string;
  keys: readonly string[];
  parse: (v: unknown) => HistoryOf<unknown>;
  today: (now: Date) => string;
  /** Desks known to be down for good, which the page already copes without. */
  ignore: ReadonlySet<string>;
}

const ROOT = resolve(import.meta.dirname, '..');

const SHELVES: readonly Shelf[] = [
  {
    name: 'zh',
    file: resolve(ROOT, 'public/data/history.json'),
    keys: DOMAIN_KEYS,
    parse: parseHistory,
    today: beijingDate,
    // cwl.gov.cn refuses GitHub's runners; the 双色球 card stays off the page.
    ignore: new Set(['lottery']),
  },
  {
    name: 'en',
    file: resolve(ROOT, 'public/en/data/history.json'),
    keys: EN_KEYS,
    parse: parseEnHistory,
    today: utcDate,
    ignore: new Set(),
  },
];

/** What is overdue in one edition's history, one line each. */
export function staleDesks(
  name: string,
  history: HistoryOf<unknown>,
  keys: readonly string[],
  today: string,
  ignore: ReadonlySet<string> = new Set(),
): string[] {
  const day = history.days[0];
  if (!day) return [`${name}: no issue at all`];
  if (diffDays(day.date, today) >= STALE_AFTER_DAYS) {
    return [`${name}: newest issue is ${day.date}`];
  }
  const slots = day.slots as Record<string, { status: string; fetchedOn: string } | undefined>;
  const out: string[] = [];
  for (const key of keys) {
    if (ignore.has(key)) continue;
    const slot = slots[key];
    if (!slot) out.push(`${name}/${key}: no data anywhere in the history`);
    else if (slot.status !== 'ok' && diffDays(slot.fetchedOn, day.date) >= STALE_AFTER_DAYS) {
      out.push(`${name}/${key}: nothing new since ${slot.fetchedOn}`);
    }
  }
  return out;
}

async function main(): Promise<void> {
  const now = new Date();
  const found: string[] = [];
  for (const shelf of SHELVES) {
    try {
      const history = shelf.parse(JSON.parse(await readFile(shelf.file, 'utf8')));
      found.push(...staleDesks(shelf.name, history, shelf.keys, shelf.today(now), shelf.ignore));
    } catch (e) {
      found.push(`${shelf.name}: history unreadable (${errorMessage(e)})`);
    }
  }
  console.log(found.length ? found.join('\n') : 'every desk has something recent');
  const output = process.env.GITHUB_OUTPUT;
  if (output && found.length) await appendFile(output, `stale=${found.join('; ')}\n`);
}

if (import.meta.main) await main();
