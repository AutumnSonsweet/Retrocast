/**
 * Maps API URLs to the real responses saved in tests/fixtures, so the
 * pipeline can run offline: in unit tests and to build demo data for CI.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { HttpError } from '../src/lib/http.ts';

const DIR = resolve(import.meta.dirname, '../tests/fixtures');

export type Route = [RegExp, string | (() => unknown)];

export function readFixture(path: string): unknown {
  return JSON.parse(readFileSync(resolve(DIR, path), 'utf8')) as unknown;
}

export const FIXTURE_ROUTES: readonly Route[] = [
  // The global edition asks for the UTC day, the Chinese one for Beijing's.
  [/api\.open-meteo\.com.*timezone=GMT/, 'open-meteo/forecast-world.json'],
  [/api\.open-meteo\.com/, 'open-meteo/forecast-cities.json'],
  [/kline\/get\?secid=1\.000001/, 'eastmoney/kline-000001.json'],
  [/kline\/get\?secid=1\.000300/, 'eastmoney/kline-000300.json'],
  [/indexCode=000300/, 'csindex/perf-000300.json'],
  [/indexCode=000001/, 'csindex/perf-000001.json'],
  [
    /frankfurter\.dev\/v2\/rates\?base=EUR&quotes=USD%2C.*providers=ECB/,
    'frankfurter/ecb-EUR.json',
  ],
  [
    /frankfurter\.dev\/v2\/rates\?base=USD&quotes=CNY&.*providers=CFETS/,
    'frankfurter/cfets-USD.json',
  ],
  [
    /frankfurter\.dev\/v2\/rates\?base=EUR&quotes=CNY&.*providers=CFETS/,
    'frankfurter/cfets-EUR.json',
  ],
  [
    /frankfurter\.dev\/v2\/rates\?base=JPY&quotes=CNY&.*providers=CFETS/,
    'frankfurter/cfets-JPY.json',
  ],
  [
    /frankfurter\.dev\/v2\/rates\?base=HKD&quotes=CNY&.*providers=CFETS/,
    'frankfurter/cfets-HKD.json',
  ],
  [
    /frankfurter\.dev\/v2\/rates\?base=GBP&quotes=CNY&.*providers=CFETS/,
    'frankfurter/cfets-GBP.json',
  ],
  [/getTopicZTPool.*date=20261203/, 'eastmoney/ztpool-20261203.json'],
  [/getTopicZTPool/, 'eastmoney/ztpool-20261128.json'],
  [/cwl\.gov\.cn/, 'cwl/ssq.json'],
  [/eventspastleague\.php\?id=4328/, 'thesportsdb/pastleague-4328.json'],
  [/eventspastleague\.php\?id=4335/, 'thesportsdb/pastleague-4335.json'],
  [/eventspastleague\.php\?id=4332/, 'thesportsdb/pastleague-4332.json'],
  [/eventspastleague\.php\?id=4331/, 'thesportsdb/pastleague-4331.json'],
  [/eventspastleague\.php\?id=4334/, 'thesportsdb/pastleague-4334.json'],
  [/eventspastleague\.php\?id=4480/, 'thesportsdb/pastleague-4480.json'],
  [/eventspastleague\.php\?id=4359/, 'thesportsdb/pastleague-4359.json'],
  [/eventsround\.php\?id=4328&r=13/, 'thesportsdb/round-4328-13.json'],
  [/eventsround\.php\?id=4335&r=23/, 'thesportsdb/round-4335-23.json'],
  [/eventsround\.php\?id=4332&r=13/, 'thesportsdb/round-4332-13.json'],
  [/eventsround\.php\?id=4331&r=11/, 'thesportsdb/round-4331-11.json'],
  [/eventsround\.php\?id=4334&r=12/, 'thesportsdb/round-4334-12.json'],
  [/eventsround\.php\?id=4480&r=5/, 'thesportsdb/round-4480-5.json'],
  [/eventsround\.php\?id=4359&r=30/, 'thesportsdb/round-4359-30.json'],
  [/finance\/chart\/%5EGSPC/, 'yahoo/chart-GSPC.json'],
  [/finance\/chart\/%5EDJI/, 'yahoo/chart-DJI.json'],
  [/finance\/chart\/%5EIXIC/, 'yahoo/chart-IXIC.json'],
  [/finance\/chart\/%5EFTSE/, 'yahoo/chart-FTSE.json'],
  [/finance\/chart\/%5EGDAXI/, 'yahoo/chart-GDAXI.json'],
  [/finance\/chart\/%5EN225/, 'yahoo/chart-N225.json'],
  [/nba\/scoreboard\?dates=20261202/, 'espn/nba-20261202.json'],
  [/nba\/scoreboard\?dates=20261203/, 'espn/nba-20261203.json'],
  [/data\.ny\.gov\/resource\/d6yy-54nr/, 'ny-lottery/powerball.json'],
  [/data\.ny\.gov\/resource\/5xaw-6ayf/, 'ny-lottery/megamillions.json'],
  [/api\.nobelprize\.org/, 'nobel/latest.json'],
];

/** A `get` that serves fixtures by URL pattern; anything unrouted answers 503. */
export function fixtureGet(
  routes: readonly Route[] = FIXTURE_ROUTES,
): (url: string) => Promise<unknown> {
  return async (url: string) => {
    for (const [pattern, target] of routes) {
      if (pattern.test(url)) return typeof target === 'string' ? readFixture(target) : target();
    }
    throw new HttpError(503, url);
  };
}
