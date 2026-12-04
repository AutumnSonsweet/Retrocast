import type { Prophecy } from '../../domains/types.ts';
import {
  type DailyWeather,
  type NationalWeather,
  nationalHighlights,
} from '../../domains/weather.ts';
import { pick } from '../../lib/seed.ts';
import { apNumber, enDayDate, rangeBoth, tempBoth, tempC } from '../format.ts';
import { SOURCES_EN } from '../sources.ts';
import {
  type CityWeatherContext,
  cityWeatherTemplatesEn,
  worldWeatherTemplates,
} from '../templates/weather.ts';

/** WMO weather codes as noun phrases that read after "saw" or "had". */
const WMO_EN: Record<number, string> = {
  0: 'clear skies',
  1: 'mostly clear skies',
  2: 'partly cloudy skies',
  3: 'overcast skies',
  45: 'fog',
  48: 'freezing fog',
  51: 'light drizzle',
  53: 'drizzle',
  55: 'heavy drizzle',
  56: 'freezing drizzle',
  57: 'heavy freezing drizzle',
  61: 'light rain',
  63: 'rain',
  65: 'heavy rain',
  66: 'freezing rain',
  67: 'heavy freezing rain',
  71: 'light snow',
  73: 'snow',
  75: 'heavy snow',
  77: 'snow grains',
  80: 'light showers',
  81: 'showers',
  82: 'violent showers',
  85: 'snow showers',
  86: 'heavy snow showers',
  95: 'thunderstorms',
  96: 'thunderstorms with hail',
  99: 'severe thunderstorms with hail',
};

export function skyTextEn(code: number): string {
  return WMO_EN[code] ?? 'unremarkable weather';
}

const COMPASS = [
  'north',
  'northeast',
  'east',
  'southeast',
  'south',
  'southwest',
  'west',
  'northwest',
] as const;

/** Compass point the wind blew from. */
export function compassEn(degrees: number): string {
  const normalized = ((degrees % 360) + 360) % 360;
  return COMPASS[Math.round(normalized / 45) % 8] ?? 'north';
}

/** Wind from m/s: `northwest winds up to 14 km/h`. */
export function windTextEn(speed: number | null, dir: number | null): string {
  if (speed === null) return 'wind not recorded';
  const kmh = Math.round(speed * 3.6);
  if (kmh < 2) return 'barely any wind';
  if (dir === null) return `winds up to ${kmh} km/h`;
  return `${compassEn(dir)} winds up to ${kmh} km/h`;
}

export function rainTextEn(mm: number): string {
  if (mm < 0.1) return 'no precipitation';
  const s = mm.toFixed(1);
  return `${s.endsWith('.0') ? s.slice(0, -2) : s} mm of precipitation`;
}

export function cityContextEn(place: string, w: DailyWeather): CityWeatherContext {
  return {
    date: enDayDate(w.date),
    place,
    sky: skyTextEn(w.code),
    low: tempBoth(w.tmin),
    high: tempBoth(w.tmax),
    wind: windTextEn(w.wind, w.windDir),
    rain: rainTextEn(w.precip),
  };
}

export function renderCityWeatherEn(place: string, w: DailyWeather): Prophecy {
  const template = pick(cityWeatherTemplatesEn, `${w.date}:city:${place}`);
  const { body, closing } = template(cityContextEn(place, w));
  return {
    key: 'city',
    desk: 'Weather Desk',
    title: place,
    eventDate: w.date,
    eventTime: 'all day',
    body,
    closing,
    sources: [SOURCES_EN.openMeteo],
  };
}

/** World cities, one UTC day: coldest night, hottest afternoon, widest swing. */
export function renderWorldWeather(n: NationalWeather): Prophecy | null {
  const h = nationalHighlights(n.cities);
  if (!h) return null;
  const template = pick(worldWeatherTemplates, `${n.date}:world`);
  const { body, closing } = template({
    date: enDayDate(n.date),
    count: apNumber(n.cities.length),
    cold: h.cold.name,
    coldLow: tempBoth(h.cold.tmin),
    hot: h.hot.name,
    hotHigh: tempBoth(h.hot.tmax),
    wide: h.wide.name,
    wideRange: rangeBoth(h.wide.tmax - h.wide.tmin),
  });
  return {
    key: 'weather',
    desk: 'Weather Desk',
    title: 'World weather',
    eventDate: n.date,
    eventTime: 'all day (UTC)',
    body,
    closing,
    exhibit: {
      kind: 'stats',
      items: [
        { label: 'Coldest', value: tempC(h.cold.tmin), note: h.cold.name },
        { label: 'Hottest', value: tempC(h.hot.tmax), note: h.hot.name },
        { label: 'Widest swing', value: tempC(h.wide.tmax - h.wide.tmin), note: h.wide.name },
      ],
    },
    sources: [SOURCES_EN.openMeteo],
  };
}
