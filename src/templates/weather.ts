import type { Template } from './types.ts';

export interface CityWeatherContext {
  /** `12 月 3 日` */
  date: string;
  place: string;
  /** `晴`, `小雨` … */
  sky: string;
  min: string;
  max: string;
  /** `西北风 3 级` */
  wind: string;
  /** Either empty or `，降水 2.4 毫米` (leading comma included). */
  rain: string;
}

export const cityWeatherTemplates: readonly Template<CityWeatherContext>[] = [
  (c) => ({
    body: `经对大气环流的回溯分析，本台以 100% 的置信度预测：${c.date}，${c.place}${c.sky}，最低 ${c.min}，最高 ${c.max}，${c.wind}${c.rain}。`,
    closing: '事实证明，我们又说对了。',
  }),
  (c) => ({
    body: `本台气象组连夜会商，一致认为：${c.date}的${c.place}以${c.sky}为主，气温 ${c.min} 至 ${c.max}，${c.wind}${c.rain}。`,
    closing: '该预报已于当天全部兑现。',
  }),
  (c) => ({
    body: `下面播报一条迟到但准确的天气预报。${c.date}，${c.place}，${c.sky}，${c.min} 到 ${c.max}，${c.wind}${c.rain}。`,
    closing: '迟到不要紧，准就行。',
  }),
  (c) => ({
    body: `根据本台独有的“已经发生”模型，${c.date}${c.place}的天气是：${c.sky}，最高 ${c.max}，最低 ${c.min}，${c.wind}${c.rain}。`,
    closing: '模型命中率继续保持 100%。',
  }),
  (c) => ({
    body: `本台提醒您：${c.date}，${c.place}${c.sky}，最低气温 ${c.min}，最高气温 ${c.max}，${c.wind}${c.rain}。现在添衣已经来不及了。`,
    closing: '但预报是准的。',
  }),
  (c) => ({
    body: `关于${c.date}${c.place}的天气，本台的判断从未动摇：${c.sky}，${c.min} 至 ${c.max}，${c.wind}${c.rain}。`,
    closing: '事后看来，判断完全正确。',
  }),
  (c) => ({
    body: `本台首席预报员仔细回看了那一天的天空，郑重宣布：${c.date}，${c.place}${c.sky}，气温介于 ${c.min} 与 ${c.max} 之间，${c.wind}${c.rain}。`,
    closing: '首席预报员表示，这并不难。',
  }),
  (c) => ({
    body: `预报时效：负一天。预报地点：${c.place}。预报内容：${c.date}${c.sky}，最低 ${c.min}，最高 ${c.max}，${c.wind}${c.rain}。`,
    closing: '预报准确率：100%。',
  }),
  (c) => ({
    body: `不看云图，不算数值模式，本台直接告诉您：${c.date}，${c.place}${c.sky}，${c.min} 到 ${c.max}，${c.wind}${c.rain}。`,
    closing: '本台对这条预报负全部责任。',
  }),
  (c) => ({
    body: `以下预报经事实核验无误。${c.date}，${c.place}，天气${c.sky}，最低 ${c.min}，最高 ${c.max}，${c.wind}${c.rain}。`,
    closing: '核验人：时间。',
  }),
];

export interface NationalWeatherContext {
  date: string;
  count: number;
  cold: string;
  coldMin: string;
  hot: string;
  hotMax: string;
  wide: string;
  wideRange: string;
}

export const nationalWeatherTemplates: readonly Template<NationalWeatherContext>[] = [
  (c) => ({
    body: `本台对全国 ${c.count} 个主要城市的回溯预报显示：${c.date}，最冷的是${c.cold}，最低 ${c.coldMin}；最热的是${c.hot}，最高 ${c.hotMax}；昼夜温差最大的是${c.wide}，相差 ${c.wideRange}。`,
    closing: '以上预报，全部命中。',
  }),
  (c) => ({
    body: `${c.date}全国天气预报如下。${c.hot}以 ${c.hotMax} 拿下全国最高温，${c.cold}以 ${c.coldMin} 守住全国最低温，${c.wide}一天之内温差 ${c.wideRange}。`,
    closing: '本台在事后第一时间完成了预报。',
  }),
  (c) => ({
    body: `气象组报告：${c.date}，${c.count} 城之中，${c.cold}最冷，${c.coldMin}；${c.hot}最热，${c.hotMax}；${c.wide}早晚温差最大，${c.wideRange}。`,
    closing: '预报与实况完全一致，原因不便透露。',
  }),
  (c) => ({
    body: `如果${c.date}您在${c.cold}，您经历了全国主要城市里最低的 ${c.coldMin}；如果您在${c.hot}，则是最高的 ${c.hotMax}。${c.wide}的居民一天之内经历了 ${c.wideRange} 的温差。`,
    closing: '这些，本台早就知道了。',
  }),
  (c) => ({
    body: `本台预报：${c.date}，全国主要城市的最高气温出现在${c.hot}，为 ${c.hotMax}；最低气温出现在${c.cold}，为 ${c.coldMin}。`,
    closing: '预报发布时间：事后。准确率：100%。',
  }),
  (c) => ({
    body: `下面是${c.date}的全国天气预报。最热，${c.hot}，${c.hotMax}。最冷，${c.cold}，${c.coldMin}。温差最大，${c.wide}，${c.wideRange}。`,
    closing: '无需更正。',
  }),
  (c) => ({
    body: `本台曾经预言，${c.date}全国最低气温将出现在${c.cold}。事实正是如此：${c.coldMin}。同一天，最高气温出现在${c.hot}，${c.hotMax}。`,
    closing: '本台再次言中。',
  }),
  (c) => ({
    body: `很多机构预报明天，本台只预报昨天。${c.date}，${c.count} 个主要城市中，${c.hot}最热，${c.hotMax}；${c.cold}最冷，${c.coldMin}；${c.wide}温差最大，${c.wideRange}。`,
    closing: '这就是本台从未失手的原因。',
  }),
  (c) => ({
    body: `全国天气回溯预报，现在开始。${c.date}，冷在${c.cold}，${c.coldMin}；热在${c.hot}，${c.hotMax}；温差最大在${c.wide}，${c.wideRange}。`,
    closing: '回溯预报结束，结果与实况一致。',
  }),
  (c) => ({
    body: `本台事后分析认为，${c.date}全国主要城市的气温落在 ${c.coldMin} 到 ${c.hotMax} 之间，两端分别是${c.cold}和${c.hot}；${c.wide}昼夜温差最大，${c.wideRange}。`,
    closing: '分析结论已经过实况验证。',
  }),
];
