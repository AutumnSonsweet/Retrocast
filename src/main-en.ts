import './styles.css';
import { archivePropheciesOf, todayCardsOf } from './data/cards.ts';
import { loadJson, readInline } from './data/load.ts';
import type { Stats } from './data/schema.ts';
import type { Prophecy } from './domains/types.ts';
import {
  matchWorldCity,
  placeDetailEn,
  placeLabelEn,
  WORLD_CITIES,
  WORLD_HOT_IDS,
  type WorldCity,
  worldCityAsPlace,
} from './en/cities.ts';
import { renderCityWeatherEn } from './en/domains/weather.ts';
import { EN_DESKS, type EnDay, parseEnArchive, parseEnLatest } from './en/edition.ts';
import { count, enFullDate } from './en/format.ts';
import { EN } from './i18n/en.ts';
import { utcDate } from './lib/date.ts';
import { mountArchive } from './ui/archive.ts';
import { type CityBook, mountCity } from './ui/city.ts';
import { byId, h } from './ui/dom.ts';
import { renderCards, setChildren } from './ui/page.ts';
import { LAST_CITY_KEY_EN } from './ui/storage.ts';

/** The global edition is dated in UTC. */
const today = utcDate();
const latest = readInline(parseEnLatest);

const BOOK: CityBook<WorldCity> = {
  cities: WORLD_CITIES,
  hot: WORLD_HOT_IDS,
  asPlace: worldCityAsPlace,
  match: matchWorldCity,
  label: placeLabelEn,
  detail: placeDetailEn,
  render: renderCityWeatherEn,
  geocodingLanguage: 'en',
  tableLanguage: 'en',
  storageKey: LAST_CITY_KEY_EN,
};

function share(p: Prophecy, labelToday: string): void {
  import('./ui/share.ts')
    .then((m) => m.openShare(p, labelToday, EN))
    .catch(() => {
      window.alert(EN.share.failAlert);
    });
}

function renderRecord(stats: Stats, day: EnDay | null): void {
  const n = count(stats.predictions);
  setChildren(
    'record',
    stats.predictions > 0
      ? [
          'Forecasts made: ',
          h('strong', null, n),
          '. Forecasts correct: ',
          h('strong', null, n),
          '.',
        ]
      : ['We have only just gone on air. The first forecasts are coming true now.'],
  );
  const issue = byId('issue');
  if (issue && day) {
    setChildren('issue', [
      stats.days > 0 ? h('span', null, `No. ${count(stats.days)}`) : null,
      h('span', null, enFullDate(day.date)),
    ]);
  } else if (issue) {
    issue.hidden = true;
  }
}

renderRecord(latest.stats, latest.day);
const cardsRoot = byId('cards');
if (cardsRoot) {
  renderCards(cardsRoot, todayCardsOf(EN_DESKS, latest.day, today), [], {
    today,
    locale: EN,
    onShare: (p) => share(p, today),
  });
}
mountCity({
  today,
  baked: latest.day?.slots.weather?.data ?? null,
  book: BOOK,
  locale: EN,
  onShare: share,
});
const archive = byId('archive-list');
if (archive) {
  mountArchive(archive, {
    latestDate: latest.day?.date ?? null,
    today,
    locale: EN,
    load: () =>
      loadJson('archive.json', 'en/data/', parseEnArchive).then((a) =>
        a.days.map((d) => ({ date: d.date, prophecies: archivePropheciesOf(EN_DESKS, d, today) })),
      ),
  });
}
