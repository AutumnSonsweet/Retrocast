import type { Template } from './types.ts';

export interface MarketContext {
  /** `12 月 3 日` */
  date: string;
  /** `上证指数收于 3664.02 点，下跌 0.10%；沪深 300 收于 4059.93 点，下跌 0.40%` */
  facts: string;
  /** `普涨` / `齐跌` / `涨跌互现` / `走平` */
  trend: string;
}

export const marketTemplates: readonly Template<MarketContext>[] = [
  (c) => ({
    body: `经过对多空力量的缜密推演，本台预测：${c.date}收盘，${c.facts}。`,
    closing: '事实证明，我们又说对了。',
  }),
  (c) => ({
    body: `本台财经评论员在收盘之后果断给出判断：${c.date}，${c.facts}。`,
    closing: '评论员表示，这个判断他有十足把握。',
  }),
  (c) => ({
    body: `下面是本台的盘后预测。${c.date}，${c.facts}。`,
    closing: '盘后预测的好处是，从来不用修正。',
  }),
  (c) => ({
    body: `本台认为，${c.date}的市场没有超出预期，至少没有超出本台在收盘后形成的预期：${c.facts}。`,
    closing: '预期与结果完全吻合。',
  }),
  (c) => ({
    body: `关于${c.date}的大盘，本台的观点一以贯之：${c.facts}。`,
    closing: '收盘价可以作证。',
  }),
  (c) => ({
    body: `本台在 15:00 之后第一时间完成预测：${c.date}，主要指数${c.trend}，${c.facts}。`,
    closing: '预测已应验，请放心。',
  }),
  (c) => ({
    body: `不谈估值，不谈情绪，只谈结果。${c.date}，${c.facts}。`,
    closing: '结果和本台预测的一模一样。',
  }),
  (c) => ({
    body: `本台模型基于全部已收盘数据，给出如下预测：${c.date}，${c.facts}。`,
    closing: '模型回测准确率 100%，实盘准确率也是 100%。',
  }),
  (c) => ({
    body: `有观众来信，问${c.date}大盘怎么走。本台的回答是：${c.facts}。`,
    closing: '观众回信说，答得很准。',
  }),
  (c) => ({
    body: `本台不预测明天，因为明天还没有发生。本台预测${c.date}：${c.facts}。`,
    closing: '已全部应验。',
  }),
];
