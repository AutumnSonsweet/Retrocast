import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  addDays,
  beijingDate,
  cnFullDate,
  cnMonthDay,
  cnWeekday,
  compactDate,
  diffDays,
  isIsoDate,
  normalizeDate,
  relativeDay,
  utcDate,
  utcDateOfTimestamp,
} from '../../src/lib/date.ts';

describe('beijingDate around Beijing midnight', () => {
  it('is still the previous day one second before 16:00 UTC', () => {
    expect(beijingDate(new Date('2026-12-03T15:59:59Z'))).toBe('2026-12-03');
  });
  it('turns over exactly at 16:00 UTC', () => {
    expect(beijingDate(new Date('2026-12-03T16:00:00Z'))).toBe('2026-12-04');
  });
  it('crosses a month boundary', () => {
    expect(beijingDate(new Date('2026-11-30T16:30:00Z'))).toBe('2026-12-01');
  });
  it('crosses a year boundary', () => {
    expect(beijingDate(new Date('2026-12-31T16:00:00Z'))).toBe('2027-01-01');
    expect(beijingDate(new Date('2026-12-31T15:59:59.999Z'))).toBe('2026-12-31');
  });
  it('handles leap day', () => {
    expect(beijingDate(new Date('2028-02-28T16:00:00Z'))).toBe('2028-02-29');
    expect(beijingDate(new Date('2028-02-29T16:00:00Z'))).toBe('2028-03-01');
  });
  it('matches Intl for any instant (no DST in China)', () => {
    const fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    fc.assert(
      fc.property(fc.integer({ min: Date.UTC(1995, 0, 1), max: Date.UTC(2060, 0, 1) }), (t) => {
        const d = new Date(t);
        expect(beijingDate(d)).toBe(fmt.format(d));
      }),
    );
  });
  it('the morning run at 22:17 UTC is already the next Beijing day', () => {
    const issue = beijingDate(new Date('2026-12-03T22:17:00Z'));
    expect(issue).toBe('2026-12-04');
    expect(addDays(issue, -1)).toBe('2026-12-03');
  });
  it('the 06:37 UTC pass rebuilds the same Beijing issue', () => {
    expect(beijingDate(new Date('2026-12-04T06:37:00Z'))).toBe('2026-12-04');
  });
});

describe('utcDate (global edition)', () => {
  it('turns over at midnight UTC', () => {
    expect(utcDate(new Date('2026-12-03T23:59:59.999Z'))).toBe('2026-12-03');
    expect(utcDate(new Date('2026-12-04T00:00:00Z'))).toBe('2026-12-04');
  });
  it('the 06:37 UTC run predicts the UTC day before', () => {
    const issue = utcDate(new Date('2026-12-04T06:37:00Z'));
    expect(issue).toBe('2026-12-04');
    expect(addDays(issue, -1)).toBe('2026-12-03');
  });
  it('the 22:17 UTC run rebuilds the same global issue', () => {
    expect(utcDate(new Date('2026-12-04T22:17:00Z'))).toBe('2026-12-04');
  });
  it('crosses a year boundary', () => {
    expect(utcDate(new Date('2026-12-31T23:59:59Z'))).toBe('2026-12-31');
    expect(utcDate(new Date('2027-01-01T00:00:00Z'))).toBe('2027-01-01');
  });
  it('dates timestamps with or without a zone', () => {
    expect(utcDateOfTimestamp('2026-12-03T20:00:00')).toBe('2026-12-03');
    expect(utcDateOfTimestamp('2026-12-04T01:30:00+08:00')).toBe('2026-12-03');
    expect(utcDateOfTimestamp('soon')).toBeNull();
  });
});

describe('date arithmetic', () => {
  it('adds days across months, years and leap years', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
  it('diffDays is the inverse of addDays', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: Date.UTC(2000, 0, 1), max: Date.UTC(2050, 0, 1) }),
        fc.integer({ min: -800, max: 800 }),
        (t, n) => {
          const start = new Date(t).toISOString().slice(0, 10);
          expect(diffDays(start, addDays(start, n))).toBe(n);
        },
      ),
    );
  });
  it('rejects impossible dates', () => {
    expect(isIsoDate('2026-02-29')).toBe(false);
    expect(isIsoDate('2028-02-29')).toBe(true);
    expect(isIsoDate('2026-13-01')).toBe(false);
    expect(isIsoDate('2026-1-1')).toBe(false);
    expect(isIsoDate(20261203)).toBe(false);
    expect(() => addDays('nope', 1)).toThrow(RangeError);
  });
  it('normalizes compact and ISO forms', () => {
    expect(normalizeDate('20261203')).toBe('2026-12-03');
    expect(normalizeDate(20261203)).toBe('2026-12-03');
    expect(normalizeDate('2026-12-03(四)')).toBe('2026-12-03');
    expect(normalizeDate('20260230')).toBeNull();
    expect(compactDate('2026-12-03')).toBe('20261203');
  });
});

describe('Chinese labels', () => {
  it('formats dates with spaces like the copy', () => {
    expect(cnMonthDay('2026-12-03')).toBe('12 月 3 日');
    expect(cnFullDate('2026-06-07')).toBe('2026 年 6 月 7 日');
    expect(cnWeekday('2026-12-03')).toBe('星期四');
    expect(cnWeekday('2026-12-06')).toBe('星期日');
  });
  it('labels relative days from the reader’s date', () => {
    expect(relativeDay('2026-12-04', '2026-12-04')).toBe('今天');
    expect(relativeDay('2026-12-03', '2026-12-04')).toBe('昨天');
    expect(relativeDay('2026-12-02', '2026-12-04')).toBe('前天');
    expect(relativeDay('2026-12-01', '2026-12-04')).toBe('12 月 1 日');
    expect(relativeDay('2026-12-31', '2027-01-01')).toBe('昨天');
  });
});
