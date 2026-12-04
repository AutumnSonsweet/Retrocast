import type { Prophecy } from '../domains/types.ts';
import { cnFullDate, cnMonthDay, cnWeekday, diffDays, relativeDay } from '../lib/date.ts';
import type { Locale } from '../ui/locale.ts';

/** `昨天 15:00 收盘时`, or a full date for things long past such as the gaokao. */
export function fulfilledLabel(p: Prophecy, today: string): string {
  const days = diffDays(p.eventDate, today);
  const when = days > 300 || days < 0 ? cnFullDate(p.eventDate) : relativeDay(p.eventDate, today);
  return `${when} ${p.eventTime}`;
}

export const ZH: Locale = {
  card: {
    whenLabel: '应验时间',
    fulfilled: fulfilledLabel,
    sourcesLabel: '数据来源：',
    sourceJoin: '、',
    sourceNote: (note) => `（${note}）`,
    share: '保存图片',
    srFulfilled: '（已应验）',
    resting: '本领域今日休息。',
    restingNote: (lastSeen) =>
      lastSeen
        ? `数据源今天没有按时交稿，本台不愿意瞎猜。上一次营业是 ${cnMonthDay(lastSeen)}，那一期在往期预言里。`
        : '数据源今天没有按时交稿，本台不愿意瞎猜。',
    moreRows: (n) => `另有 ${n} 场，本台同样全部说中。`,
    ballsLabel: (red, blue) => `红球 ${red.join(' ')}，蓝球 ${blue.join(' ')}`,
    scoreHeads: ['联赛', '主队', '比分', '客队'],
    quoteHeads: ['指数', '收盘', '涨跌'],
  },
  stamp: { ring: '马后炮 AI 预言核验处', main: '已应验', mainSize: 26 },
  archive: {
    day: (about) => `${cnMonthDay(about)} ${cnWeekday(about)}`,
    count: (n) => `${n} 条预言，全部应验`,
    empty: '本台开播不久，往期预言还在攒。明天再来，今天的预言就会出现在这里。',
    failed: '往期档案暂时调不出来，稍后再来看看。',
    copyLink: '复制本期链接',
    copied: '链接已复制。',
    copyFailed: '没能复制。地址栏里现在就是本期链接，可以手动复制。',
    missing: (about) => `${cnMonthDay(about)}的预言不在往期里。往期只保留最近 30 天。`,
    future: '这一天还没过完。本台只预测已经发生的事。',
  },
  share: {
    brand: '马后炮 AI',
    report: '预言报告',
    tagline: '预测准确率 100%，预测时效 −24 小时。',
    when: (label) => `应验时间：${label}`,
    site: 'autumnsonsweet.github.io/Retrocast',
    signoff: '本台只预测已经发生的事。',
    font: '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", "Source Han Sans SC", sans-serif',
    title: '预言报告',
    fileName: (date) => `马后炮AI-预言报告-${date}.png`,
    touchHint: '长按图片保存，或者直接转发给朋友。',
    desktopHint: '右键图片另存为，或者点下面的按钮下载。',
    download: '下载图片',
    close: '关闭',
    failTitle: '图片没画出来',
    failHint: '这个浏览器不让本台画图。可以直接截屏，效果一样。',
    failAlert: '图片模块没加载出来，可以先截屏保存。',
  },
  city: {
    searching: (name) => `本台正在回溯${name}的天空……`,
    notFound: (q) => `没找到“${q}”。换个写法试试，比如只写城市名。`,
    offlineWithList: '城市搜索暂时连不上，以下是本台存档的城市。',
    offlineEmpty: '城市搜索暂时连不上。先点下面的城市看看吧。',
    emptyQuery: '先输入一个城市名，比如“杭州”。',
    archiveResting: '这个城市的预言暂时送不到。本台的存档今天也在休息，请稍后再试。',
    sameCity: '实时线路有点堵，以下是本台的存档预言。',
    nearCity: (name) => `这个城市的预言暂时送不到，先看看附近的大城市吧。离它最近的是${name}。`,
    noMatch: (q) => `本台没找到“${q}”。可以试试下面这些城市。`,
  },
};
