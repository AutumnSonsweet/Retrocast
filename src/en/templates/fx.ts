import type { Template } from '../../templates/types.ts';

export interface FxContextEn {
  /** `Friday, December 4` */
  date: string;
  /** `the euro was set at 1.0801 US dollars, down 0.24% from the day before` */
  facts: string;
}

export const fxTemplatesEn: readonly Template<FxContextEn>[] = [
  (c) => ({
    body: `After a rigorous analysis of the reference rates, Retrocast forecasts the following for ${c.date}: ${c.facts}.`,
    closing: 'The European Central Bank later published exactly the same figure.',
  }),
  (c) => ({
    body: `Our currency desk waited for 16:00 Frankfurt time, then made its call for ${c.date}: ${c.facts}.`,
    closing: 'Waiting a little longer is how we stay accurate.',
  }),
  (c) => ({
    body: `This is Retrocast’s exchange rate forecast. On ${c.date}, ${c.facts}.`,
    closing: 'There is no margin of error, only a time lag.',
  }),
  (c) => ({
    body: `Our currency model has a single input, which is the reference rate itself. Its output for ${c.date}: ${c.facts}.`,
    closing: 'Input and output agree perfectly. The model is very stable.',
  }),
  (c) => ({
    body: `Retrocast never comments on currencies until they have finished moving. On ${c.date}, ${c.facts}.`,
    closing: 'That is why we have never been wrong about one.',
  }),
  (c) => ({
    body: `No talk of interest rates, trade figures or central bank speeches. Just the result. On ${c.date}, ${c.facts}.`,
    closing: 'The result matched our forecast to the last decimal place.',
  }),
  (c) => ({
    body: `Our currency correspondent watched the rates all day and can now confirm: on ${c.date}, ${c.facts}.`,
    closing: 'She says she knew it at 16:00.',
  }),
  (c) => ({
    body: `According to Retrocast, on ${c.date}, ${c.facts}. The ECB has since confirmed this.`,
    closing: 'We thank the bank for its cooperation.',
  }),
  (c) => ({
    body: `A viewer asked whether the euro was going up or down. Our answer was clear: on ${c.date}, ${c.facts}.`,
    closing: 'The question was about tomorrow. The answer was about yesterday. It was correct.',
  }),
  (c) => ({
    body: `Once the reference rates were out, Retrocast could finally reveal its forecast for ${c.date}: ${c.facts}.`,
    closing: 'It was right. It was always going to be right.',
  }),
];
