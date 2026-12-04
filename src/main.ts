import './styles.css';
import festivalsJson from '../data/festivals.json';
import gaokaoJson from '../data/gaokao.json';
import { archiveProphecies, todayCards } from './data/cards.ts';
import { parseArchive, parseLatest } from './data/guards.ts';
import { loadJson, readInline } from './data/load.ts';
import type { DayEntry, Stats } from './data/schema.ts';
import { CITIES, type City, cityAsPlace, HOT_CITY_IDS, matchCityByName } from './domains/cities.ts';
import { festivalOn, parseFestivals, renderFestival } from './domains/festival.ts';
import { type GaokaoEntry, latestGaokao, parseGaokao, renderGaokao } from './domains/gaokao.ts';
import { placeDetail, placeLabel } from './domains/geocoding.ts';
import type { Prophecy } from './domains/types.ts';
import { renderCityWeather } from './domains/weather.ts';
import { worldAliases } from './domains/world-zh.ts';
import { ZH } from './i18n/zh.ts';
import { addDays, beijingDate, cnFullDate, cnWeekday } from './lib/date.ts';
import { formatCount } from './lib/format.ts';
import { mountArchive } from './ui/archive.ts';
import { prophecyCard } from './ui/card.ts';
import { type CityBook, mountCity } from './ui/city.ts';
import { byId, h } from './ui/dom.ts';
import { renderCards, setChildren } from './ui/page.ts';
import { LAST_CITY_KEY } from './ui/storage.ts';

const today = beijingDate();
const latest = readInline(parseLatest);

const BOOK: CityBook<City> = {
  cities: CITIES,
  hot: HOT_CITY_IDS,
  asPlace: cityAsPlace,
  match: matchCityByName,
  label: placeLabel,
  detail: placeDetail,
  render: renderCityWeather,
  geocodingLanguage: 'zh',
  tableLanguage: 'zh',
  aliases: worldAliases,
  storageKey: LAST_CITY_KEY,
};

function share(p: Prophecy, labelToday: string): void {
  import('./ui/share.ts')
    .then((m) => m.openShare(p, labelToday, ZH))
    .catch(() => {
      window.alert(ZH.share.failAlert);
    });
}

function renderRecord(stats: Stats, day: DayEntry | null): void {
  setChildren(
    'record',
    stats.predictions > 0
      ? [
          '累计预测 ',
          h('strong', null, formatCount(stats.predictions)),
          ' 次，命中 ',
          h('strong', null, formatCount(stats.predictions)),
          ' 次。',
        ]
      : ['本台刚刚开播，第一批预言正在应验。'],
  );
  const issue = byId('issue');
  if (issue && day) {
    setChildren('issue', [
      stats.days > 0 ? h('span', null, `第 ${stats.days} 期`) : null,
      h('span', null, `${cnFullDate(day.date)} ${cnWeekday(day.date)}`),
    ]);
  } else if (issue) {
    issue.hidden = true;
  }
}

function gaokaoHistory(entries: readonly GaokaoEntry[]): HTMLElement {
  return h(
    'details',
    { class: 'gaokao-history' },
    h('summary', null, `历年押题记录：${entries.length} 年，全部押中`),
    h(
      'ol',
      null,
      ...entries.map((e) =>
        h(
          'li',
          null,
          h('span', { class: 'gk-year' }, `${e.year} 年${e.paper}`),
          h('q', { class: 'gk-quote' }, e.quote),
          e.note ? h('span', { class: 'gk-note' }, e.note) : null,
          h(
            'a',
            { href: e.source.url, target: '_blank', rel: 'noopener', class: 'gk-src' },
            `来源：${e.source.name}`,
          ),
        ),
      ),
    ),
  );
}

function gaokaoCard(): HTMLElement[] {
  try {
    const entries = parseGaokao(gaokaoJson);
    const gk = latestGaokao(entries, today);
    if (!gk) return [];
    const p = renderGaokao(gk, today);
    const card = prophecyCard(p, { today, locale: ZH, onShare: (x) => share(x, today) });
    card.querySelector('.card-foot')?.before(gaokaoHistory(entries));
    return [card];
  } catch {
    // The gaokao card is an extra; the page goes on without it.
    return [];
  }
}

const festivals = parseFestivals(festivalsJson);

/** The festival an issue reports on, if its day was one. Drawn here: most days are no festival. */
function festivalOf(issueDate: string): Prophecy[] {
  const f = festivalOn(festivals, addDays(issueDate, -1));
  return f ? [renderFestival(f)] : [];
}

function festivalCard(): HTMLElement[] {
  if (!latest.day) return [];
  return festivalOf(latest.day.date).map((p) =>
    prophecyCard(p, { today, locale: ZH, onShare: (x) => share(x, today) }),
  );
}

renderRecord(latest.stats, latest.day);
const cardsRoot = byId('cards');
if (cardsRoot) {
  renderCards(cardsRoot, todayCards(latest.day, today), [...festivalCard(), ...gaokaoCard()], {
    today,
    locale: ZH,
    onShare: (p) => share(p, today),
  });
}
mountCity({
  today,
  baked: latest.day?.slots.weather?.data ?? null,
  book: BOOK,
  locale: ZH,
  onShare: share,
});
const archive = byId('archive-list');
if (archive) {
  mountArchive(archive, {
    latestDate: latest.day?.date ?? null,
    today,
    locale: ZH,
    load: () =>
      loadJson('archive.json', 'data/', parseArchive).then((a) =>
        a.days.map((d) => ({
          date: d.date,
          prophecies: [...archiveProphecies(d, today), ...festivalOf(d.date)],
        })),
      ),
  });
}
