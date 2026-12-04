import { describe, expect, it } from 'vitest';
import { STALE_AFTER_DAYS, staleDesks } from '../../scripts/check-fresh.ts';
import type { HistoryOf } from '../../src/data/schema.ts';
import { addDays } from '../../src/lib/date.ts';

const TODAY = '2026-12-10';

function history(
  slots: Record<string, { status: 'ok' | 'stale'; fetchedOn: string }>,
  date = TODAY,
) {
  const filled = Object.fromEntries(Object.entries(slots).map(([k, s]) => [k, { ...s, data: {} }]));
  return {
    version: 1,
    updatedAt: '',
    days: [{ date, generatedAt: '', slots: filled }],
    archived: { days: 0, predictions: 0, since: null },
  } as HistoryOf<unknown>;
}

describe('staleDesks', () => {
  const recent = addDays(TODAY, -(STALE_AFTER_DAYS - 1));
  const old = addDays(TODAY, -STALE_AFTER_DAYS);

  it('says nothing while every source has brought something recent', () => {
    const h = history({
      a: { status: 'ok', fetchedOn: TODAY },
      b: { status: 'stale', fetchedOn: recent },
    });
    expect(staleDesks('zh', h, ['a', 'b'], TODAY)).toEqual([]);
  });
  it('names a desk that has had nothing new for too long, or nothing at all', () => {
    const h = history({ a: { status: 'stale', fetchedOn: old } });
    expect(staleDesks('zh', h, ['a', 'b'], TODAY)).toEqual([
      `zh/a: nothing new since ${old}`,
      'zh/b: no data anywhere in the history',
    ]);
  });
  it('leaves out the desks it is told to', () => {
    const h = history({ a: { status: 'ok', fetchedOn: TODAY } });
    expect(staleDesks('zh', h, ['a', 'b'], TODAY, new Set(['b']))).toEqual([]);
  });
  it('notices when no new issue has been written at all', () => {
    const h = history({ a: { status: 'ok', fetchedOn: old } }, old);
    expect(staleDesks('en', h, ['a'], TODAY)).toEqual([`en: newest issue is ${old}`]);
    expect(staleDesks('en', { ...h, days: [] }, ['a'], TODAY)).toEqual(['en: no issue at all']);
  });
});
