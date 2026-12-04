/**
 * Search the table of Chinese cities and counties in data/cn-places.json
 * (built from Wikidata, CC0, by scripts/build-cn-places.ts).
 *
 * Open-Meteo's geocoder only knows many Chinese cities by their full name with
 * 市 (`潮州市` finds Chaozhou, `潮州` finds nothing) and does not know
 * prefectures such as 延边 at all, so the city search looks here first. The
 * table also answers pinyin (`chaozhou`), partial input (`潮`, `乌鲁`), a
 * province in front (`广东潮州`), the short form of an autonomous area
 * (`延边州`, `河南县`), traditional characters (`臺北`) and one wrong
 * character or letter (`朝州`, `chaozou`).
 */
import { simplifyPlace } from '../lib/text.ts';
import { isRecord } from '../lib/validate.ts';
import type { Place } from './geocoding.ts';

/** `[zh, en, province index, prefecture row or -1, lat, lon]` */
export type CnRow = readonly [string, string, number, number, number, number];

export interface CnTable {
  provinces: readonly (readonly [string, string])[];
  places: readonly CnRow[];
}

export interface CnHit {
  place: Place;
  /**
   * 0 exact, 0.5 exact without 市/县/区, 1 prefix, 2 contains; from GUESS up a
   * slip: 3 a same-sounding character or a letter off, 4 any one character off.
   */
  score: number;
}

export const GUESS = 3;

const isRow = (r: unknown): r is CnRow =>
  Array.isArray(r) &&
  r.length === 6 &&
  typeof r[0] === 'string' &&
  typeof r[1] === 'string' &&
  Number.isInteger(r[2]) &&
  Number.isInteger(r[3]) &&
  Number.isFinite(r[4]) &&
  Number.isFinite(r[5]);

export function parseCnTable(raw: unknown): CnTable {
  if (!isRecord(raw) || !Array.isArray(raw.provinces) || !Array.isArray(raw.places)) {
    throw new Error('cn-places: bad table');
  }
  const provinces = raw.provinces.filter(
    (p): p is [string, string] =>
      Array.isArray(p) && typeof p[0] === 'string' && typeof p[1] === 'string',
  );
  return { provinces, places: raw.places.filter(isRow) };
}

/** On a flaky connection the table may stall; the search then goes on with the geocoder alone. */
export const TABLE_TIMEOUT_MS = 3_000;

/**
 * Load the table once. A load that fails is tried again on the next call; a
 * load still running after `timeoutMs` is given up on for this call but left
 * to finish, so a later search can use it.
 */
export function tableLoader(
  load: () => Promise<{ default: unknown }>,
  timeoutMs: number,
): () => Promise<CnTable> {
  let pending: Promise<CnTable> | null = null;
  return () => {
    pending ??= load()
      .then((m) => parseCnTable(m.default))
      .catch((e: unknown) => {
        pending = null;
        throw e;
      });
    const table = pending;
    return new Promise<CnTable>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error(`cn-places: took too long (over ${timeoutMs} ms)`)),
        timeoutMs,
      );
      table.then(resolve, reject).finally(() => clearTimeout(timer));
    });
  };
}

/** The table is ~60 KB gzipped, so it is fetched on the first search, not on page load. */
export const loadCnTable = tableLoader(() => import('../../data/cn-places.json'), TABLE_TIMEOUT_MS);

const CJK = /\p{Script=Han}/u;

/** `潮州市` and `饶平县` both answer to `潮州` and `饶平`. */
const ZH_SUFFIX =
  /(市|县|区|旗|盟|地区|林区|特区|(?:[\p{Script=Han}]{1,6}族)*自治[州县旗]|自治县|自治旗|自治州)$/u;

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');

/** `Yanbian Korean Autonomous Prefecture` → `yanbian`; `Xi'an` → `xian`. */
const EN_SUFFIX =
  /\s+(?:(?:[A-Z][a-z]+\s+)*Autonomous\b.*|County|District|City|Prefecture|League|Banner|Forestry District|Special District|New Area)$/u;

export const pinyinKey = (en: string): string => fold(en.replace(EN_SUFFIX, ''));

/** Levenshtein distance, stopping early once it passes `max`. */
export function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(
        (prev[j] ?? 0) + 1,
        (cur[j - 1] ?? 0) + 1,
        (prev[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      cur.push(v);
      best = Math.min(best, v);
    }
    if (best > max) return max + 1;
    prev = cur;
  }
  return prev[b.length] ?? max + 1;
}

const INITIALS = ['', 'b', 'p', 'm', 'f', 'd', 't', 'n', 'l', 'g', 'k', 'h', 'j', 'q', 'x'];
const FINALS =
  'a o e i u v ai ei ui ao ou iu ie ue ve er an en in un vn ang eng ing ong ia iao ian iang iong ua uo uai uan uang'.split(
    ' ',
  );
/** A loose superset of pinyin syllables; splitting a name into exactly one per character keeps it honest. */
const SYLLABLES = new Set(
  [...INITIALS, 'zh', 'ch', 'sh', 'r', 'z', 'c', 's', 'y', 'w'].flatMap((i) =>
    FINALS.map((f) => i + f),
  ),
);

/** Split `chaozhou` into `chao zhou` for a two-character name, or null. */
export function splitPinyin(key: string, parts: number): string[] | null {
  if (parts === 0) return key === '' ? [] : null;
  for (let len = Math.min(6, key.length); len >= 1; len--) {
    const head = key.slice(0, len);
    if (!SYLLABLES.has(head)) continue;
    const rest = splitPinyin(key.slice(len), parts - 1);
    if (rest) return [head, ...rest];
  }
  return null;
}

interface Sounds {
  /** Pinyin of each row's short name, one syllable per character, when it splits cleanly. */
  rows: (string[] | null)[];
  /** Every reading seen for a character across the table. */
  chars: Map<string, Set<string>>;
}

const soundsCache = new WeakMap<CnTable, Sounds>();

const shortZh = (name: string) => {
  const short = name.replace(ZH_SUFFIX, '');
  return [...short].length >= 2 ? short : name;
};

/** Learn how each character sounds from the names whose pinyin the table already has. */
function soundsOf(t: CnTable): Sounds {
  const cached = soundsCache.get(t);
  if (cached) return cached;
  const chars = new Map<string, Set<string>>();
  const rows = t.places.map(([zh, en]) => {
    const cs = [...shortZh(zh)];
    const syl = splitPinyin(pinyinKey(en), cs.length);
    if (!syl) return null;
    cs.forEach((c, i) => {
      const set = chars.get(c) ?? new Set<string>();
      set.add(syl[i] ?? '');
      chars.set(c, set);
    });
    return syl;
  });
  const sounds = { rows, chars };
  soundsCache.set(t, sounds);
  return sounds;
}

function zhScore(name: string, q: string, sounds: Sounds, row: number): number | null {
  if (name === q) return 0;
  const short = shortZh(name);
  if (short === q && [...short].length >= 2) return 0.5;
  // An autonomous prefecture or county goes by its name and the last character: 海南州, 河南县.
  if (
    [...q].length >= 3 &&
    /自治[州县旗]$/u.test(name) &&
    q.endsWith(name.slice(-1)) &&
    name.startsWith(q.slice(0, -1))
  ) {
    return 0.5;
  }
  if (name.startsWith(q)) return 1;
  if (name.includes(q)) return 2;
  const a = [...short];
  const b = [...q];
  if (b.length < 2 || a.length !== b.length) return null;
  let diff = 0;
  let sameSound = true;
  const syl = sounds.rows[row];
  for (let i = 0; i < a.length; i++) {
    if (a[i] === b[i]) continue;
    diff++;
    const heard = sounds.chars.get(b[i] ?? '');
    if (!syl || !heard?.has(syl[i] ?? '')) sameSound = false;
  }
  // The usual slip is the input method's other character with the same sound: 朝州 for 潮州.
  if (diff >= 1 && diff <= 2 && sameSound) return 3;
  if (diff === 1) return 4;
  return null;
}

function enScore(en: string, q: string): number | null {
  const key = pinyinKey(en);
  const full = fold(en);
  if (key === '' || q === '') return null;
  if (key === q || full === q) return 0;
  if (key.startsWith(q) || full.startsWith(q)) return 1;
  if (q.length >= 4) {
    const max = q.length >= 7 ? 2 : 1;
    if (editDistance(key, q, max) <= max) return 3;
  }
  return null;
}

export type CnLang = 'zh' | 'en';

function toPlace(t: CnTable, i: number, lang: CnLang): Place {
  const [zh, en, prov, pref, lat, lon] = t.places[i] as CnRow;
  const province = t.provinces[prov];
  const parent = pref >= 0 ? t.places[pref] : undefined;
  const zhProvince = province?.[0] ?? null;
  const enProvince = province?.[1] ?? null;
  // Hong Kong, Macau and Taiwan are named on their own; the mainland gets a country in English.
  const ownName = zhProvince === '香港' || zhProvince === '澳门' || zhProvince === '台湾';
  if (lang === 'zh') {
    return {
      id: -1000 - i,
      name: zh,
      admin1: zhProvince === zh ? null : zhProvince,
      admin2: parent?.[0] ?? null,
      country: '中国',
      countryCode: 'CN',
      lat,
      lon,
      population: 0,
    };
  }
  return {
    id: -1000 - i,
    name: en,
    admin1: enProvince === en ? null : enProvince,
    admin2: parent?.[1] ?? null,
    country: ownName ? null : 'China',
    countryCode: ownName ? null : 'CN',
    lat,
    lon,
    population: 0,
  };
}

interface Hit {
  i: number;
  score: number;
  county: boolean;
  len: number;
}

function scoreRows(t: CnTable, q: string, latin: boolean, province: number | null): Hit[] {
  const sounds = soundsOf(t);
  const hits: Hit[] = [];
  t.places.forEach((row, i) => {
    if (province !== null && row[2] !== province) return;
    const score = latin ? enScore(row[1], q) : zhScore(row[0], q, sounds, i);
    if (score === null) return;
    hits.push({ i, score, county: row[3] >= 0, len: [...row[0]].length });
  });
  return hits;
}

/** `潮州市` → `潮州`, but `吉林市` keeps two characters. */
const trimShi = (q: string) => (q.length > 2 && q.endsWith('市') ? q.slice(0, -1) : q);

/** What is left once an administrative suffix is all that follows the province: `河北县`. */
const ONLY_SUFFIX = /^(市|县|区|州|旗|盟)$/u;

/** `广东潮州` and `广东省潮州市` → the province and `潮州`, or null. */
function provinceInFront(t: CnTable, q: string): { province: number; rest: string } | null {
  for (const [i, [zh]] of t.provinces.entries()) {
    const m = new RegExp(`^${zh}(省|市|(?:[\\p{Script=Han}]{1,4}族?)?自治区)?`, 'u').exec(q);
    if (m && q.length > m[0].length) {
      const rest = q.slice(m[0].length);
      return ONLY_SUFFIX.test(rest) ? null : { province: i, rest };
    }
  }
  return null;
}

/** Best matches first: score, then cities before counties, then shorter names. */
export function searchCn(t: CnTable, query: string, lang: CnLang, limit = 8): CnHit[] {
  const raw = query.trim().replace(/\s+/g, '');
  if (raw === '') return [];
  const latin = !CJK.test(raw);
  let hits: Hit[];
  if (latin) {
    const q = fold(raw);
    if (q.length < 2) return [];
    hits = scoreRows(t, q, true, null);
  } else {
    const q = simplifyPlace(raw);
    hits = scoreRows(t, trimShi(q), false, null);
    // `广东潮州`: a province in front narrows the search. Only when the whole
    // name finds nothing good, though: 河北区 is in Tianjin, 海南藏族自治州 in Qinghai.
    const front = hits.some((h) => h.score <= 1) ? null : provinceInFront(t, q);
    if (front) {
      const narrowed = scoreRows(t, trimShi(front.rest), false, front.province);
      if (narrowed.length > 0) hits = narrowed;
    }
  }
  hits.sort(
    (a, b) =>
      a.score - b.score || Number(a.county) - Number(b.county) || a.len - b.len || a.i - b.i,
  );
  // A slip is only a guess: keep guesses out when there is a real match, and weaker guesses out behind better ones.
  const best = hits[0]?.score ?? GUESS;
  return hits
    .filter((h) => h.score < GUESS || h.score === best)
    .slice(0, limit)
    .map((h) => ({ place: toPlace(t, h.i, lang), score: h.score }));
}
