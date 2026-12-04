import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  apNumber,
  count,
  direction,
  enDayDate,
  enFullDate,
  enMonthDay,
  enRelativeDay,
  enShortDate,
  enWhen,
  listAnd,
  numberWord,
  pctSigned,
  points,
  rangeBoth,
  tempBoth,
  tempC,
  tempF,
} from '../../src/en/format.ts';
import { addDays, beijingDate, utcDate } from '../../src/lib/date.ts';

describe('English dates', () => {
  it('spells dates the American way', () => {
    expect(enMonthDay('2026-12-03')).toBe('December 3');
    expect(enDayDate('2026-12-03')).toBe('Thursday, December 3');
    expect(enFullDate('2026-12-04')).toBe('Friday, December 4, 2026');
    expect(enShortDate('2026-11-28')).toBe('Sat, Nov 28');
    expect(enDayDate('2028-02-29')).toBe('Tuesday, February 29');
  });

  it('labels days relative to today', () => {
    expect(enRelativeDay('2026-12-04', '2026-12-04')).toBe('Today');
    expect(enRelativeDay('2026-12-03', '2026-12-04')).toBe('Yesterday');
    expect(enRelativeDay('2026-12-31', '2027-01-01')).toBe('Yesterday');
    expect(enRelativeDay('2026-11-28', '2026-12-04')).toBe('Sat, Nov 28');
    expect(enRelativeDay('2025-06-07', '2026-12-04')).toBe('June 7, 2025');
    expect(enWhen('2026-12-03', '2026-12-04')).toBe('yesterday');
    expect(enWhen('2026-11-28', '2026-12-01')).toBe('on Saturday');
    expect(enWhen('2026-11-10', '2026-12-01')).toBe('on November 10');
  });

  it('never throws on any real date', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 3650 }), (n) => {
        const d = addDays('2024-01-01', n);
        expect(enFullDate(d)).toMatch(/^[A-Z][a-z]+day, [A-Z][a-z]+ \d{1,2}, \d{4}$/);
        expect(enRelativeDay(d, addDays(d, 1))).toBe('Yesterday');
      }),
    );
  });
});

describe('edition clocks at the two scheduled runs', () => {
  // 22:17 UTC: a new Chinese issue (06:17 in Beijing) and a refresh of the English one.
  const evening = new Date('2026-12-03T22:17:00Z');
  // 06:37 UTC: a new English issue and a refresh of the Chinese one (14:37 in Beijing).
  const morning = new Date('2026-12-04T06:37:00Z');

  it('dates the Chinese issue in Beijing time', () => {
    expect(beijingDate(evening)).toBe('2026-12-04');
    expect(beijingDate(morning)).toBe('2026-12-04');
  });

  it('dates the English issue in UTC', () => {
    expect(utcDate(evening)).toBe('2026-12-03');
    expect(utcDate(morning)).toBe('2026-12-04');
    expect(utcDate(new Date('2026-12-31T23:59:59Z'))).toBe('2026-12-31');
    expect(utcDate(new Date('2027-01-01T00:00:00Z'))).toBe('2027-01-01');
  });
});

describe('English numbers', () => {
  it('formats temperatures in both scales', () => {
    expect(tempC(-5.94)).toBe('−5.9°C');
    expect(tempC(-0.04)).toBe('0.0°C');
    expect(tempF(-5.9)).toBe('21°F');
    expect(tempF(37.9)).toBe('100°F');
    expect(tempBoth(-5.9)).toBe('−5.9°C (21°F)');
    expect(rangeBoth(14.5)).toBe('14.5°C (26°F)');
  });

  it('formats index levels and moves', () => {
    expect(points(7405.98)).toBe('7,405.98');
    expect(points(-1234.5)).toBe('−1,234.50');
    expect(pctSigned(0.0612)).toBe('+0.06%');
    expect(pctSigned(-2.7)).toBe('−2.70%');
    expect(pctSigned(0.004)).toBe('0.00%');
    expect(direction(0.004)).toBe('flat');
    expect(direction(-0.01)).toBe('down');
    expect(count(1042)).toBe('1,042');
    expect(count(Number.NaN)).toBe('0');
  });

  it('writes small numbers as words, newspaper style', () => {
    expect(apNumber(1)).toBe('one');
    expect(apNumber(9)).toBe('nine');
    expect(apNumber(10)).toBe('10');
    expect(apNumber(32)).toBe('32');
    expect(numberWord(12)).toBe('twelve');
    expect(numberWord(13)).toBe('13');
  });

  it('joins lists with an Oxford comma', () => {
    expect(listAnd([])).toBe('');
    expect(listAnd(['Powerball'])).toBe('Powerball');
    expect(listAnd(['Powerball', 'Mega Millions'])).toBe('Powerball and Mega Millions');
    expect(listAnd(['1', '28', '34'])).toBe('1, 28, and 34');
  });
});
