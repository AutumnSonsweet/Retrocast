import type { Template } from './types.ts';

export interface StocksContext {
  date: string;
  /** Number of limit-up stocks. */
  total: number;
  /** `连板最高的是常山北明，6 连板` or `当天涨停的全部是首板`. */
  leader: string;
  /** `常山北明、保利联合、北化股份` */
  names: string;
}

export const stocksTemplates: readonly Template<StocksContext>[] = [
  (c) => ({
    body: `本台经过盘后深入研究，预测${c.date} A 股共有 ${c.total} 只股票涨停，${c.leader}。`,
    closing: '研究成果已于收盘时兑现。',
  }),
  (c) => ({
    body: `${c.date}涨停榜预测如下：涨停 ${c.total} 只，${c.leader}，名单中包括${c.names}。`,
    closing: '一只不多，一只不少。',
  }),
  (c) => ({
    body: `本台财经频道从不荐股，只复述涨停。${c.date}，涨停 ${c.total} 只，${c.leader}。`,
    closing: '复述准确率 100%。',
  }),
  (c) => ({
    body: `盘后快讯：本台在收盘后预测的 ${c.total} 只涨停股，${c.date}全部涨停。${c.leader}。`,
    closing: '无一落空。',
  }),
  (c) => ({
    body: `如果您在${c.date}收盘后问本台哪些股票会涨停，本台会回答：${c.names}等 ${c.total} 只。${c.leader}。`,
    closing: '本台说到做到。',
  }),
  (c) => ({
    body: `本台对${c.date}涨停名单的预测与交易所数据完全一致：共 ${c.total} 只，${c.leader}。`,
    closing: '这种一致性来自先看答案。',
  }),
  (c) => ({
    body: `涨停预测栏目，今天只公布答案。${c.date}，${c.total} 只股票涨停，${c.leader}，名单包括${c.names}。`,
    closing: '答案即预测。',
  }),
  (c) => ({
    body: `${c.date}的涨停股，本台一只都没有漏掉：共 ${c.total} 只，${c.leader}。`,
    closing: '漏掉才奇怪。',
  }),
  (c) => ({
    body: `本台盘后选股模型运行完毕。模型选出的${c.names}等 ${c.total} 只股票，${c.date}全部涨停，${c.leader}。`,
    closing: '模型的秘诀是在收盘以后运行。',
  }),
  (c) => ({
    body: `据本台事后掌握的情况，${c.date}共有 ${c.total} 只股票封住涨停，${c.leader}。`,
    closing: '情况属实。',
  }),
];
