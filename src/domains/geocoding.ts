import { simplifyPlace } from '../lib/text.ts';
import { expectRecord, isRecord, toNumber, toText } from '../lib/validate.ts';

export interface Place {
  id: number;
  name: string;
  admin1: string | null;
  /** The prefecture above a county; only the local table of Chinese places knows it. */
  admin2?: string | null;
  country: string | null;
  countryCode: string | null;
  lat: number;
  lon: number;
  population: number;
}

export function geocodingUrl(query: string, count = 8, language = 'zh'): string {
  const params = new URLSearchParams({
    name: query.trim(),
    count: String(count),
    language,
    format: 'json',
  });
  return `https://geocoding-api.open-meteo.com/v1/search?${params.toString()}`;
}

/** Parse geocoding results, most populous first. No `results` key means nothing found. */
export function parseGeocoding(raw: unknown): Place[] {
  const root = expectRecord(raw, 'geocoding');
  if (root.error === true) throw new Error(`geocoding: ${String(root.reason ?? 'error')}`);
  if (!Array.isArray(root.results)) return [];
  const places: Place[] = [];
  for (const item of root.results) {
    if (!isRecord(item)) continue;
    const id = toNumber(item.id);
    const name = toText(item.name);
    const lat = toNumber(item.latitude);
    const lon = toNumber(item.longitude);
    if (id === null || name === null || lat === null || lon === null) continue;
    if (Math.abs(lat) > 90 || Math.abs(lon) > 180) continue;
    places.push({
      id,
      name,
      // GeoNames sometimes lists two spellings: `臺灣省 or 台灣省`.
      admin1: toText(item.admin1)?.split(' or ')[0]?.trim() || null,
      country: toText(item.country),
      countryCode: toText(item.country_code),
      lat,
      lon,
      population: Math.max(0, toNumber(item.population) ?? 0),
    });
  }
  // Stable sort keeps the API's own relevance order among equal populations.
  return places
    .map((p, i) => ({ p, i }))
    .sort((a, b) => b.p.population - a.p.population || a.i - b.i)
    .map(({ p }) => p);
}

/** `北京市` → `北京`, `新疆维吾尔自治区` → `新疆`, `广东省` → `广东`. */
export function shortRegion(zh: string): string {
  const s = zh
    .replace(/(壮族|回族|维吾尔)?自治区$/u, '')
    .replace(/(特别行政区|省|市|都|府|县)$/u, '')
    .trim();
  return s === '' ? zh : s;
}

/** Name of the place, used in the search box and as the card title. */
export function placeLabel(p: Place): string {
  return p.name;
}

/**
 * The quieter second half of a suggestion: where the place is, largest unit
 * first and without anything that only repeats the name. `成都` gets `四川`,
 * `饶平县` gets `广东 潮州`, `东京` gets `日本`; `北京` itself gets nothing.
 */
export function placeDetail(p: Place): string | null {
  const name = shortRegion(simplifyPlace(p.name));
  const parts: string[] = [];
  const add = (x: string | null | undefined) => {
    if (!x) return;
    const s = shortRegion(simplifyPlace(x));
    if (s.startsWith(name) || name.startsWith(s) || parts.includes(s)) return;
    parts.push(s);
  };
  if (p.countryCode !== 'CN') add(p.country);
  add(p.admin1);
  add(p.admin2);
  return parts.length ? parts.join(' ') : null;
}
