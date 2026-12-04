import type { Template } from '../../templates/types.ts';

export interface LotteryContextEn {
  /**
   * One clause per game, joined with a semicolon:
   * `the Powerball draw on Wednesday, December 2 came up 1, 28, 34, 39, and 44, with a Powerball of 16`
   */
  facts: string;
}

export const lotteryTemplatesEn: readonly Template<LotteryContextEn>[] = [
  (c) => ({
    body: `After careful study of the most recent draws, Retrocast forecasts the following: ${c.facts}.`,
    closing: 'Every number was correct.',
  }),
  (c) => ({
    body: `Retrocast’s lottery desk has completed its forecast of the latest draws: ${c.facts}.`,
    closing: 'We got every ball, once it had been drawn.',
  }),
  (c) => ({
    body: `Retrocast is pleased to announce the winning numbers, now that they have been announced: ${c.facts}.`,
    closing: 'Timing is everything.',
  }),
  (c) => ({
    body: `The lottery forecast, issued after the draw as usual: ${c.facts}.`,
    closing: 'Forecast accuracy: 100%. Forecast usefulness: limited.',
  }),
  (c) => ({
    body: `Our numbers expert looked at the latest draws and called every ball: ${c.facts}.`,
    closing: 'The expert says the results page was a great help.',
  }),
  (c) => ({
    body: `We do not pick numbers before a draw. We pick them after, and we are always right: ${c.facts}.`,
    closing: 'This is the only lottery system we can vouch for.',
  }),
  (c) => ({
    body: `Retrocast’s latest lottery forecast, checked against the official results: ${c.facts}.`,
    closing: 'They match.',
  }),
  (c) => ({
    body: `Some people study past draws looking for a pattern. We just read them out: ${c.facts}.`,
    closing: 'No pattern found. All numbers correct.',
  }),
  (c) => ({
    body: `The balls have dropped, so Retrocast can now confirm its forecast: ${c.facts}.`,
    closing: 'Confirmed.',
  }),
  (c) => ({
    body: `Our forecast for the latest draws, delivered with complete confidence: ${c.facts}.`,
    closing: 'Confidence is easy when it has already happened.',
  }),
];
