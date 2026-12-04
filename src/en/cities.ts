/**
 * The 32 world cities baked every day for the global edition. Coordinates come
 * from Open-Meteo geocoding (GeoNames), most populous match for each name.
 */
import type { Place } from '../domains/geocoding.ts';

export interface WorldCity {
  id: string;
  name: string;
  country: string;
  countryCode: string;
  lat: number;
  lon: number;
}

export const WORLD_CITIES: readonly WorldCity[] = [
  {
    id: 'london',
    name: 'London',
    country: 'United Kingdom',
    countryCode: 'GB',
    lat: 51.5085,
    lon: -0.1257,
  },
  { id: 'paris', name: 'Paris', country: 'France', countryCode: 'FR', lat: 48.8534, lon: 2.3488 },
  {
    id: 'berlin',
    name: 'Berlin',
    country: 'Germany',
    countryCode: 'DE',
    lat: 52.5244,
    lon: 13.4105,
  },
  { id: 'madrid', name: 'Madrid', country: 'Spain', countryCode: 'ES', lat: 40.4165, lon: -3.7026 },
  { id: 'rome', name: 'Rome', country: 'Italy', countryCode: 'IT', lat: 41.8919, lon: 12.5113 },
  { id: 'moscow', name: 'Moscow', country: 'Russia', countryCode: 'RU', lat: 55.752, lon: 37.6178 },
  {
    id: 'istanbul',
    name: 'Istanbul',
    country: 'Türkiye',
    countryCode: 'TR',
    lat: 41.0138,
    lon: 28.9497,
  },
  {
    id: 'reykjavik',
    name: 'Reykjavík',
    country: 'Iceland',
    countryCode: 'IS',
    lat: 64.1355,
    lon: -21.8954,
  },
  { id: 'cairo', name: 'Cairo', country: 'Egypt', countryCode: 'EG', lat: 30.0626, lon: 31.2497 },
  { id: 'lagos', name: 'Lagos', country: 'Nigeria', countryCode: 'NG', lat: 6.4541, lon: 3.3947 },
  {
    id: 'nairobi',
    name: 'Nairobi',
    country: 'Kenya',
    countryCode: 'KE',
    lat: -1.2833,
    lon: 36.8167,
  },
  {
    id: 'johannesburg',
    name: 'Johannesburg',
    country: 'South Africa',
    countryCode: 'ZA',
    lat: -26.2023,
    lon: 28.0436,
  },
  {
    id: 'dubai',
    name: 'Dubai',
    country: 'United Arab Emirates',
    countryCode: 'AE',
    lat: 25.0773,
    lon: 55.3093,
  },
  { id: 'mumbai', name: 'Mumbai', country: 'India', countryCode: 'IN', lat: 19.0728, lon: 72.8826 },
  {
    id: 'delhi',
    name: 'New Delhi',
    country: 'India',
    countryCode: 'IN',
    lat: 28.6214,
    lon: 77.2148,
  },
  {
    id: 'bangkok',
    name: 'Bangkok',
    country: 'Thailand',
    countryCode: 'TH',
    lat: 13.754,
    lon: 100.5014,
  },
  {
    id: 'singapore',
    name: 'Singapore',
    country: 'Singapore',
    countryCode: 'SG',
    lat: 1.3667,
    lon: 103.8,
  },
  {
    id: 'jakarta',
    name: 'Jakarta',
    country: 'Indonesia',
    countryCode: 'ID',
    lat: -6.2146,
    lon: 106.8451,
  },
  {
    id: 'beijing',
    name: 'Beijing',
    country: 'China',
    countryCode: 'CN',
    lat: 39.9075,
    lon: 116.3972,
  },
  {
    id: 'shanghai',
    name: 'Shanghai',
    country: 'China',
    countryCode: 'CN',
    lat: 31.2222,
    lon: 121.4581,
  },
  {
    id: 'hong-kong',
    name: 'Hong Kong',
    country: 'Hong Kong',
    countryCode: 'HK',
    lat: 22.25,
    lon: 114.1667,
  },
  {
    id: 'seoul',
    name: 'Seoul',
    country: 'South Korea',
    countryCode: 'KR',
    lat: 37.566,
    lon: 126.9784,
  },
  { id: 'tokyo', name: 'Tokyo', country: 'Japan', countryCode: 'JP', lat: 35.6895, lon: 139.6917 },
  {
    id: 'sydney',
    name: 'Sydney',
    country: 'Australia',
    countryCode: 'AU',
    lat: -33.8679,
    lon: 151.2073,
  },
  {
    id: 'auckland',
    name: 'Auckland',
    country: 'New Zealand',
    countryCode: 'NZ',
    lat: -36.8485,
    lon: 174.7635,
  },
  {
    id: 'los-angeles',
    name: 'Los Angeles',
    country: 'United States',
    countryCode: 'US',
    lat: 34.0522,
    lon: -118.2437,
  },
  {
    id: 'chicago',
    name: 'Chicago',
    country: 'United States',
    countryCode: 'US',
    lat: 41.85,
    lon: -87.6501,
  },
  {
    id: 'new-york',
    name: 'New York',
    country: 'United States',
    countryCode: 'US',
    lat: 40.7143,
    lon: -74.006,
  },
  {
    id: 'toronto',
    name: 'Toronto',
    country: 'Canada',
    countryCode: 'CA',
    lat: 43.7064,
    lon: -79.3986,
  },
  {
    id: 'mexico-city',
    name: 'Mexico City',
    country: 'Mexico',
    countryCode: 'MX',
    lat: 19.4285,
    lon: -99.1277,
  },
  {
    id: 'sao-paulo',
    name: 'São Paulo',
    country: 'Brazil',
    countryCode: 'BR',
    lat: -23.5475,
    lon: -46.6361,
  },
  {
    id: 'buenos-aires',
    name: 'Buenos Aires',
    country: 'Argentina',
    countryCode: 'AR',
    lat: -34.6132,
    lon: -58.3772,
  },
];

/** Quick-pick buttons under the search box. */
export const WORLD_HOT_IDS = [
  'london',
  'new-york',
  'tokyo',
  'paris',
  'sydney',
  'los-angeles',
  'singapore',
  'berlin',
] as const;

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();

/** Match typed text against the baked cities: `sao paulo` finds São Paulo. */
export function matchWorldCity(query: string): WorldCity | undefined {
  const q = fold(query.replace(/,.*$/u, ''));
  if (q === '') return undefined;
  return (
    WORLD_CITIES.find((c) => fold(c.name) === q) ??
    WORLD_CITIES.find((c) => fold(c.name).startsWith(q))
  );
}

export function worldCityAsPlace(c: WorldCity): Place {
  return {
    id: -1 - WORLD_CITIES.indexOf(c),
    name: c.name,
    admin1: null,
    country: c.country,
    countryCode: c.countryCode,
    lat: c.lat,
    lon: c.lon,
    population: 0,
  };
}

/** `Portland, Oregon`, or just `Tokyo` when the region only repeats the name. */
export function placeLabelEn(p: Place): string {
  const admin = p.admin1;
  if (admin === null || admin === p.name || admin.startsWith(p.name)) return p.name;
  return `${p.name}, ${admin}`;
}

/**
 * The quieter second half of a suggestion: `Oregon, United States`,
 * `Chaozhou, Guangdong, China` for a county, or just `Japan`.
 */
export function placeDetailEn(p: Place): string | null {
  const parts: string[] = [];
  for (const x of [p.admin2, p.admin1, p.country]) {
    if (!x || x === p.name || parts.includes(x)) continue;
    parts.push(x);
  }
  return parts.length ? parts.join(', ') : null;
}
