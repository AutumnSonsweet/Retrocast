import type { Template } from './types.ts';

export interface FestivalContext {
  /** `9 月 25 日` */
  date: string;
  /** `中秋节` */
  name: string;
  /** `八月十五` */
  lunar: string;
}

/** Every line has to read right for 除夕 (腊月廿九 or 三十) as much as for 中秋节. */
export const festivalTemplates: readonly Template<FestivalContext>[] = [
  (c) => ({
    body: `本台历法组经过精密推算，预测：${c.date}是农历${c.lunar}，${c.name}。`,
    closing: '经核实，确实是。',
  }),
  (c) => ({
    body: `${c.name}在哪一天，每年都不一样，很难预测。本台的办法是等它过完再说：${c.date}，农历${c.lunar}。`,
    closing: '准确率 100%。',
  }),
  (c) => ({
    body: `本台郑重预告：${c.date}是${c.name}。`,
    closing: '预告的唯一缺点，是晚了一天。',
  }),
  (c) => ({
    body: `据本台历法组观测，农历${c.lunar}准时落在了${c.date}，这一天是${c.name}。`,
    closing: '观测结果与日历完全一致。',
  }),
  (c) => ({
    body: `本台预测，今年的${c.name}在${c.date}，农历${c.lunar}。`,
    closing: '这条预测一发布就应验了。',
  }),
  (c) => ({
    body: `本台节令预报：${c.date}，${c.name}。`,
    closing: '本预报不设误差范围。',
  }),
  (c) => ({
    body: `本台从不提前预告节日，以免说错。${c.date}，农历${c.lunar}，确实是${c.name}。`,
    closing: '所以从来没有说错过。',
  }),
  (c) => ({
    body: `关于${c.name}在哪一天，本台的结论是：${c.date}，农历${c.lunar}。`,
    closing: '结论形成于节日之后。',
  }),
  (c) => ({
    body: `本台推算节日只用一个方法：先过节，再推算。推算结果：${c.name}是${c.date}。`,
    closing: '方法虽笨，从未失手。',
  }),
  (c) => ({
    body: `${c.name}已经过去。本台在第一时间作出预测：它是${c.date}，农历${c.lunar}。`,
    closing: '第一时间，指的是第二天。',
  }),
];
