import { describe, expect, it } from 'vitest';
import {
  footballTemplatesEn,
  noMatchTemplatesEn,
  singleMatchTemplatesEn,
} from '../../src/en/templates/football.ts';
import { fxTemplatesEn } from '../../src/en/templates/fx.ts';
import { lotteryTemplatesEn } from '../../src/en/templates/lottery.ts';
import { marketsTemplates } from '../../src/en/templates/markets.ts';
import { nbaTemplates, noGameTemplates, singleGameTemplates } from '../../src/en/templates/nba.ts';
import { nobelTemplates } from '../../src/en/templates/nobel.ts';
import { cityWeatherTemplatesEn, worldWeatherTemplates } from '../../src/en/templates/weather.ts';
import { EN } from '../../src/i18n/en.ts';
import type { Lines, Template } from '../../src/templates/types.ts';

type AnyTemplate = Template<never>;
const as = <C>(t: AnyTemplate) => t as unknown as Template<C>;

const football = {
  date: 'Wednesday, December 2',
  count: '10',
  leagues: 'the Premier League and La Liga',
  hlLeague: 'the Premier League',
  headline: 'Chelsea 2–1 Crystal Palace',
  others: 'the other 9 matches',
};

const nba = {
  date: 'Wednesday, December 2',
  count: '11',
  closest: 'the Minnesota Timberwolves beat the LA Clippers 124–122',
  biggest: 'the Philadelphia 76ers beat the Denver Nuggets by 16',
};

const sets: Record<string, { list: readonly AnyTemplate[]; render: (t: AnyTemplate) => Lines }> = {
  cityWeather: {
    list: cityWeatherTemplatesEn,
    render: (t) =>
      as<Parameters<(typeof cityWeatherTemplatesEn)[number]>[0]>(t)({
        date: 'Thursday, December 3',
        place: 'London',
        sky: 'light rain',
        low: '4.1°C (39°F)',
        high: '9.8°C (50°F)',
        wind: 'southwest winds up to 31 km/h',
        rain: '2.4 mm of precipitation',
      }),
  },
  worldWeather: {
    list: worldWeatherTemplates,
    render: (t) =>
      as<Parameters<(typeof worldWeatherTemplates)[number]>[0]>(t)({
        date: 'Thursday, December 3',
        count: '32',
        cold: 'Moscow',
        coldLow: '−5.9°C (21°F)',
        hot: 'Sydney',
        hotHigh: '37.9°C (100°F)',
        wide: 'Mexico City',
        wideRange: '14.5°C (26°F)',
      }),
  },
  markets: {
    list: marketsTemplates,
    render: (t) =>
      as<Parameters<(typeof marketsTemplates)[number]>[0]>(t)({
        date: 'Thursday, December 3',
        lead: 'the S&P 500 closed at 7,405.98, up 0.06%',
        elsewhere: ' Elsewhere, the Nikkei 225 had the best day of the six, up 1.61%.',
      }),
  },
  fx: {
    list: fxTemplatesEn,
    render: (t) =>
      as<Parameters<(typeof fxTemplatesEn)[number]>[0]>(t)({
        date: 'Thursday, December 3',
        facts: 'the euro was set at 1.0827 US dollars, down 0.27% from the day before',
      }),
  },
  football: {
    list: footballTemplatesEn,
    render: (t) => as<typeof football>(t)(football),
  },
  singleMatch: {
    list: singleMatchTemplatesEn,
    render: (t) =>
      as<typeof football>(t)({
        ...football,
        date: 'Thursday, December 3',
        count: 'one',
        leagues: 'the Premier League',
        headline: 'Tottenham Hotspur 1–1 Fulham',
        others: '',
      }),
  },
  noMatch: {
    list: noMatchTemplatesEn,
    render: (t) =>
      as<{ date: string; leagues: string }>(t)({
        date: 'Tuesday, December 1',
        leagues: 'the leagues we follow',
      }),
  },
  nba: { list: nbaTemplates, render: (t) => as<typeof nba>(t)(nba) },
  singleGame: {
    list: singleGameTemplates,
    render: (t) =>
      as<typeof nba>(t)({
        ...nba,
        count: 'one',
        closest: 'the Boston Celtics beat the Charlotte Hornets 105–99',
        biggest: '',
      }),
  },
  noGame: {
    list: noGameTemplates,
    render: (t) => as<{ date: string }>(t)({ date: 'Thursday, December 24' }),
  },
  lottery: {
    list: lotteryTemplatesEn,
    render: (t) =>
      as<Parameters<(typeof lotteryTemplatesEn)[number]>[0]>(t)({
        facts:
          'the Powerball draw on Wednesday, December 2 came up 1, 28, 34, 39, and 44, with a Powerball of 16; the Mega Millions draw on Tuesday, December 1 came up 11, 26, 29, 31, and 52, with a Mega Ball of 10',
      }),
  },
  nobel: {
    list: nobelTemplates,
    render: (t) =>
      as<Parameters<(typeof nobelTemplates)[number]>[0]>(t)({
        year: 2026,
        count: 'six',
        lead: 'the Literature prize went to Anne Carson and the Peace Prize to Navi Pillay',
        first: 'October 5',
        last: 'October 12',
      }),
  },
};

/** Words that give machine-written copy away, and leftovers of a broken render. */
const AI_ISMS =
  /\b(delve|delves|tapestry|elevate|elevates|unleash|seamless(ly)?|testament|realm|embark|navigate|leverage|robust|vibrant|bustling|showcase|journey|landscape|furthermore|moreover|in conclusion|it'?s worth noting|game[- ]changer|whimsical|meticulous(ly)?|treasure trove|look no further)\b/i;
const BROKEN = /undefined|NaN|null|\[object|\$\{|\s{2}|\s[,.;:]|\.\./;
const EM_DASH = /—/;
const EMOJI = /\p{Extended_Pictographic}/u;
/** Nothing may look like a tip: no forecasts of real future results, no advice. */
const FORWARD =
  /\b(will (rise|fall|climb|drop|win|lose|come up|be drawn|hit)|expected to|likely to|lucky numbers|hot numbers|next draw|tips? for|buy|sell|bet on|you should)\b/i;

describe.each(Object.entries(sets))('%s templates (English)', (_name, { list, render }) => {
  it('has between 8 and 12 templates', () => {
    expect(list.length).toBeGreaterThanOrEqual(8);
    expect(list.length).toBeLessThanOrEqual(12);
  });

  it('renders clean, plain copy', () => {
    const bodies = new Set<string>();
    for (const t of list) {
      const { body, closing } = render(t);
      for (const s of [body, closing]) {
        expect(s.length).toBeGreaterThan(3);
        expect(s).not.toMatch(AI_ISMS);
        expect(s).not.toMatch(BROKEN);
        expect(s).not.toMatch(EM_DASH);
        expect(s).not.toMatch(EMOJI);
        expect(s).not.toMatch(FORWARD);
        expect(s).not.toMatch(/!/);
        expect(s.trim()).toBe(s);
        expect(s).toMatch(/^[A-Z“]/);
        expect(s).toMatch(/[.?”]$/u);
        // Straight apostrophes never; the page uses typographic ones.
        expect(s).not.toMatch(/'/);
      }
      bodies.add(body);
    }
    expect(bodies.size).toBe(list.length);
  });

  it('matches the snapshot', () => {
    expect(list.map((t) => render(t))).toMatchSnapshot();
  });
});

describe('English interface copy', () => {
  const strings: string[] = [];
  const collect = (v: unknown): void => {
    if (typeof v === 'string') strings.push(v);
    else if (typeof v === 'function') {
      // Text builders take a date, a count or a name; feed each the kind it expects.
      for (const arg of ['2026-12-03', 4, ['01', '02']]) {
        try {
          const out: unknown = (v as (a: unknown, b: unknown) => unknown)(arg, arg);
          if (typeof out === 'string') strings.push(out);
        } catch {
          // Wrong kind of argument for this builder.
        }
      }
    } else if (Array.isArray(v)) v.forEach(collect);
    else if (typeof v === 'object' && v !== null) Object.values(v).forEach(collect);
  };
  collect({ ...EN, card: { ...EN.card, fulfilled: undefined } });

  it('reads plainly', () => {
    expect(strings.length).toBeGreaterThan(30);
    for (const s of strings) {
      expect(s).not.toMatch(AI_ISMS);
      expect(s).not.toMatch(EM_DASH);
      expect(s).not.toMatch(EMOJI);
      expect(s).not.toMatch(/undefined|NaN/);
    }
  });

  it('labels when a forecast came true relative to the reader’s UTC day', () => {
    const p = {
      key: 'markets',
      desk: 'Markets Desk',
      title: 'Global markets',
      eventDate: '2026-12-03',
      eventTime: 'at the close',
      body: '',
      closing: '',
      sources: [],
    };
    expect(EN.card.fulfilled(p, '2026-12-04')).toBe('Yesterday, at the close');
    expect(EN.card.fulfilled({ ...p, eventDate: '2026-12-01' }, '2026-12-04')).toBe(
      'Tue, Dec 1, at the close',
    );
    expect(EN.card.fulfilled({ ...p, eventDate: '2025-10-13' }, '2026-12-04')).toBe(
      'October 13, 2025, at the close',
    );
    expect(EN.archive.count(1)).toBe('1 forecast, correct');
    expect(EN.archive.count(6)).toBe('6 forecasts, all correct');
  });
});
