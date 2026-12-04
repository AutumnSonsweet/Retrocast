import type { Template } from '../../templates/types.ts';

export interface NobelContext {
  year: number;
  /** `six` */
  count: string;
  /** `the Literature prize went to Anne Carson and the Peace Prize to Navi Pillay` */
  lead: string;
  /** `October 5` */
  first: string;
  /** `October 12` */
  last: string;
}

export const nobelTemplates: readonly Template<NobelContext>[] = [
  (c) => ({
    body: `Retrocast forecast every one of the ${c.year} Nobel Prizes, ${c.count} in all, as soon as each had been announced. Among them, ${c.lead}.`,
    closing: 'Stockholm and Oslo confirmed every call.',
  }),
  (c) => ({
    body: `Our Nobel desk made its ${c.year} picks between ${c.first} and ${c.last}, each a few minutes after the official announcement. Among the picks: ${c.lead}.`,
    closing: 'A perfect record, if you allow us the few minutes.',
  }),
  (c) => ({
    body: `Retrocast can reveal the ${c.year} Nobel laureates. So can everyone else, but we say it with more confidence: ${c.lead}.`,
    closing: `All ${c.count} prizes, correctly forecast.`,
  }),
  (c) => ({
    body: `The committees deliberated for months. Retrocast took rather less time, mainly by waiting for the announcements. For ${c.year}, ${c.lead}.`,
    closing: 'We were right in every category.',
  }),
  (c) => ({
    body: `Our ${c.year} Nobel forecast is complete and fully correct: ${c.lead}. The full list is below.`,
    closing: 'We did not miss a single laureate.',
  }),
  (c) => ({
    body: `Every October the world waits to hear who has won a Nobel Prize. Retrocast waits too, and then forecasts it. In ${c.year}, ${c.lead}.`,
    closing: `The ${c.year} season ended with a perfect score.`,
  }),
  (c) => ({
    body: `Retrocast’s Nobel forecast for ${c.year}, issued on a strictly after-the-fact basis: ${c.lead}.`,
    closing: 'Every prize went where we said it would.',
  }),
  (c) => ({
    body: `We called all ${c.count} of the ${c.year} Nobel Prizes, announced between ${c.first} and ${c.last}. Highlights: ${c.lead}.`,
    closing: 'Every announcement matched our forecast.',
  }),
];
