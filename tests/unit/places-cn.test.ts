import { describe, expect, it } from 'vitest';
import table from '../../data/cn-places.json';
import { placeDetail } from '../../src/domains/geocoding.ts';
import {
  editDistance,
  GUESS,
  parseCnTable,
  pinyinKey,
  searchCn,
  splitPinyin,
  tableLoader,
} from '../../src/domains/places-cn.ts';
import { placeDetailEn } from '../../src/en/cities.ts';
import { mergePlaces } from '../../src/ui/city.ts';

const t = parseCnTable(table);
const first = (q: string, lang: 'zh' | 'en' = 'zh') => searchCn(t, q, lang)[0]?.place;
const names = (q: string, lang: 'zh' | 'en' = 'zh') =>
  searchCn(t, q, lang).map((h) => h.place.name);

describe('the table of Chinese places', () => {
  it('holds every prefecture-level unit and the counties under them', () => {
    expect(t.places.length).toBeGreaterThan(3000);
    const prefectures = t.places.filter((r) => r[3] < 0);
    expect(prefectures.length).toBeGreaterThan(330);
    const outside = t.places.filter(
      ([, , , , lat, lon]) => !(lat > 3 && lat < 54 && lon > 73 && lon < 136),
    );
    expect(outside).toEqual([]);
  });

  it('rejects a malformed table', () => {
    expect(() => parseCnTable({ places: 'x' })).toThrow();
    expect(parseCnTable({ provinces: [], places: [['a', 'b', 0, -1, 'x', 1]] }).places).toEqual([]);
  });
});

describe('searching Chinese places', () => {
  it.each([
    ['潮州', '潮州', '广东'],
    ['汕尾', '汕尾', '广东'],
    ['揭阳', '揭阳', '广东'],
    ['三沙', '三沙', '海南'],
    ['儋州', '儋州', '海南'],
    ['延边', '延边朝鲜族自治州', '吉林'],
    ['阿勒泰', '阿勒泰', '新疆'],
    ['台北', '台北', '台湾'],
    ['臺北', '台北', '台湾'],
    ['潮州市', '潮州', '广东'],
    ['广东潮州', '潮州', '广东'],
    ['广东省揭阳市', '揭阳', '广东'],
    ['新疆维吾尔自治区乌鲁木齐', '乌鲁木齐', '新疆'],
    ['饶平', '饶平县', '广东 潮州'],
    ['海淀', '海淀区', '北京'],
    ['石河子', '石河子', '新疆'],
  ])('%s finds %s (%s)', (q, name, detail) => {
    const p = first(q);
    expect(p?.name).toBe(name);
    expect(p && placeDetail(p)).toBe(detail);
  });

  it.each([
    ['河北区', '河北区', '天津'],
    ['海南区', '海南区', '内蒙古 乌海'],
    ['海南藏族自治州', '海南藏族自治州', '青海'],
    ['河南蒙古族自治县', '河南蒙古族自治县', '青海 黄南藏族自治州'],
    ['河南县', '河南蒙古族自治县', '青海 黄南藏族自治州'],
    ['海南州', '海南藏族自治州', '青海'],
    ['天津河北区', '河北区', '天津'],
  ])('%s is a place of its own, not a province in front (%s, %s)', (q, name, detail) => {
    const p = first(q);
    expect(p?.name).toBe(name);
    expect(p && placeDetail(p)).toBe(detail);
  });

  it('finds nothing rather than a whole province when only a suffix is left', () => {
    expect(names('河北县')).toEqual([]);
  });

  it('finds Hong Kong and Macau on their own', () => {
    expect(first('香港')?.name).toBe('香港');
    expect(first('澳门')?.name).toBe('澳门');
    expect(first('澳門')?.name).toBe('澳门');
    const hk = first('香港');
    expect(hk && placeDetail(hk)).toBeNull();
  });

  it('completes partial input, cities before counties', () => {
    expect(names('潮')[0]).toBe('潮州');
    expect(names('乌鲁')[0]).toBe('乌鲁木齐');
    expect(names('呼伦')[0]).toBe('呼伦贝尔');
    expect(names('哈尔')[0]).toBe('哈尔滨');
  });

  it('forgives one wrong character', () => {
    expect(first('朝州')?.name).toBe('潮州');
    expect(first('揭杨')?.name).toBe('揭阳');
    expect(first('潮洲')?.name).toBe('潮州');
  });

  it('answers pinyin and English, with or without a typo', () => {
    expect(first('chaozhou')?.name).toBe('潮州');
    expect(first('Chao Zhou')?.name).toBe('潮州');
    expect(first('chaozou')?.name).toBe('潮州');
    expect(first('shanwei')?.name).toBe('汕尾');
    expect(first('xian')?.name).toBe('西安');
    expect(first('yanbian')?.name).toBe('延边朝鲜族自治州');
    expect(first('urumq')?.name).toBe('乌鲁木齐');
  });

  it('gives English names in the global edition', () => {
    const p = first('Chaozhou', 'en');
    expect(p?.name).toBe('Chaozhou');
    expect(p && placeDetailEn(p)).toBe('Guangdong, China');
    const county = first('Raoping', 'en');
    expect(county && placeDetailEn(county)).toBe('Chaozhou, Guangdong, China');
    const taipei = first('Taipei', 'en');
    expect(taipei && placeDetailEn(taipei)).toBe('Taiwan');
    expect(first('Altay', 'en')?.name).toMatch(/^Altay/);
    expect(first('Hong Kong', 'en')?.name).toBe('Hong Kong');
  });

  it('finds nothing for nonsense and keeps guesses out when a real match exists', () => {
    expect(searchCn(t, '', 'zh')).toEqual([]);
    expect(searchCn(t, 'x', 'zh')).toEqual([]);
    expect(searchCn(t, 'zzzzqqq', 'zh')).toEqual([]);
    expect(searchCn(t, '潮州', 'zh').every((h) => h.score < GUESS)).toBe(true);
    expect(searchCn(t, '潮', 'zh').length).toBeLessThanOrEqual(8);
  });
});

describe('loading the table', () => {
  const small = { default: { provinces: [['广东', 'Guangdong']], places: [] } };

  it('gives up on a load that stalls, and a later search gets it once it lands', async () => {
    let land: (m: typeof small) => void = () => {};
    const slow = new Promise<typeof small>((resolve) => {
      land = resolve;
    });
    let calls = 0;
    const load = tableLoader(() => {
      calls += 1;
      return slow;
    }, 20);
    const started = Date.now();
    await expect(load()).rejects.toThrow(/too long/);
    expect(Date.now() - started).toBeLessThan(1_000);
    land(small);
    await expect(load()).resolves.toMatchObject({ provinces: [['广东', 'Guangdong']] });
    expect(calls).toBe(1);
  });

  it('asks again after a load that failed', async () => {
    let calls = 0;
    const load = tableLoader(async () => {
      calls += 1;
      if (calls === 1) throw new Error('offline');
      return small;
    }, 1_000);
    await expect(load()).rejects.toThrow('offline');
    await expect(load()).resolves.toMatchObject({ places: [] });
    expect(calls).toBe(2);
  });
});

describe('helpers', () => {
  it('measures edit distance with a cap', () => {
    expect(editDistance('chaozhou', 'chaozou', 2)).toBe(1);
    expect(editDistance('abc', 'abc', 1)).toBe(0);
    expect(editDistance('abcdef', 'zzzzzz', 1)).toBe(2);
  });

  it('splits pinyin into one syllable per character', () => {
    expect(splitPinyin('chaozhou', 2)).toEqual(['chao', 'zhou']);
    expect(splitPinyin('xian', 2)).toEqual(['xi', 'an']);
    expect(splitPinyin('wulumuqi', 4)).toEqual(['wu', 'lu', 'mu', 'qi']);
    expect(splitPinyin('chaozhou', 1)).toBeNull();
    expect(splitPinyin('', 0)).toEqual([]);
  });

  it('keys pinyin without suffixes or apostrophes', () => {
    expect(pinyinKey("Xi'an")).toBe('xian');
    expect(pinyinKey('Raoping County')).toBe('raoping');
    expect(pinyinKey('Yanbian Korean Autonomous Prefecture')).toBe('yanbian');
  });

  it('merges a geocoder hit into the same table hit', () => {
    const base = { id: 1, admin1: null, country: null, countryCode: 'CN', population: 0 };
    const merged = mergePlaces([
      { ...base, name: '潮州', lat: 23.67, lon: 116.63 },
      { ...base, name: '潮州市', lat: 23.66, lon: 116.62 },
      { ...base, name: '潮州', lat: 22.55, lon: 120.54 },
    ]);
    expect(merged.map((p) => p.lat)).toEqual([23.67, 22.55]);
  });
});
