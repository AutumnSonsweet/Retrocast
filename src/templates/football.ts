import type { Template } from './types.ts';

export interface FootballContext {
  date: string;
  /** Number of finished matches on that matchday (local date, which is the UTC date). */
  count: number;
  /** `英超、西甲` */
  leagues: string;
  /** League of the headline match, `英超`. */
  hlLeague: string;
  /** The headline match, `利物浦 2:1 桑德兰`. */
  headline: string;
}

export const footballTemplates: readonly Template<FootballContext>[] = [
  (c) => ({
    body: `本台体育频道预测，当地时间${c.date}，${c.leagues}共进行 ${c.count} 场比赛，其中${c.hlLeague}一场，${c.headline}。全部比分见下。`,
    closing: '比分与本台预测分毫不差。',
  }),
  (c) => ({
    body: `解说员已经看完了比赛，现在开始预测。当地时间${c.date}，${c.leagues}一共 ${c.count} 场，${c.hlLeague}方面，${c.headline}。`,
    closing: '解说员表示，这几场他全都猜对了。',
  }),
  (c) => ({
    body: `终场哨响之后，本台第一时间给出预测：当地时间${c.date}，${c.hlLeague}赛场，${c.headline}。当天${c.leagues}的全部比分如下。`,
    closing: '每一个进球都在本台意料之中。',
  }),
  (c) => ({
    body: `观众朋友们，当地时间${c.date}的 ${c.count} 场比赛，本台在赛后作出了精准预测。焦点战在${c.hlLeague}，${c.headline}。`,
    closing: '本台的预测从不受临场发挥影响。',
  }),
  (c) => ({
    body: `本台足球评论员赛后断言：当地时间${c.date}的${c.hlLeague}，${c.headline}。当天${c.leagues}的 ${c.count} 场比赛，评论员全部言中。`,
    closing: '评论员说，看完再说，总是对的。',
  }),
  (c) => ({
    body: `${c.leagues}赛果预测。当地时间${c.date}，共 ${c.count} 场，${c.hlLeague}一场，${c.headline}，完整赛果见下表。`,
    closing: '没有冷门，至少对本台来说没有。',
  }),
  (c) => ({
    body: `有人赛前猜比分，本台赛后报比分。当地时间${c.date}，${c.hlLeague}，${c.headline}。当天${c.leagues}共 ${c.count} 场，全部如下。`,
    closing: '赛后报比分的准确率是 100%。',
  }),
  (c) => ({
    body: `本台数据组深度分析了比赛录像，预测当地时间${c.date}的${c.hlLeague}，${c.headline}。同日 ${c.count} 场比赛，无一失准。`,
    closing: '深度分析，指的是把录像看完。',
  }),
  (c) => ({
    body: `下面播报本台的足球预测。当地时间${c.date}，${c.leagues}进行了 ${c.count} 场比赛，${c.hlLeague}一场，${c.headline}。`,
    closing: '比赛结果与本台预测完全相同。',
  }),
  (c) => ({
    body: `当地时间${c.date}，${c.hlLeague}，${c.headline}。这场比赛的结果，本台在终场哨响时就已知晓。当天${c.leagues}共 ${c.count} 场。`,
    closing: '本台的消息一向灵通。',
  }),
];

/** One match only: no "其中", no "共 1 场". */
export const singleMatchTemplates: readonly Template<FootballContext>[] = [
  (c) => ({
    body: `本台体育频道预测，当地时间${c.date}，${c.hlLeague}只有一场比赛：${c.headline}。`,
    closing: '比分与本台预测分毫不差。',
  }),
  (c) => ({
    body: `当地时间${c.date}，本台关注的联赛里只踢了一场。${c.hlLeague}，${c.headline}。`,
    closing: '一场比赛，一次命中。',
  }),
  (c) => ({
    body: `解说员看完了当天唯一的一场比赛，现在开始预测：当地时间${c.date}，${c.hlLeague}，${c.headline}。`,
    closing: '解说员表示，他一点都不紧张。',
  }),
  (c) => ({
    body: `终场哨响之后，本台第一时间给出预测：当地时间${c.date}，${c.hlLeague}，${c.headline}。`,
    closing: '这个比分本台早有预料，大约早了几秒。',
  }),
  (c) => ({
    body: `有人赛前猜比分，本台赛后报比分。当地时间${c.date}，${c.hlLeague}，${c.headline}。`,
    closing: '赛后报比分的准确率是 100%。',
  }),
  (c) => ({
    body: `当地时间${c.date}的焦点战，也是唯一的一场：${c.hlLeague}，${c.headline}。`,
    closing: '本台全部说中，虽然只有一场。',
  }),
  (c) => ({
    body: `本台足球评论员赛后断言：当地时间${c.date}的${c.hlLeague}，${c.headline}。`,
    closing: '评论员说，看完再说，总是对的。',
  }),
  (c) => ({
    body: `下面播报本台的足球预测。当地时间${c.date}，${c.hlLeague}，${c.headline}。当天仅此一场。`,
    closing: '比赛结果与本台预测完全相同。',
  }),
];

export interface NoMatchContext {
  date: string;
  leagues: string;
}

export const noMatchTemplates: readonly Template<NoMatchContext>[] = [
  (c) => ({
    body: `当地时间${c.date}，${c.leagues}没有比赛。本台预测：没有比赛。`,
    closing: '这个预测同样准确。',
  }),
  (c) => ({
    body: `本台体育频道预测，当地时间${c.date}，${c.leagues}全部休战。`,
    closing: '事实证明，确实一场都没踢。',
  }),
  (c) => ({
    body: `关于当地时间${c.date}的比赛，本台的预测是：${c.leagues}当天无赛事。`,
    closing: '零场比赛，零次失误。',
  }),
  (c) => ({
    body: `解说员原本准备好了预测，但当地时间${c.date}，${c.leagues}没有安排比赛。`,
    closing: '解说员预测到了这一点。',
  }),
  (c) => ({
    body: `当地时间${c.date}，${c.leagues}休息。本台预测这一天比分全部为空。`,
    closing: '预测正确。',
  }),
  (c) => ({
    body: `本台足球评论员赛后确认，当地时间${c.date}，${c.leagues}一场比赛也没有进行。`,
    closing: '评论员对这个判断很有把握。',
  }),
  (c) => ({
    body: `当地时间${c.date}，${c.leagues}没有比赛。本台没有预测任何比分，因此也没有预测错任何比分。`,
    closing: '准确率依然是 100%。',
  }),
  (c) => ({
    body: `本台足球预测：当地时间${c.date}，${c.leagues}空场。`,
    closing: '空场也是一种结果，本台照样说中。',
  }),
];
