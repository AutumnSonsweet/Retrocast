import type { Template } from '../../templates/types.ts';

export interface MarketsContext {
  /** `Thursday, December 3` */
  date: string;
  /** `the S&P 500 closed at 7,405.98, up 0.06%` */
  lead: string;
  /** Either empty or a whole sentence with a leading space: ` Elsewhere, the Nikkei 225 …` */
  elsewhere: string;
}

export const marketsTemplates: readonly Template<MarketsContext>[] = [
  (c) => ({
    body: `After a rigorous analysis of the closing prices, Retrocast forecasts the following for ${c.date}: ${c.lead}.${c.elsewhere}`,
    closing: 'The forecast has been checked against the close and found to be correct.',
  }),
  (c) => ({
    body: `Our markets commentator, speaking after the closing bell, made the following call for ${c.date}: ${c.lead}.${c.elsewhere}`,
    closing: 'He says he was confident throughout.',
  }),
  (c) => ({
    body: `This is Retrocast’s after-hours forecast. On ${c.date}, ${c.lead}.${c.elsewhere}`,
    closing: 'The beauty of an after-hours forecast is that it never needs revising.',
  }),
  (c) => ({
    body: `Retrocast believes ${c.date} went broadly as expected, at least as expected by us after the close: ${c.lead}.${c.elsewhere}`,
    closing: 'Expectations and results are in perfect agreement.',
  }),
  (c) => ({
    body: `Our view on ${c.date} has been consistent from the start, the start being the closing bell: ${c.lead}.${c.elsewhere}`,
    closing: 'The closing prices will back us up.',
  }),
  (c) => ({
    body: `No talk of valuations, sentiment or central banks. Just the result. On ${c.date}, ${c.lead}.${c.elsewhere}`,
    closing: 'The result was exactly what we forecast.',
  }),
  (c) => ({
    body: `Our model, trained on every closing price available, makes the following forecast for ${c.date}: ${c.lead}.${c.elsewhere}`,
    closing: 'Backtested accuracy: 100%. Live accuracy: also 100%.',
  }),
  (c) => ({
    body: `A viewer wrote in to ask how the markets would do on ${c.date}. Our answer: ${c.lead}.${c.elsewhere}`,
    closing: 'The viewer wrote back to say we were right.',
  }),
  (c) => ({
    body: `Retrocast does not forecast tomorrow’s markets, because tomorrow has not happened yet. We forecast ${c.date}: ${c.lead}.${c.elsewhere}`,
    closing: 'Every word of it came true.',
  }),
  (c) => ({
    body: `The closing bell has rung, so Retrocast can now reveal its forecast for ${c.date}: ${c.lead}.${c.elsewhere}`,
    closing: 'It was right. It was always going to be right.',
  }),
];
