import type { Template } from './types.ts';

export interface FxContext {
  /** `12 月 4 日` */
  date: string;
  /** `人民币对美元中间价报 6.7050，较上一交易日调升 2 个基点` */
  facts: string;
}

export const fxTemplates: readonly Template<FxContext>[] = [
  (c) => ({
    body: `本台外汇分析师经过缜密推演，预测：${c.date}，${c.facts}。`,
    closing: '中国外汇交易中心公布的数字，与本台预测分毫不差。',
  }),
  (c) => ({
    body: `本台在 9:15 之后第一时间给出判断：${c.date}，${c.facts}。`,
    closing: '判断给得晚一点，准确率就高一点。',
  }),
  (c) => ({
    body: `关于${c.date}的人民币汇率，本台早有定论：${c.facts}。`,
    closing: '定论形成于中间价公布之后。',
  }),
  (c) => ({
    body: `下面是本台的汇率预测。${c.date}，${c.facts}。`,
    closing: '这份预测没有误差，只有时差。',
  }),
  (c) => ({
    body: `本台汇率模型只有一个输入，就是中间价本身。模型输出：${c.date}，${c.facts}。`,
    closing: '输入和输出完全一致，模型非常稳定。',
  }),
  (c) => ({
    body: `外汇市场的事，本台向来等它发生了再说。${c.date}，${c.facts}。`,
    closing: '所以从来没有说错过。',
  }),
  (c) => ({
    body: `本台汇率观察员盯了一整天，最后确认：${c.date}，${c.facts}。`,
    closing: '他表示，其实 9:15 就已经看出来了。',
  }),
  (c) => ({
    body: `据本台预测，${c.date}，${c.facts}。中国外汇交易中心随后公布的数字也是这样。`,
    closing: '感谢官方的配合。',
  }),
  (c) => ({
    body: `有观众问本台，人民币是涨还是跌。本台的回答很明确：${c.date}，${c.facts}。`,
    closing: '问的是明天，答的是昨天，但答得很准。',
  }),
  (c) => ({
    body: `不看美元指数，不看外贸数据，只看结果。${c.date}，${c.facts}。`,
    closing: '结果与本台预测一致。',
  }),
];
