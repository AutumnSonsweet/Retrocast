import { describe, expect, it } from 'vitest';
import { festivalTemplates } from '../../src/templates/festival.ts';
import {
  footballTemplates,
  noMatchTemplates,
  singleMatchTemplates,
} from '../../src/templates/football.ts';
import { fxTemplates } from '../../src/templates/fx.ts';
import { gaokaoTemplates } from '../../src/templates/gaokao.ts';
import { lotteryTemplates } from '../../src/templates/lottery.ts';
import { marketTemplates } from '../../src/templates/market.ts';
import { stocksTemplates } from '../../src/templates/stocks.ts';
import type { Lines, Template } from '../../src/templates/types.ts';
import { cityWeatherTemplates, nationalWeatherTemplates } from '../../src/templates/weather.ts';

const sets: Record<
  string,
  { list: readonly Template<never>[]; render: (t: Template<never>) => Lines }
> = {
  cityWeather: {
    list: cityWeatherTemplates,
    render: (t) =>
      (t as Template<Parameters<(typeof cityWeatherTemplates)[number]>[0]>)({
        date: '12 月 3 日',
        place: '北京',
        sky: '晴',
        min: '−4.1℃',
        max: '6.2℃',
        wind: '西北风 3 级',
        rain: '',
      }),
  },
  nationalWeather: {
    list: nationalWeatherTemplates,
    render: (t) =>
      (t as Template<Parameters<(typeof nationalWeatherTemplates)[number]>[0]>)({
        date: '12 月 3 日',
        count: 32,
        cold: '哈尔滨',
        coldMin: '−10.2℃',
        hot: '深圳',
        hotMax: '30.9℃',
        wide: '昆明',
        wideRange: '14.7℃',
      }),
  },
  market: {
    list: marketTemplates,
    render: (t) =>
      (t as Template<Parameters<(typeof marketTemplates)[number]>[0]>)({
        date: '12 月 3 日',
        facts: '上证指数收于 3664.02 点，下跌 0.10%；沪深 300 收于 4059.93 点，下跌 0.40%',
        trend: '齐跌',
      }),
  },
  fx: {
    list: fxTemplates,
    render: (t) =>
      (t as Template<Parameters<(typeof fxTemplates)[number]>[0]>)({
        date: '12 月 3 日',
        facts: '人民币对美元中间价报 6.7052，较上一交易日调升 27 个基点',
      }),
  },
  stocks: {
    list: stocksTemplates,
    render: (t) =>
      (t as Template<Parameters<(typeof stocksTemplates)[number]>[0]>)({
        date: '12 月 3 日',
        total: 88,
        leader: '连板最高的是常山北明，6 连板',
        names: '常山北明、红太阳、嘉环科技',
      }),
  },
  lottery: {
    list: lotteryTemplates,
    render: (t) =>
      (t as Template<Parameters<(typeof lotteryTemplates)[number]>[0]>)({
        date: '12 月 3 日',
        issue: '2026139',
        red: '02 08 15 16 23 32',
        blue: '03',
        prize: '一等奖开出 15 注。',
      }),
  },
  football: {
    list: footballTemplates,
    render: (t) =>
      (t as Template<Parameters<(typeof footballTemplates)[number]>[0]>)({
        date: '12 月 3 日',
        count: 10,
        leagues: '英超、西甲',
        hlLeague: '英超',
        headline: '切尔西 2:1 水晶宫',
      }),
  },
  singleMatch: {
    list: singleMatchTemplates,
    render: (t) =>
      (t as Template<Parameters<(typeof singleMatchTemplates)[number]>[0]>)({
        date: '12 月 2 日',
        count: 1,
        leagues: '英超',
        hlLeague: '英超',
        headline: '考文垂 2:0 伊普斯维奇',
      }),
  },
  noMatch: {
    list: noMatchTemplates,
    render: (t) =>
      (t as Template<Parameters<(typeof noMatchTemplates)[number]>[0]>)({
        date: '12 月 1 日',
        leagues: '本台关注的几大联赛',
      }),
  },
  // 除夕 is the hardest case: no 节 in its name, and its day moves between 廿九 and 三十.
  festival: {
    list: festivalTemplates,
    render: (t) =>
      (t as Template<Parameters<(typeof festivalTemplates)[number]>[0]>)({
        date: '2 月 5 日',
        name: '除夕',
        lunar: '腊月廿九',
      }),
  },
  gaokao: {
    list: gaokaoTemplates,
    render: (t) =>
      (t as Template<Parameters<(typeof gaokaoTemplates)[number]>[0]>)({
        year: 2026,
        paper: '全国Ⅰ卷',
        examDate: '2026 年 6 月 7 日',
        quote: '在你的成长过程中，你对哪一个词语的理解发生了变化？',
      }),
  },
};

const BANNED = /赋能|一站式|全方位|助力|✨|欢迎使用|undefined|NaN|null|\$\{/u;
const EMOJI = /\p{Extended_Pictographic}/u;
const FORWARD = /明天将|下一期号码是|预计|有望|建议买入|推荐/u;

describe.each(Object.entries(sets))('%s templates', (_name, { list, render }) => {
  it('has between 8 and 12 templates', () => {
    expect(list.length).toBeGreaterThanOrEqual(8);
    expect(list.length).toBeLessThanOrEqual(12);
  });
  it('renders clean copy', () => {
    const bodies = new Set<string>();
    for (const t of list) {
      const { body, closing } = render(t);
      for (const s of [body, closing]) {
        expect(s.length).toBeGreaterThan(3);
        expect(s).not.toMatch(BANNED);
        expect(s).not.toMatch(EMOJI);
        expect(s).not.toMatch(FORWARD);
        expect(s.trim()).toBe(s);
        expect(s).toMatch(/[。？”]$/u);
      }
      bodies.add(body);
    }
    expect(bodies.size).toBe(list.length);
  });
  it('matches the snapshot', () => {
    expect(list.map((t) => render(t))).toMatchSnapshot();
  });
});
