import { describe, expect, it } from 'vitest';
import { CITIES, matchCityByName, nearestCity } from '../../src/domains/cities.ts';
import { parseGeocoding, placeDetail, placeLabel } from '../../src/domains/geocoding.ts';
import {
  beaufort,
  directionText,
  forecastUrl,
  forecastUrlMany,
  nationalHighlights,
  parseDaily,
  parseNational,
  rainText,
  renderCityWeather,
  renderNationalWeather,
  skyText,
  windText,
} from '../../src/domains/weather.ts';
import { ParseError } from '../../src/lib/validate.ts';
import { fixture, fixtureRecord } from './fixture.ts';

describe('parseDaily (Open-Meteo, one place)', () => {
  it('takes the first entry, which is the place’s own yesterday', () => {
    const w = parseDaily(fixture('open-meteo/forecast-beijing.json'));
    expect(w).toEqual({
      date: '2026-12-03',
      code: 2,
      tmax: 7,
      tmin: 1.1,
      wind: 5.39,
      windDir: 32,
      precip: 0,
    });
  });
  it('can pick a given date', () => {
    expect(parseDaily(fixture('open-meteo/forecast-beijing.json'), '2026-12-04').tmin).toBe(-1.6);
  });
  it('throws when the date is missing', () => {
    expect(() => parseDaily(fixture('open-meteo/forecast-beijing.json'), '2026-12-01')).toThrow(
      ParseError,
    );
  });
  it('throws on the API error body', () => {
    expect(() => parseDaily(fixture('open-meteo/forecast-error.json'))).toThrow(/Latitude/);
  });
  it('throws when temperatures are null', () => {
    const raw = fixtureRecord('open-meteo/forecast-beijing.json');
    (raw.daily as Record<string, unknown[]>).temperature_2m_max = [null, null];
    expect(() => parseDaily(raw)).toThrow(ParseError);
  });
  it('survives missing wind and precipitation series', () => {
    const raw = fixtureRecord('open-meteo/forecast-beijing.json');
    const daily = raw.daily as Record<string, unknown>;
    delete daily.wind_speed_10m_max;
    delete daily.wind_direction_10m_dominant;
    delete daily.precipitation_sum;
    const w = parseDaily(raw);
    expect(w.wind).toBeNull();
    expect(w.windDir).toBeNull();
    expect(w.precip).toBe(0);
    expect(windText(w.wind, w.windDir)).toBe('风力不详');
  });
  it('throws on an empty time array', () => {
    const raw = fixtureRecord('open-meteo/forecast-beijing.json');
    (raw.daily as Record<string, unknown>).time = [];
    expect(() => parseDaily(raw)).toThrow(ParseError);
  });
  it('throws on non-objects', () => {
    expect(() => parseDaily(null)).toThrow(ParseError);
    expect(() => parseDaily('<html>')).toThrow(ParseError);
  });
  it('builds a URL with timezone=auto and past_days=1', () => {
    const url = new URL(forecastUrl(39.9075, 116.3972));
    expect(url.searchParams.get('timezone')).toBe('auto');
    expect(url.searchParams.get('past_days')).toBe('1');
    expect(url.searchParams.get('wind_speed_unit')).toBe('ms');
  });
});

describe('parseNational (Open-Meteo, 32 cities)', () => {
  const raw = fixture('open-meteo/forecast-cities.json');
  it('parses every city for the target date', () => {
    const n = parseNational(raw, CITIES, '2026-12-03');
    expect(n.cities).toHaveLength(32);
    expect(n.cities.every((c) => c.date === '2026-12-03')).toBe(true);
  });
  it('finds the coldest, hottest and widest cities', () => {
    const h = nationalHighlights(parseNational(raw, CITIES, '2026-12-03').cities);
    expect(h?.cold.name).toBe('哈尔滨');
    expect(h?.hot.name).toBe('深圳');
    expect(h?.wide.name).toBe('昆明');
  });
  it('skips broken cities but keeps the rest', () => {
    const copy = fixture('open-meteo/forecast-cities.json') as Record<string, unknown>[];
    copy[0] = { error: true, reason: 'boom' };
    const n = parseNational(copy, CITIES, '2026-12-03');
    expect(n.cities).toHaveLength(31);
    expect(n.cities.find((c) => c.id === 'beijing')).toBeUndefined();
  });
  it('fails when too few cities survive', () => {
    const copy = (fixture('open-meteo/forecast-cities.json') as unknown[]).slice(0, 5);
    expect(() => parseNational(copy, CITIES, '2026-12-03')).toThrow(/only 5 of 32/);
  });
  it('fails when the target date is not in the response', () => {
    expect(() => parseNational(raw, CITIES, '2026-11-30')).toThrow(ParseError);
  });
  it('asks for all cities in one request in Beijing time', () => {
    const url = new URL(forecastUrlMany(CITIES));
    expect(url.searchParams.get('latitude')?.split(',')).toHaveLength(32);
    expect(url.searchParams.get('timezone')).toBe('Asia/Shanghai');
  });
  it('renders nothing for an empty list', () => {
    expect(nationalHighlights([])).toBeNull();
    expect(renderNationalWeather({ date: '2026-12-03', cities: [] })).toBeNull();
  });
});

describe('weather words', () => {
  it('maps Beaufort thresholds', () => {
    expect(beaufort(0)).toBe(0);
    expect(beaufort(0.29)).toBe(0);
    expect(beaufort(0.3)).toBe(1);
    expect(beaufort(3.4)).toBe(3);
    expect(beaufort(5.39)).toBe(3);
    expect(beaufort(5.5)).toBe(4);
    expect(beaufort(32.7)).toBe(12);
    expect(beaufort(60)).toBe(12);
  });
  it('names the direction the wind comes from', () => {
    expect(directionText(0)).toBe('北风');
    expect(directionText(32)).toBe('东北风');
    expect(directionText(315)).toBe('西北风');
    expect(directionText(359)).toBe('北风');
    expect(directionText(-90)).toBe('西风');
  });
  it('words calm, unknown and normal wind', () => {
    expect(windText(0.1, 90)).toBe('静风');
    expect(windText(5.39, 32)).toBe('东北风 3 级');
    expect(windText(4, null)).toBe('风力 3 级');
  });
  it('words rain and sky', () => {
    expect(rainText(0)).toBe('');
    expect(rainText(0.04)).toBe('');
    expect(rainText(2.44)).toBe('，降水 2.4 毫米');
    expect(skyText(0)).toBe('晴');
    expect(skyText(95)).toBe('雷阵雨');
    expect(skyText(1234)).toBe('天气如常');
  });
});

describe('geocoding', () => {
  it('sorts by population and tells duplicates apart by province, without dots', () => {
    const places = parseGeocoding(fixture('open-meteo/geocoding-beijing.json'));
    expect(places[0]?.population).toBeGreaterThan(1e7);
    expect(places.map(placeLabel)).toEqual(['北京', '北京', '北京']);
    expect(places.map(placeDetail)).toEqual([null, '重庆', '四川']);
  });
  it('names a county with its province and prefecture', () => {
    const p = {
      id: 1,
      name: '饶平县',
      admin1: '广东',
      admin2: '潮州',
      country: '中国',
      countryCode: 'CN',
      lat: 23.67,
      lon: 117,
      population: 0,
    };
    expect(placeDetail(p)).toBe('广东 潮州');
    expect(placeDetail({ ...p, name: '成都', admin1: '四川省', admin2: '成都市' })).toBe('四川');
  });
  it('treats a response without results as nothing found', () => {
    expect(parseGeocoding(fixture('open-meteo/geocoding-empty.json'))).toEqual([]);
  });
  it('drops entries without coordinates', () => {
    const raw = fixtureRecord('open-meteo/geocoding-tokyo.json');
    const results = raw.results as Record<string, unknown>[];
    delete results[0]?.latitude;
    expect(parseGeocoding(raw)).toHaveLength(results.length - 1);
  });
  it('labels a foreign place with its country', () => {
    const [p] = parseGeocoding({
      results: [
        {
          id: 1,
          name: '东京',
          latitude: 35.69,
          longitude: 139.69,
          country_code: 'JP',
          country: '日本',
          admin1: '东京都',
          population: 8336599,
        },
      ],
    });
    expect(p && placeLabel(p)).toBe('东京');
    expect(p && placeDetail(p)).toBe('日本');
  });
});

describe('baked cities', () => {
  it('has 32 unique cities inside China', () => {
    expect(new Set(CITIES.map((c) => c.id)).size).toBe(32);
    for (const c of CITIES) {
      expect(c.lat).toBeGreaterThan(18);
      expect(c.lat).toBeLessThan(54);
      expect(c.lon).toBeGreaterThan(73);
      expect(c.lon).toBeLessThan(135);
    }
  });
  it('finds the nearest baked city', () => {
    expect(nearestCity(31.3, 120.6)?.name).toBe('上海'); // 苏州
    expect(nearestCity(24.48, 118.09)?.name).toBe('福州'); // 厦门
    expect(nearestCity(0, 0, [])).toBeNull();
  });
  it('matches typed names', () => {
    expect(matchCityByName('北京市')?.id).toBe('beijing');
    expect(matchCityByName('乌鲁')?.id).toBe('urumqi');
    expect(matchCityByName('   ')).toBeUndefined();
  });
});

describe('rendered weather prophecies', () => {
  it('renders the city card', () => {
    const p = renderCityWeather('北京', parseDaily(fixture('open-meteo/forecast-beijing.json')));
    expect(p.body).toContain('12 月 3 日');
    expect(p.body).toContain('北京');
    expect(p.body).toContain('东北风 3 级');
    expect(p.body).not.toMatch(/undefined|NaN/);
    expect(p).toMatchSnapshot();
  });
  it('renders the national card', () => {
    const n = parseNational(fixture('open-meteo/forecast-cities.json'), CITIES, '2026-12-03');
    const p = renderNationalWeather(n);
    expect(p?.body).toContain('哈尔滨');
    expect(p).toMatchSnapshot();
  });
});
