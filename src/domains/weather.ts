import { cnMonthDay, isIsoDate } from '../lib/date.ts';
import { formatMm, formatTemp } from '../lib/format.ts';
import { pick } from '../lib/seed.ts';
import { spaceCjk } from '../lib/text.ts';
import {
  expectArray,
  expectRecord,
  type JsonRecord,
  ParseError,
  toNumber,
} from '../lib/validate.ts';
import {
  type CityWeatherContext,
  cityWeatherTemplates,
  nationalWeatherTemplates,
} from '../templates/weather.ts';
import type { LatLon } from './cities.ts';
import { type Prophecy, SOURCES } from './types.ts';

export const DAILY_FIELDS = [
  'weather_code',
  'temperature_2m_max',
  'temperature_2m_min',
  'wind_speed_10m_max',
  'wind_direction_10m_dominant',
  'precipitation_sum',
] as const;

export interface DailyWeather {
  date: string;
  code: number;
  tmax: number;
  tmin: number;
  /** Max wind speed in m/s, null when the model has none. */
  wind: number | null;
  /** Dominant direction the wind blows from, degrees. */
  windDir: number | null;
  precip: number;
}

export interface CityDay extends DailyWeather {
  id: string;
  name: string;
}

export interface NationalWeather {
  date: string;
  cities: CityDay[];
}

/** Open-Meteo forecast URL for one place. `timezone=auto` gives the place's own "yesterday". */
export function forecastUrl(lat: number, lon: number, timezone = 'auto'): string {
  const params = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lon.toFixed(4),
    daily: DAILY_FIELDS.join(','),
    past_days: '1',
    forecast_days: '1',
    timezone,
    wind_speed_unit: 'ms',
  });
  return `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
}

/** One request for many places. Every place gets the same clock, so they share one "yesterday". */
export function forecastUrlMany(cities: readonly LatLon[], timezone = 'Asia/Shanghai'): string {
  const params = new URLSearchParams({
    latitude: cities.map((c) => c.lat.toFixed(4)).join(','),
    longitude: cities.map((c) => c.lon.toFixed(4)).join(','),
    daily: DAILY_FIELDS.join(','),
    past_days: '1',
    forecast_days: '1',
    timezone,
    wind_speed_unit: 'ms',
  });
  return `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
}

function series(daily: JsonRecord, key: string): unknown[] {
  return expectArray(daily[key], `daily.${key}`);
}

/**
 * Pull one day out of an Open-Meteo daily block. With no `wantDate` it takes
 * the first entry, which with `past_days=1` is the place's local yesterday.
 */
export function parseDaily(raw: unknown, wantDate?: string): DailyWeather {
  const root = expectRecord(raw, 'forecast');
  if (root.error === true) throw new ParseError(`forecast: ${String(root.reason ?? 'error')}`);
  const daily = expectRecord(root.daily, 'forecast.daily');
  const times = series(daily, 'time');
  const index = wantDate === undefined ? 0 : times.indexOf(wantDate);
  if (index < 0 || index >= times.length) {
    throw new ParseError(`forecast: no entry for ${wantDate ?? 'first day'}`);
  }
  const date = times[index];
  if (!isIsoDate(date)) throw new ParseError('forecast: bad date');
  const at = (key: string) => toNumber(series(daily, key)[index]);
  const code = at('weather_code');
  const tmax = at('temperature_2m_max');
  const tmin = at('temperature_2m_min');
  if (code === null || tmax === null || tmin === null) {
    throw new ParseError(`forecast: missing values for ${date}`);
  }
  const dirRaw = 'wind_direction_10m_dominant' in daily ? at('wind_direction_10m_dominant') : null;
  const windRaw = 'wind_speed_10m_max' in daily ? at('wind_speed_10m_max') : null;
  const precipRaw = 'precipitation_sum' in daily ? at('precipitation_sum') : null;
  return {
    date,
    code: Math.round(code),
    tmax,
    tmin: Math.min(tmin, tmax),
    wind: windRaw === null ? null : Math.max(0, windRaw),
    windDir: dirRaw,
    precip: precipRaw === null ? 0 : Math.max(0, precipRaw),
  };
}

/**
 * Multi-location response: Open-Meteo returns an array in request order.
 * Cities with broken values are skipped; fewer than `minCities` is an error.
 */
export function parseNational(
  raw: unknown,
  cities: readonly { id: string; name: string }[],
  date: string,
  minCities = Math.ceil(cities.length * 0.6),
): NationalWeather {
  const list = Array.isArray(raw) ? raw : [raw];
  const out: CityDay[] = [];
  cities.forEach((city, i) => {
    try {
      const day = parseDaily(list[i], date);
      out.push({ id: city.id, name: city.name, ...day });
    } catch {
      // One bad city must not sink the other thirty.
    }
  });
  if (out.length < minCities) {
    throw new ParseError(`national weather: only ${out.length} of ${cities.length} cities parsed`);
  }
  return { date, cities: out };
}

const WMO_TEXT: Record<number, string> = {
  0: '晴',
  1: '晴间多云',
  2: '多云',
  3: '阴',
  45: '雾',
  48: '冻雾',
  51: '毛毛雨',
  53: '毛毛雨',
  55: '小雨',
  56: '冻毛毛雨',
  57: '冻雨',
  61: '小雨',
  63: '中雨',
  65: '大雨',
  66: '冻雨',
  67: '强冻雨',
  71: '小雪',
  73: '中雪',
  75: '大雪',
  77: '米雪',
  80: '小阵雨',
  81: '阵雨',
  82: '强阵雨',
  85: '阵雪',
  86: '强阵雪',
  95: '雷阵雨',
  96: '雷阵雨伴冰雹',
  99: '强雷阵雨伴冰雹',
};

export function skyText(code: number): string {
  return WMO_TEXT[code] ?? '天气如常';
}

/** Beaufort force from m/s (China Meteorological Administration table). */
export function beaufort(speed: number): number {
  const limits = [0.3, 1.6, 3.4, 5.5, 8.0, 10.8, 13.9, 17.2, 20.8, 24.5, 28.5, 32.7];
  const i = limits.findIndex((limit) => speed < limit);
  return i === -1 ? 12 : i;
}

const DIRECTIONS = [
  '北风',
  '东北风',
  '东风',
  '东南风',
  '南风',
  '西南风',
  '西风',
  '西北风',
] as const;

export function directionText(degrees: number): string {
  const normalized = ((degrees % 360) + 360) % 360;
  return DIRECTIONS[Math.round(normalized / 45) % 8] ?? '北风';
}

export function windText(speed: number | null, dir: number | null): string {
  if (speed === null) return '风力不详';
  const force = beaufort(speed);
  if (force === 0) return '静风';
  if (dir === null) return `风力 ${force} 级`;
  return `${directionText(dir)} ${force} 级`;
}

export function rainText(mm: number): string {
  return mm >= 0.1 ? `，降水 ${formatMm(mm)} 毫米` : '';
}

export function cityContext(place: string, w: DailyWeather): CityWeatherContext {
  return {
    date: cnMonthDay(w.date),
    place,
    sky: skyText(w.code),
    min: formatTemp(w.tmin),
    max: formatTemp(w.tmax),
    wind: windText(w.wind, w.windDir),
    rain: rainText(w.precip),
  };
}

export function renderCityWeather(place: string, w: DailyWeather): Prophecy {
  const template = pick(cityWeatherTemplates, `${w.date}:city:${place}`);
  const { body, closing } = template(cityContext(place, w));
  return {
    key: 'city',
    desk: '气象台',
    title: `${place}的天气`,
    eventDate: w.date,
    eventTime: '全天',
    body: spaceCjk(body),
    closing: spaceCjk(closing),
    sources: [SOURCES.openMeteo],
  };
}

export interface NationalHighlights {
  cold: CityDay;
  hot: CityDay;
  wide: CityDay;
}

export function nationalHighlights(cities: readonly CityDay[]): NationalHighlights | null {
  const [first] = cities;
  if (!first) return null;
  let cold = first;
  let hot = first;
  let wide = first;
  for (const c of cities) {
    if (c.tmin < cold.tmin) cold = c;
    if (c.tmax > hot.tmax) hot = c;
    if (c.tmax - c.tmin > wide.tmax - wide.tmin) wide = c;
  }
  return { cold, hot, wide };
}

export function renderNationalWeather(n: NationalWeather): Prophecy | null {
  const h = nationalHighlights(n.cities);
  if (!h) return null;
  const template = pick(nationalWeatherTemplates, `${n.date}:national`);
  const { body, closing } = template({
    date: cnMonthDay(n.date),
    count: n.cities.length,
    cold: h.cold.name,
    coldMin: formatTemp(h.cold.tmin),
    hot: h.hot.name,
    hotMax: formatTemp(h.hot.tmax),
    wide: h.wide.name,
    wideRange: formatTemp(h.wide.tmax - h.wide.tmin),
  });
  return {
    key: 'weather',
    desk: '气象台',
    title: '全国天气',
    eventDate: n.date,
    eventTime: '全天',
    body: spaceCjk(body),
    closing: spaceCjk(closing),
    exhibit: {
      kind: 'stats',
      items: [
        { label: '最冷', value: formatTemp(h.cold.tmin), note: h.cold.name },
        { label: '最热', value: formatTemp(h.hot.tmax), note: h.hot.name },
        { label: '温差最大', value: formatTemp(h.wide.tmax - h.wide.tmin), note: h.wide.name },
      ],
    },
    sources: [SOURCES.openMeteo],
  };
}
