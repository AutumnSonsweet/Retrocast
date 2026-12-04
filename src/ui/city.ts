import { distanceKm, type LatLon, nearestOf } from '../domains/cities.ts';
import { geocodingUrl, type Place, parseGeocoding } from '../domains/geocoding.ts';
import { type CnHit, type CnLang, GUESS, loadCnTable, searchCn } from '../domains/places-cn.ts';
import type { Prophecy } from '../domains/types.ts';
import {
  type DailyWeather,
  forecastUrl,
  type NationalWeather,
  parseDaily,
} from '../domains/weather.ts';
import { addDays } from '../lib/date.ts';
import { fetchJson } from '../lib/http.ts';
import { prophecyCard } from './card.ts';
import { byId, h, prefersReducedMotion } from './dom.ts';
import type { Locale } from './locale.ts';
import { loadLastPlace, saveLastPlace } from './storage.ts';

export const SEARCH_DEBOUNCE_MS = 300;
export const REQUEST_TIMEOUT_MS = 5_000;
/** Shorter queries only search the local table of Chinese places (one character, `潮`, is enough there). */
export const MIN_QUERY_CHARS = 2;
const MAX_SUGGESTIONS = 8;
/** A geocoder hit this close to a table hit of the same name is the same place. */
const SAME_PLACE_KM = 30;
/**
 * Drop repeats: the same city from the table and the geocoder, or a baked city
 * the table also has. The first one wins.
 */
export function mergePlaces(places: readonly Place[]): Place[] {
  const out: Place[] = [];
  const key = (s: string) => s.replace(/(市|县|区)$/u, '').toLowerCase();
  for (const p of places) {
    const twin = out.some((o) => {
      const a = key(o.name);
      const b = key(p.name);
      return (
        (a.startsWith(b) || b.startsWith(a)) &&
        distanceKm(o.lat, o.lon, p.lat, p.lon) < SAME_PLACE_KM
      );
    });
    if (!twin) out.push(p);
    if (out.length === MAX_SUGGESTIONS) break;
  }
  return out;
}

/** Within this distance a baked city counts as "the same place". */
const SAME_CITY_KM = 40;

export interface BakedCity extends LatLon {
  id: string;
  name: string;
}

/** Everything the city search needs to know about an edition's cities. */
export interface CityBook<C extends BakedCity> {
  /** The cities baked every day, used when the live forecast cannot be reached. */
  cities: readonly C[];
  hot: readonly string[];
  asPlace(c: C): Place;
  /** Match typed text against the baked cities. */
  match(q: string): C | undefined;
  /** Search box and card title: `成都` / `Portland, Oregon` */
  label(p: Place): string;
  /** Quieter text after the name in the suggestion list: `四川` / `Oregon, United States`. */
  detail(p: Place): string | null;
  render(place: string, w: DailyWeather): Prophecy;
  geocodingLanguage: string;
  /** Language of the names taken from the local table of Chinese places. */
  tableLanguage: CnLang;
  /** English names to ask the geocoder for, when it does not know the typed name (`纽约`). */
  aliases?(q: string): readonly { zh: string; en: string }[];
  /** localStorage key for the last city looked up. */
  storageKey: string;
}

export interface CityDeps<C extends BakedCity> {
  today: string;
  baked: NationalWeather | null;
  book: CityBook<C>;
  locale: Locale;
  onShare: (p: Prophecy, today: string) => void;
}

export function mountCity<C extends BakedCity>(deps: CityDeps<C>): void {
  const { book, locale } = deps;
  const t = locale.city;
  const form = byId<HTMLFormElement>('city-form');
  const input = byId<HTMLInputElement>('city-input');
  const list = byId<HTMLUListElement>('city-list');
  const chips = byId('city-chips');
  const status = byId('city-status');
  const result = byId('city-result');
  if (!form || !input || !list || !chips || !status || !result) return;

  let suggestions: Place[] = [];
  let suggestionsFor = '';
  let active = -1;
  let composing = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let searchSeq = 0;
  let predictSeq = 0;

  const say = (text: string) => {
    status.textContent = text;
  };

  const closeList = () => {
    list.hidden = true;
    list.replaceChildren();
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    active = -1;
  };

  const highlight = (i: number) => {
    active = i;
    list.querySelectorAll<HTMLLIElement>('[role="option"]').forEach((li, idx) => {
      li.setAttribute('aria-selected', idx === i ? 'true' : 'false');
      if (idx === i) {
        input.setAttribute('aria-activedescendant', li.id);
        li.scrollIntoView({ block: 'nearest' });
      }
    });
  };

  const openList = (places: Place[], note: string | null) => {
    list.replaceChildren();
    places.forEach((p, i) => {
      const detail = book.detail(p);
      const li = h(
        'li',
        { id: `city-opt-${i}`, role: 'option', 'aria-selected': 'false', class: 'suggest-item' },
        h('span', { class: 'suggest-name' }, p.name),
        detail ? h('span', { class: 'suggest-detail' }, detail) : null,
      );
      // mousedown fires before the input loses focus.
      li.addEventListener('mousedown', (e) => {
        e.preventDefault();
        choose(p);
      });
      list.append(li);
    });
    if (note) list.append(h('li', { class: 'suggest-note', role: 'presentation' }, note));
    list.hidden = places.length === 0 && note === null;
    input.setAttribute('aria-expanded', list.hidden ? 'false' : 'true');
    if (!list.hidden) {
      // Keep the list above the bottom of the screen (and the phone keyboard) when it can.
      const screen = window.visualViewport?.height ?? window.innerHeight;
      const room = screen - list.getBoundingClientRect().top - 16;
      list.style.maxHeight = `${Math.max(176, Math.min(320, Math.floor(room)))}px`;
    }
    active = -1;
  };

  const bakedMatches = (q: string): Place[] => {
    const exact = book.match(q);
    const needle = q.replace(/市$/u, '').toLowerCase();
    const rest = book.cities.filter((c) => c !== exact && c.name.toLowerCase().includes(needle));
    return [...(exact ? [exact] : []), ...rest].map((c) => book.asPlace(c));
  };

  const tableHits = async (q: string): Promise<CnHit[]> => {
    try {
      return searchCn(await loadCnTable(), q, book.tableLanguage, MAX_SUGGESTIONS);
    } catch {
      return [];
    }
  };

  const show = (my: number, q: string, places: Place[], note: string | null): Place[] => {
    if (my !== searchSeq) return places;
    suggestions = places;
    suggestionsFor = q;
    openList(places, note);
    return places;
  };

  const geocode = async (q: string): Promise<Place[]> =>
    parseGeocoding(
      await fetchJson(geocodingUrl(q, MAX_SUGGESTIONS, book.geocodingLanguage), {
        timeoutMs: REQUEST_TIMEOUT_MS,
      }),
    );

  /** The biggest place the geocoder has under each alias, named as the reader typed it. */
  const aliasPlaces = async (q: string): Promise<Place[]> => {
    const found = await Promise.all(
      (book.aliases?.(q) ?? []).map(async (a) => {
        const top = (await geocode(a.en).catch(() => []))[0];
        return top ? [{ ...top, name: a.zh }] : [];
      }),
    );
    return found.flat();
  };

  /** One line per name and region: three villages called 三沙 in 广东 read the same. */
  const distinct = (places: Place[]): Place[] => {
    const seen = new Set<string>();
    return places.filter((p) => {
      const k = `${p.name}|${book.detail(p) ?? ''}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  };

  const search = async (q: string): Promise<Place[]> => {
    const my = ++searchSeq;
    const short = [...q].length < MIN_QUERY_CHARS;
    // Ask the geocoder at once, not after the table: on a bad connection the
    // table may take its full timeout, or never come.
    const online = short
      ? null
      : Promise.all([geocode(q).catch(() => null), aliasPlaces(q)] as const);
    const hits = await tableHits(q);
    const sure = hits.filter((x) => x.score < GUESS).map((x) => x.place);
    // Same-sounding slips are worth showing; any other wrong character only when nothing else is.
    const likely = hits.filter((x) => x.score === GUESS).map((x) => x.place);
    const longShots = hits.filter((x) => x.score > GUESS).map((x) => x.place);
    if (!online) {
      return show(my, q, sure.length ? sure : [...likely, ...longShots], null);
    }
    // Show the table's answer at once; the geocoder adds towns and the rest of the world.
    if (sure.length > 0) show(my, q, sure, null);
    const [remote, aliased] = await online;
    if (remote === null && aliased.length === 0) {
      const local = distinct(mergePlaces([...sure, ...bakedMatches(q), ...likely, ...longShots]));
      return show(my, q, local, local.length ? t.offlineWithList : t.offlineEmpty);
    }
    let all = distinct(mergePlaces([...aliased, ...sure, ...(remote ?? []), ...likely]));
    if (all.length === 0) all = distinct(mergePlaces(longShots));
    return show(my, q, all, all.length ? null : t.notFound(q));
  };

  const schedule = () => {
    clearTimeout(timer);
    const q = input.value.trim();
    const cjk = /\p{Script=Han}/u.test(q);
    if ([...q].length < (cjk ? 1 : MIN_QUERY_CHARS)) {
      searchSeq++;
      closeList();
      return;
    }
    timer = setTimeout(() => void search(q), SEARCH_DEBOUNCE_MS);
  };

  const showCard = (p: Prophecy, today: string) => {
    const card = prophecyCard(p, {
      today,
      locale,
      onShare: (x) => deps.onShare(x, today),
      animate: !prefersReducedMotion(),
      extraClass: 'card-city',
    });
    result.replaceChildren(card);
  };

  const bakedDay = (c: C): DailyWeather | undefined =>
    deps.baked?.cities.find((d) => d.id === c.id);

  const fallback = (place: Place) => {
    const bakedCities = book.cities.filter((c) => bakedDay(c) !== undefined);
    const near = nearestOf(place.lat, place.lon, bakedCities);
    const day = near ? bakedDay(near) : undefined;
    if (!near || !day) {
      result.replaceChildren();
      say(t.archiveResting);
      return;
    }
    const same = distanceKm(place.lat, place.lon, near.lat, near.lon) <= SAME_CITY_KM;
    say(same ? t.sameCity : t.nearCity(near.name));
    const p = book.render(near.name, day);
    showCard({ ...p, title: book.label(book.asPlace(near)) }, deps.today);
  };

  const predict = async (place: Place) => {
    const my = ++predictSeq;
    say(t.searching(place.name));
    result.setAttribute('aria-busy', 'true');
    // Hold the card's place so the cards below do not jump when it lands.
    if (result.querySelector('.card') === null) {
      result.replaceChildren(h('div', { class: 'card card-pending', 'aria-hidden': 'true' }));
    }
    try {
      const raw = await fetchJson(forecastUrl(place.lat, place.lon), {
        timeoutMs: REQUEST_TIMEOUT_MS,
      });
      if (my !== predictSeq) return;
      const day = parseDaily(raw);
      const p = book.render(place.name, day);
      // With past_days=1 the first entry is the place's own yesterday.
      showCard({ ...p, title: book.label(place) }, addDays(day.date, 1));
      say('');
      saveLastPlace(place, book.storageKey);
    } catch {
      if (my !== predictSeq) return;
      fallback(place);
    } finally {
      if (my === predictSeq) result.removeAttribute('aria-busy');
    }
  };

  const choose = (place: Place) => {
    clearTimeout(timer);
    searchSeq++;
    closeList();
    input.value = book.label(place);
    void predict(place);
  };

  const submit = async () => {
    clearTimeout(timer);
    const picked = list.hidden ? undefined : suggestions[active];
    if (picked) {
      choose(picked);
      return;
    }
    const q = input.value.trim();
    if (q === '') {
      say(t.emptyQuery);
      input.focus();
      return;
    }
    const pool = suggestionsFor === q && suggestions.length > 0 ? suggestions : await search(q);
    const first = pool[0];
    if (first) {
      choose(first);
    } else {
      say(t.noMatch(q));
    }
  };

  input.addEventListener('compositionstart', () => {
    composing = true;
  });
  input.addEventListener('compositionend', () => {
    composing = false;
    schedule();
  });
  input.addEventListener('input', () => {
    if (!composing) schedule();
  });
  input.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    const count = list.querySelectorAll('[role="option"]').length;
    if (e.key === 'ArrowDown' && count > 0) {
      e.preventDefault();
      if (list.hidden) list.hidden = false;
      highlight((active + 1) % count);
    } else if (e.key === 'ArrowUp' && count > 0) {
      e.preventDefault();
      highlight(active <= 0 ? count - 1 : active - 1);
    } else if (e.key === 'Escape') {
      closeList();
    }
  });
  input.addEventListener('blur', () => {
    setTimeout(closeList, 120);
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    void submit();
  });

  // The build prints the chips into the page; draw them here only if it did not.
  if (chips.querySelector('[data-city]') === null) {
    for (const id of book.hot) {
      const c = book.cities.find((x) => x.id === id);
      if (c)
        chips.append(h('button', { type: 'button', class: 'chip', 'data-city': c.id }, c.name));
    }
  }
  chips.addEventListener('click', (e) => {
    const btn = e.target instanceof Element ? e.target.closest('[data-city]') : null;
    const c = book.cities.find((x) => x.id === btn?.getAttribute('data-city'));
    if (c) choose(book.asPlace(c));
  });

  const last = loadLastPlace(book.storageKey);
  if (last) {
    input.value = book.label(last);
    void predict(last);
  }
}
