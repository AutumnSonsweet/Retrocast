import type { Place } from './geocoding.ts';

/**
 * The 32 cities baked every day: 31 provincial capitals plus Shenzhen.
 * Coordinates come from Open-Meteo geocoding (GeoNames).
 */

export interface City {
  id: string;
  name: string;
  province: string;
  lat: number;
  lon: number;
}

export const CITIES: readonly City[] = [
  { id: 'beijing', name: '北京', province: '北京市', lat: 39.9075, lon: 116.3972 },
  { id: 'tianjin', name: '天津', province: '天津市', lat: 39.1422, lon: 117.1767 },
  { id: 'shanghai', name: '上海', province: '上海市', lat: 31.2222, lon: 121.4581 },
  { id: 'chongqing', name: '重庆', province: '重庆市', lat: 29.5603, lon: 106.5577 },
  { id: 'shijiazhuang', name: '石家庄', province: '河北省', lat: 38.0414, lon: 114.4786 },
  { id: 'taiyuan', name: '太原', province: '山西省', lat: 37.8694, lon: 112.5603 },
  { id: 'shenyang', name: '沈阳', province: '辽宁省', lat: 41.7922, lon: 123.4328 },
  { id: 'changchun', name: '长春', province: '吉林省', lat: 43.88, lon: 125.3228 },
  { id: 'harbin', name: '哈尔滨', province: '黑龙江省', lat: 45.75, lon: 126.65 },
  { id: 'nanjing', name: '南京', province: '江苏省', lat: 32.0617, lon: 118.7778 },
  { id: 'hangzhou', name: '杭州', province: '浙江省', lat: 30.2936, lon: 120.1614 },
  { id: 'hefei', name: '合肥', province: '安徽省', lat: 31.8639, lon: 117.2808 },
  { id: 'fuzhou', name: '福州', province: '福建省', lat: 26.0614, lon: 119.3061 },
  { id: 'nanchang', name: '南昌', province: '江西省', lat: 28.684, lon: 115.8531 },
  { id: 'jinan', name: '济南', province: '山东省', lat: 36.6683, lon: 116.9972 },
  { id: 'zhengzhou', name: '郑州', province: '河南省', lat: 34.7578, lon: 113.6486 },
  { id: 'wuhan', name: '武汉', province: '湖北省', lat: 30.5833, lon: 114.2667 },
  { id: 'changsha', name: '长沙', province: '湖南省', lat: 28.1987, lon: 112.9709 },
  { id: 'guangzhou', name: '广州', province: '广东省', lat: 23.1167, lon: 113.25 },
  { id: 'shenzhen', name: '深圳', province: '广东省', lat: 22.5455, lon: 114.0683 },
  { id: 'haikou', name: '海口', province: '海南省', lat: 20.0458, lon: 110.3417 },
  { id: 'chengdu', name: '成都', province: '四川省', lat: 30.6667, lon: 104.0667 },
  { id: 'guiyang', name: '贵阳', province: '贵州省', lat: 26.5833, lon: 106.7167 },
  { id: 'kunming', name: '昆明', province: '云南省', lat: 25.0389, lon: 102.7183 },
  { id: 'xian', name: '西安', province: '陕西省', lat: 34.2583, lon: 108.9286 },
  { id: 'lanzhou', name: '兰州', province: '甘肃省', lat: 36.057, lon: 103.8399 },
  { id: 'xining', name: '西宁', province: '青海省', lat: 36.6255, lon: 101.7574 },
  { id: 'hohhot', name: '呼和浩特', province: '内蒙古自治区', lat: 40.8106, lon: 111.6522 },
  { id: 'nanning', name: '南宁', province: '广西壮族自治区', lat: 22.8167, lon: 108.3167 },
  { id: 'lhasa', name: '拉萨', province: '西藏自治区', lat: 29.65, lon: 91.1 },
  { id: 'yinchuan', name: '银川', province: '宁夏回族自治区', lat: 38.4681, lon: 106.2731 },
  { id: 'urumqi', name: '乌鲁木齐', province: '新疆维吾尔自治区', lat: 43.801, lon: 87.6005 },
];

/** Quick-pick buttons under the search box. */
export const HOT_CITY_IDS = [
  'beijing',
  'shanghai',
  'guangzhou',
  'shenzhen',
  'chengdu',
  'hangzhou',
  'wuhan',
  'xian',
] as const;

export function cityById(id: string): City | undefined {
  return CITIES.find((c) => c.id === id);
}

/** Great-circle distance in km. */
export function distanceKm(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const rad = Math.PI / 180;
  const dLat = (bLat - aLat) * rad;
  const dLon = (bLon - aLon) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export interface LatLon {
  lat: number;
  lon: number;
}

/** The closest place in a pool, or null for an empty pool. */
export function nearestOf<T extends LatLon>(
  lat: number,
  lon: number,
  pool: readonly T[],
): T | null {
  let best: T | null = null;
  let bestKm = Number.POSITIVE_INFINITY;
  for (const c of pool) {
    const km = distanceKm(lat, lon, c.lat, c.lon);
    if (km < bestKm) {
      bestKm = km;
      best = c;
    }
  }
  return best;
}

export function nearestCity(lat: number, lon: number, pool: readonly City[] = CITIES): City | null {
  return nearestOf(lat, lon, pool);
}

/** Match typed text against the baked cities, e.g. "北京市" or "北京". */
export function matchCityByName(query: string): City | undefined {
  const q = query.trim().replace(/(市|省|自治区)$/u, '');
  if (q === '') return undefined;
  return CITIES.find((c) => c.name === q) ?? CITIES.find((c) => c.name.startsWith(q));
}

/** A baked city as a search result, so it can go through the same path as a geocoded one. */
export function cityAsPlace(c: City): Place {
  return {
    id: -1 - CITIES.indexOf(c),
    name: c.name,
    admin1: c.province,
    country: '中国',
    countryCode: 'CN',
    lat: c.lat,
    lon: c.lon,
    population: 0,
  };
}
