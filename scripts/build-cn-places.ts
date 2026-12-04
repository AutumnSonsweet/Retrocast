/**
 * Rebuild data/cn-places.json, the table the city search looks in first:
 *
 *   node scripts/build-cn-places.ts
 *
 * Every prefecture- and county-level division of China (plus Hong Kong, Macau
 * and Taiwan's cities and counties) with its coordinates and its Chinese and
 * English names, taken from Wikidata (CC0 1.0, no attribution required). Run
 * by hand when the map changes; the result is committed, the build never
 * touches the network.
 */
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { shortRegion } from '../src/domains/geocoding.ts';

const ENDPOINT = 'https://query.wikidata.org/sparql';
const OUT = resolve(import.meta.dirname, '../data/cn-places.json');

/** Province-level units. Only the municipalities and SARs are places in their own right. */
const PROVINCE_CLASSES = ['Q1615742', 'Q57362'];
const MUNICIPALITY_CLASSES = ['Q1208802', 'Q779415'];
/** Prefecture level: cities, autonomous prefectures, prefectures, leagues; Taiwan's top tier. */
const PREFECTURE_CLASSES = [
  'Q748149',
  'Q788104',
  'Q1045608',
  'Q288653',
  'Q2225003',
  'Q83020',
  'Q706447',
];
/** County level: cities, counties, autonomous counties, banners, districts, forest and special districts. */
const COUNTY_CLASSES = [
  'Q1070990',
  'Q1289426',
  'Q1336099',
  'Q806869',
  'Q834614',
  'Q1065118',
  'Q4259749',
  'Q2301018',
];

interface Row {
  qid: string;
  zh: string;
  en: string;
  lat: number;
  lon: number;
  ups: string[];
}

const qidOf = (uri: string) => uri.slice(uri.lastIndexOf('/') + 1);

async function query(cls: string): Promise<Row[]> {
  const sparql = `
SELECT ?item (SAMPLE(?c) AS ?coord) (SAMPLE(?zhcn) AS ?z1) (SAMPLE(?zhhans) AS ?z2) (SAMPLE(?zhany) AS ?z3)
       (SAMPLE(?enl) AS ?en) (GROUP_CONCAT(DISTINCT ?up; separator=" ") AS ?ups) WHERE {
  ?item p:P31 ?st . ?st ps:P31 wd:${cls} .
  FILTER NOT EXISTS { ?st pq:P582 ?ended }
  FILTER NOT EXISTS { ?item wdt:P576 ?dissolved }
  ?item wdt:P625 ?c .
  OPTIONAL { ?item rdfs:label ?zhcn . FILTER(LANG(?zhcn) = "zh-cn") }
  OPTIONAL { ?item rdfs:label ?zhhans . FILTER(LANG(?zhhans) = "zh-hans") }
  OPTIONAL { ?item rdfs:label ?zhany . FILTER(LANG(?zhany) = "zh") }
  OPTIONAL { ?item rdfs:label ?enl . FILTER(LANG(?enl) = "en") }
  OPTIONAL { ?item wdt:P131 ?up }
} GROUP BY ?item`;
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/sparql-results+json',
        'User-Agent': 'retrocast-place-table/1.0 (https://github.com/AutumnSonsweet/Retrocast)',
      },
      body: new URLSearchParams({ query: sparql }),
    });
    if (res.ok) {
      const json = (await res.json()) as {
        results: { bindings: Record<string, { value: string } | undefined>[] };
      };
      const rows: Row[] = [];
      for (const b of json.results.bindings) {
        const point = /Point\(([-\d.]+) ([-\d.]+)\)/.exec(b.coord?.value ?? '');
        const zh = b.z1?.value ?? b.z2?.value ?? b.z3?.value;
        if (!point || !zh || !b.item) continue;
        rows.push({
          qid: qidOf(b.item.value),
          zh,
          en: b.en?.value ?? '',
          lon: Number(point[1]),
          lat: Number(point[2]),
          ups: (b.ups?.value ?? '').split(' ').filter(Boolean).map(qidOf),
        });
      }
      return rows;
    }
    if (attempt >= 4) throw new Error(`${cls}: HTTP ${res.status}`);
    await new Promise((r) => setTimeout(r, 5_000 * attempt));
  }
}

async function queryAll(classes: readonly string[]): Promise<Row[]> {
  const out: Row[] = [];
  for (const cls of classes) {
    const rows = await query(cls);
    console.log(`  ${cls}: ${rows.length}`);
    out.push(...rows);
  }
  return out;
}

/** `潮州市` → `潮州`; counties, districts and prefectures keep their suffix. */
function shortName(zh: string): string {
  const s = zh.replace(/市$/u, '');
  return [...s].length >= 2 ? s : zh;
}

const enShort = (en: string) =>
  en
    .replace(/\s+(Province|Municipality|Special Administrative Region|Autonomous Region)$/u, '')
    .replace(/^(.+?)\s+(Zhuang|Hui|Uyghur|Uygur)$/u, '$1')
    .trim();

const round = (n: number) => Math.round(n * 100) / 100;

async function main(): Promise<void> {
  console.log('provinces');
  const provinces = await queryAll(PROVINCE_CLASSES);
  console.log('municipalities');
  // The class also holds Nanjing and a few foreign capitals from other eras.
  const municipalities = (await queryAll(MUNICIPALITY_CLASSES)).filter((r) =>
    /^(北京|上海|天津|重庆|香港|澳门)/u.test(r.zh),
  );
  console.log('prefectures');
  const prefectures = await queryAll(PREFECTURE_CLASSES);
  console.log('counties');
  const counties = await queryAll(COUNTY_CLASSES);

  // Province table: real provinces and autonomous regions, then the municipalities and SARs.
  const provList: [string, string][] = [];
  const provIndex = new Map<string, number>();
  for (const r of [...provinces, ...municipalities]) {
    if (provIndex.has(r.qid)) continue;
    provIndex.set(r.qid, provList.length);
    provList.push([shortRegion(r.zh), enShort(r.en)]);
  }
  const taiwan = provinces.find((r) => /^[台臺][湾灣]/u.test(r.zh));
  const taiwanIndex = taiwan ? provIndex.get(taiwan.qid) : undefined;

  const rows = new Map<string, Row>();
  for (const r of [...prefectures, ...counties]) if (!rows.has(r.qid)) rows.set(r.qid, r);
  const prefectureIds = new Set(prefectures.map((r) => r.qid));

  /** Walk up "located in" until a province-level unit turns up. */
  const provinceOf = (qid: string, depth = 0): number | undefined => {
    const direct = provIndex.get(qid);
    if (direct !== undefined) return direct;
    const r = rows.get(qid);
    if (!r || depth > 4) return undefined;
    for (const up of r.ups) {
      const p = provinceOf(up, depth + 1);
      if (p !== undefined) return p;
    }
    // Taiwan's cities and counties point at the Republic of China, not at a province.
    const inTaiwan = r.lat > 21.5 && r.lat < 26.5 && r.lon > 118 && r.lon < 122.5;
    if (inTaiwan && depth === 0 && prefectureIds.has(qid)) return taiwanIndex;
    return undefined;
  };

  /** place rows: [zh, en, province index, prefecture row index or -1, lat, lon] */
  type Out = [string, string, number, number, number, number];
  const places: Out[] = [];
  const placeIndex = new Map<string, number>();
  const seen = new Set<string>();
  const add = (r: Row, prov: number, pref: number) => {
    if (placeIndex.has(r.qid)) return;
    const name = shortName(r.zh);
    const key = `${name}|${prov}|${pref}`;
    // One entry per name and spot: the same county can sit under two parents.
    const twin = places.some(
      (p) => p[0] === name && Math.abs(p[4] - r.lat) < 0.1 && Math.abs(p[5] - r.lon) < 0.1,
    );
    if (seen.has(key) || twin) return;
    seen.add(key);
    placeIndex.set(r.qid, places.length);
    places.push([name, r.en, prov, pref, round(r.lat), round(r.lon)]);
  };

  for (const r of municipalities) add(r, provIndex.get(r.qid) ?? -1, -1);
  let dropped = 0;
  for (const r of prefectures) {
    const prov = provinceOf(r.qid);
    if (prov === undefined) dropped++;
    else add(r, prov, -1);
  }
  for (const r of counties) {
    const prov = provinceOf(r.qid);
    if (prov === undefined) {
      dropped++;
      continue;
    }
    const prefQid = r.ups.find((up) => prefectureIds.has(up) && placeIndex.has(up));
    add(r, prov, prefQid ? (placeIndex.get(prefQid) ?? -1) : -1);
  }
  console.log(
    `${provList.length} provinces, ${places.length} places (${dropped} without a province dropped)`,
  );
  const body = {
    source: 'Wikidata (https://www.wikidata.org/), CC0 1.0. Built by scripts/build-cn-places.ts.',
    columns: ['zh', 'en', 'province', 'prefecture', 'lat', 'lon'],
    provinces: provList,
    places,
  };
  await writeFile(
    OUT,
    `{\n"source":${JSON.stringify(body.source)},\n"columns":${JSON.stringify(body.columns)},\n"provinces":${JSON.stringify(body.provinces)},\n"places":[\n${places.map((p) => JSON.stringify(p)).join(',\n')}\n]}\n`,
    'utf8',
  );
  console.log(`written to ${OUT}`);
}

main().catch((e: unknown) => {
  console.error(e);
  process.exitCode = 1;
});
