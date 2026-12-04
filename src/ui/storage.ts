import type { Place } from '../domains/geocoding.ts';
import { isRecord, toNumber, toText } from '../lib/validate.ts';

/**
 * One key per edition. Also read by the inline script in each page, which
 * reserves the city card's space.
 */
export const LAST_CITY_KEY = 'retrocast:last-city';
export const LAST_CITY_KEY_EN = 'retrocast:en:last-city';

/** localStorage can throw (Safari private mode, WeChat quirks); never let that break the page. */
export function loadLastPlace(key = LAST_CITY_KEY): Place | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const v: unknown = JSON.parse(raw);
    if (!isRecord(v)) return null;
    const id = toNumber(v.id);
    const name = toText(v.name);
    const lat = toNumber(v.lat);
    const lon = toNumber(v.lon);
    if (id === null || name === null || lat === null || lon === null) return null;
    if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
    return {
      id,
      name,
      admin1: toText(v.admin1),
      admin2: toText(v.admin2),
      country: toText(v.country),
      countryCode: toText(v.countryCode),
      lat,
      lon,
      population: toNumber(v.population) ?? 0,
    };
  } catch {
    return null;
  }
}

export function saveLastPlace(place: Place, key = LAST_CITY_KEY): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(place));
  } catch {
    // Nothing to do; the next visit simply starts empty.
  }
}
