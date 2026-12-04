import type { Template } from './types.ts';

export interface LotteryContext {
  date: string;
  issue: string;
  /** `02 08 15 16 23 32` */
  red: string;
  blue: string;
  /** `一等奖开出 15 注。` or `一等奖无人中出。` or empty. */
  prize: string;
}

export const lotteryTemplates: readonly Template<LotteryContext>[] = [
  (c) => ({
    body: `本台预测：双色球第 ${c.issue} 期开奖号码为红球 ${c.red}，蓝球 ${c.blue}。${c.prize}`,
    closing: '开奖结果与本台预测完全一致。',
  }),
  (c) => ({
    body: `${c.date}晚，双色球第 ${c.issue} 期开奖。本台在开奖之后，准确预测出了全部号码：红球 ${c.red}，蓝球 ${c.blue}。`,
    closing: '本台不提供下一期号码，因为下一期还没开。',
  }),
  (c) => ({
    body: `关于双色球第 ${c.issue} 期，本台的预测是：红球 ${c.red}，蓝球 ${c.blue}。${c.prize}`,
    closing: '七个号码，一个没错。',
  }),
  (c) => ({
    body: `开奖直播间消息，${c.date}双色球第 ${c.issue} 期：红球 ${c.red}，蓝球 ${c.blue}。本台对此毫不意外。`,
    closing: '因为本台看过结果了。',
  }),
  (c) => ({
    body: `本台号码分析师经过严密推算，确认双色球第 ${c.issue} 期的号码是红球 ${c.red}，蓝球 ${c.blue}。${c.prize}`,
    closing: '推算方法：看开奖公告。',
  }),
  (c) => ({
    body: `${c.date}，双色球第 ${c.issue} 期摇出红球 ${c.red}，蓝球 ${c.blue}。本台的预测与摇奖机完全同步。`,
    closing: '准确地说，比摇奖机晚一点。',
  }),
  (c) => ({
    body: `下面公布本台对双色球第 ${c.issue} 期的预测结果：红球 ${c.red}，蓝球 ${c.blue}。${c.prize}`,
    closing: '预测结果与开奖结果一致，这是本台的一贯水准。',
  }),
  (c) => ({
    body: `很多人想在开奖前知道号码，本台选择在开奖后知道。双色球第 ${c.issue} 期：红球 ${c.red}，蓝球 ${c.blue}。`,
    closing: '这样做的准确率是 100%。',
  }),
  (c) => ({
    body: `本台郑重预测，${c.date}开奖的双色球第 ${c.issue} 期，红球为 ${c.red}，蓝球为 ${c.blue}。`,
    closing: '公证人员确认无误。',
  }),
  (c) => ({
    body: `双色球第 ${c.issue} 期，本台押中了全部七个号码：红球 ${c.red}，蓝球 ${c.blue}。${c.prize}`,
    closing: '押中时间：开奖之后。',
  }),
];
