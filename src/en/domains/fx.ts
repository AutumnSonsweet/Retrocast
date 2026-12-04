/**
 * The ECB's euro reference rates, published around 16:00 Frankfurt time on
 * every TARGET business day, read through Frankfurter.
 */
import { type FxData, frankfurterUrl } from '../../domains/fx.ts';
import type { Prophecy, QuoteRow } from '../../domains/types.ts';
import { pick } from '../../lib/seed.ts';
import { direction, enDayDate, enWhen, pctSigned } from '../format.ts';
import { NO_ADVICE_EN, SOURCES_EN } from '../sources.ts';
import { fxTemplatesEn } from '../templates/fx.ts';

export interface EuroRateSpec {
  code: string;
  /** Table name. */
  name: string;
  /** Mid-sentence, after a number: `1.0801 US dollars`. */
  plural: string;
  /** Decimal places the ECB quotes it to. */
  digits: number;
}

export const EURO_RATES: readonly EuroRateSpec[] = [
  { code: 'USD', name: 'US dollar', plural: 'US dollars', digits: 4 },
  { code: 'GBP', name: 'Pound sterling', plural: 'pounds', digits: 5 },
  { code: 'JPY', name: 'Japanese yen', plural: 'yen', digits: 2 },
  { code: 'CHF', name: 'Swiss franc', plural: 'Swiss francs', digits: 4 },
  { code: 'CNY', name: 'Chinese yuan', plural: 'yuan', digits: 4 },
];

export const ECB = 'ECB';

export function ecbUrl(from: string, to: string): string {
  return frankfurterUrl(
    'EUR',
    EURO_RATES.map((r) => r.code),
    from,
    to,
    ECB,
  );
}

/** Percentage change on the previous publication, or null when there is none. */
export function changePct(rate: number, prev: number | null): number | null {
  if (prev === null || !(prev > 0)) return null;
  return Math.round(((rate - prev) / prev) * 1e6) / 1e4;
}

export function euroFacts(spec: EuroRateSpec, rate: number, prev: number | null): string {
  const lead = `the euro was set at ${rate.toFixed(spec.digits)} ${spec.plural}`;
  const pct = changePct(rate, prev);
  if (pct === null) return lead;
  switch (direction(pct)) {
    case 'up':
      return `${lead}, up ${pct.toFixed(2)}% from the day before`;
    case 'down':
      return `${lead}, down ${Math.abs(pct).toFixed(2)}% from the day before`;
    case 'flat':
      return `${lead}, unchanged from the day before`;
  }
}

export const FX_HEADS_EN = ['Currency', 'Per euro', 'Change'] as const;

export function renderFxEn(d: FxData, today: string): Prophecy | null {
  const shown = EURO_RATES.flatMap((spec) => {
    const f = d.rates.find((r) => r.code === spec.code);
    return f ? [{ spec, f }] : [];
  });
  const lead = shown[0];
  if (!lead) return null;
  const lines = pick(
    fxTemplatesEn,
    `${d.targetDate}:fx`,
  )({
    date: enDayDate(d.fixDate),
    facts: euroFacts(lead.spec, lead.f.rate, lead.f.prev),
  });
  const closedNote =
    d.fixDate < d.targetDate
      ? `The ECB published no reference rates ${enWhen(d.targetDate, today)}, so we forecast the previous ones instead. They are just as accurate. `
      : '';
  const rows: QuoteRow[] = shown.map(({ spec, f }) => {
    const pct = changePct(f.rate, f.prev);
    return {
      name: spec.name,
      close: f.rate.toFixed(spec.digits),
      move: pct === null ? '' : pctSigned(pct),
      dir: pct === null ? 'flat' : direction(pct),
      note: null,
    };
  });
  return {
    key: 'fx',
    desk: 'Currency Desk',
    title: 'Euro reference rates',
    eventDate: d.fixDate,
    eventTime: 'at 16:00 CET',
    body: closedNote + lines.body,
    closing: lines.closing,
    exhibit: { kind: 'quotes', rows, heads: FX_HEADS_EN },
    disclaimer: NO_ADVICE_EN,
    sources: [SOURCES_EN.ecb],
  };
}
