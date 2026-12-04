import { describe, expect, it } from 'vitest';
import { pickSession } from '../../src/domains/market.ts';
import { forecastUrlMany, parseDaily, parseNational } from '../../src/domains/weather.ts';
import {
  matchWorldCity,
  placeLabelEn,
  WORLD_CITIES,
  worldCityAsPlace,
} from '../../src/en/cities.ts';
import { LEAGUES_EN, renderFootballEn, scoreLineEn } from '../../src/en/domains/football.ts';
import {
  drawText,
  parseMegaMillions,
  parsePowerball,
  renderUsLottery,
} from '../../src/en/domains/lottery.ts';
import {
  elsewhereText,
  type GlobalQuote,
  leadText,
  parseYahooChart,
  renderMarkets,
  yahooChartUrl,
} from '../../src/en/domains/markets.ts';
import {
  countUnfinished,
  espnScoreboardUrl,
  overtimeText,
  parseEspnScoreboard,
  pickGames,
  renderNba,
  resultText,
} from '../../src/en/domains/nba.ts';
import {
  categoryLabel,
  leadText as nobelLead,
  parseNobel,
  renderNobel,
} from '../../src/en/domains/nobel.ts';
import {
  compassEn,
  rainTextEn,
  renderCityWeatherEn,
  renderWorldWeather,
  windTextEn,
} from '../../src/en/domains/weather.ts';
import { NO_ADVICE_EN } from '../../src/en/sources.ts';
import { ParseError } from '../../src/lib/validate.ts';
import { fixture, fixtureRecord } from './fixture.ts';

describe('world weather (UTC day)', () => {
  it('asks Open-Meteo for every city on UTC', () => {
    const url = forecastUrlMany(WORLD_CITIES, 'GMT');
    expect(url).toContain('timezone=GMT');
    expect(new URL(url).searchParams.get('latitude')?.split(',')).toHaveLength(32);
  });

  it('parses the saved response and finds the extremes', () => {
    const n = parseNational(fixture('open-meteo/forecast-world.json'), WORLD_CITIES, '2026-12-03');
    expect(n.cities).toHaveLength(32);
    const p = renderWorldWeather(n);
    expect(p?.title).toBe('World weather');
    expect(p?.eventTime).toBe('all day (UTC)');
    expect(p?.body).toContain('Moscow');
    expect(p?.body).toContain('Sydney');
    expect(p?.body).toMatch(/°F\)/);
    expect(p?.exhibit).toMatchObject({ kind: 'stats' });
  });

  it('takes the day before the issue, not the forecast', () => {
    const n = parseNational(fixture('open-meteo/forecast-world.json'), WORLD_CITIES, '2026-12-02');
    expect(n.date).toBe('2026-12-02');
    expect(() =>
      parseNational(fixture('open-meteo/forecast-world.json'), WORLD_CITIES, '2026-11-20'),
    ).toThrow(ParseError);
  });
});

describe('a reader’s own city (local time)', () => {
  it('reads the place’s own yesterday', () => {
    const day = parseDaily(fixture('open-meteo/forecast-london.json'));
    expect(day.date).toBe('2026-12-03');
    const p = renderCityWeatherEn('London', day);
    expect(p.body).toContain('London');
    expect(p.body).toContain('Thursday, December 3');
    expect(p.body).toMatch(/°C \(\d+°F\)/);
  });

  it('describes wind and rain in words', () => {
    expect(compassEn(0)).toBe('north');
    expect(compassEn(350)).toBe('north');
    expect(compassEn(225)).toBe('southwest');
    expect(compassEn(-90)).toBe('west');
    expect(windTextEn(null, null)).toBe('wind not recorded');
    expect(windTextEn(0.3, 90)).toBe('barely any wind');
    expect(windTextEn(8.6, 315)).toBe('northwest winds up to 31 km/h');
    expect(rainTextEn(0.05)).toBe('no precipitation');
    expect(rainTextEn(2)).toBe('2 mm of precipitation');
    expect(rainTextEn(2.44)).toBe('2.4 mm of precipitation');
  });

  it('matches baked cities without accents', () => {
    expect(matchWorldCity('sao paulo')?.name).toBe('São Paulo');
    expect(matchWorldCity('Reykjavik')?.id).toBe('reykjavik');
    expect(matchWorldCity('tok')?.id).toBe('tokyo');
    expect(matchWorldCity('')).toBeUndefined();
    const london = WORLD_CITIES.find((c) => c.id === 'london');
    if (!london) throw new Error('London missing');
    expect(placeLabelEn(worldCityAsPlace(london))).toBe('London');
    expect(placeLabelEn({ ...worldCityAsPlace(london), name: 'Portland', admin1: 'Oregon' })).toBe(
      'Portland, Oregon',
    );
  });
});

describe('global markets (Yahoo chart)', () => {
  const bars = (code: string) => parseYahooChart(fixture(`yahoo/chart-${code}.json`));

  it('dates sessions on the exchange’s own clock', () => {
    const spx = bars('GSPC');
    const s = pickSession(spx, '2026-12-03');
    expect(s).toMatchObject({ date: '2026-12-03', close: 7405.98 });
    expect(s?.changePct).toBeCloseTo(0.06, 1);
    // Tokyo opens at 00:00 UTC: the session is still dated in Tokyo.
    expect(bars('N225').at(-1)?.date).toBe('2026-12-04');
    // Today's session in Europe is in progress and must not be reported.
    expect(pickSession(bars('FTSE'), '2026-12-03')?.date).toBe('2026-12-03');
  });

  it('works each change out from the session before', () => {
    const spx = bars('GSPC');
    for (let i = 1; i < spx.length; i++) {
      const prev = spx[i - 1];
      const cur = spx[i];
      if (!prev || !cur) continue;
      expect(cur.change).toBeCloseTo(cur.close - prev.close, 1);
    }
  });

  it('rejects an error response', () => {
    expect(() =>
      parseYahooChart({ chart: { result: null, error: { code: 'Not Found' } } }),
    ).toThrow(ParseError);
    expect(() => parseYahooChart({})).toThrow(ParseError);
    expect(yahooChartUrl('^GSPC')).toContain('chart/%5EGSPC');
  });

  const q = (code: string, name: string, date: string, changePct: number): GlobalQuote => ({
    code,
    name,
    date,
    close: 1000,
    change: changePct * 10,
    changePct,
    source: 'yahoo',
  });

  it('leads with the S&P 500 and names the biggest mover', () => {
    const spx = q('SPX', 'S&P 500', '2026-12-03', 0.06);
    const nikkei = q('N225', 'Nikkei 225', '2026-12-03', 1.61);
    const dax = q('DAX', 'DAX', '2026-12-03', -0.5);
    expect(leadText(spx)).toBe('the S&P 500 closed at 1,000.00, up 0.06%');
    expect(leadText({ ...spx, changePct: 0.001 })).toBe('the S&P 500 closed unchanged at 1,000.00');
    expect(elsewhereText([spx, nikkei, dax], spx)).toBe(
      ' Elsewhere, the Nikkei 225 had the best day of the three, up 1.61%.',
    );
    expect(elsewhereText([spx, dax], spx)).toBe(
      ' Elsewhere, the DAX had the roughest day of the two, down 0.50%.',
    );
    expect(elsewhereText([spx], spx)).toBe('');
  });

  it('says so when markets were shut on the day asked about', () => {
    const p = renderMarkets(
      {
        targetDate: '2026-11-28',
        quotes: [q('SPX', 'S&P 500', '2026-11-27', 0.5), q('N225', 'Nikkei 225', '2026-11-27', 1)],
      },
      '2026-11-29',
    );
    expect(p?.eventDate).toBe('2026-11-27');
    expect(p?.body).toMatch(/^Markets were closed yesterday, so we forecast the previous session/);
    expect(p?.disclaimer).toBe(NO_ADVICE_EN);
  });

  it('notes an exchange that missed the latest session', () => {
    const p = renderMarkets(
      {
        targetDate: '2026-11-26',
        quotes: [q('SPX', 'S&P 500', '2026-11-25', 0.5), q('FTSE', 'FTSE 100', '2026-11-26', 1)],
      },
      '2026-11-27',
    );
    expect(p?.exhibit).toMatchObject({
      kind: 'quotes',
      rows: [
        { name: 'S&P 500', note: 'last close Wed, Nov 25' },
        { name: 'FTSE 100', note: null },
      ],
    });
    // The lead is the first index that traded in the latest session.
    expect(p?.body).toContain('the FTSE 100 closed at');
  });
});

describe('NBA (ESPN scoreboard, US Eastern night)', () => {
  it('asks for the night by its Eastern date', () => {
    expect(espnScoreboardUrl('2026-12-03')).toMatch(/scoreboard\?dates=20261203$/);
  });

  it('parses finished games in tip-off order', () => {
    const games = parseEspnScoreboard(fixture('espn/nba-20261202.json'));
    expect(games).toHaveLength(11);
    const tips = games.map((g) => g.tipoff);
    expect([...tips].sort()).toEqual(tips);
    const picked = pickGames(games);
    expect(picked && resultText(picked.closest)).toBe(
      'the Minnesota Timberwolves beat the LA Clippers 124–122',
    );
  });

  it('leaves out games that are still going, and counts them', () => {
    const raw = fixtureRecord('espn/nba-20261203.json');
    const events = raw.events as { status: { type: Record<string, unknown> } }[];
    const first = events[0];
    if (!first) throw new Error('no events');
    first.status.type = { ...first.status.type, completed: false, state: 'in' };
    const comp = (first as unknown as { competitions: { status?: unknown }[] }).competitions[0];
    if (comp) comp.status = first.status;
    expect(parseEspnScoreboard(raw)).toHaveLength(2);
    expect(countUnfinished(raw)).toBe(1);
    expect(countUnfinished(fixture('espn/nba-20261203.json'))).toBe(0);
  });

  it('rejects a response without an events list', () => {
    expect(() => parseEspnScoreboard({})).toThrow(ParseError);
  });

  it('says overtime the way a broadcaster would', () => {
    expect(overtimeText(0)).toBe('');
    expect(overtimeText(1)).toBe(' in overtime');
    expect(overtimeText(2)).toBe(' in double overtime');
    expect(overtimeText(4)).toBe(' in four overtimes');
  });

  it('renders a full night, a single game and an empty night', () => {
    const games = parseEspnScoreboard(fixture('espn/nba-20261202.json'));
    const full = renderNba({ targetDate: '2026-12-02', games });
    expect(full.exhibit).toMatchObject({ kind: 'scores', more: 3 });
    expect(full.body).toContain('Wednesday, December 2');
    const [one] = games;
    if (!one) throw new Error('no games');
    const single = renderNba({ targetDate: '2026-12-02', games: [one] });
    expect(single.body).toContain(resultText(one).replace(/^the /, ''));
    const none = renderNba({ targetDate: '2026-12-24', games: [] });
    expect(none.exhibit).toBeUndefined();
    expect(none.body).toContain('December 24');
  });
});

describe('European football (English names)', () => {
  it('follows the same leagues minus the Chinese Super League', () => {
    expect(LEAGUES_EN.map((l) => l.id)).not.toContain('4359');
    expect(LEAGUES_EN).toHaveLength(6);
  });

  it('renders the matchday with English league names', () => {
    const match = {
      leagueId: '4328',
      round: 13,
      season: '2026-2027',
      home: 'Tottenham Hotspur',
      away: 'Fulham',
      homeScore: 1,
      awayScore: 1,
      kickoff: '2026-12-03T20:00:00.000Z',
    };
    expect(scoreLineEn(match)).toBe('Tottenham Hotspur 1–1 Fulham');
    const p = renderFootballEn({ targetDate: '2026-12-03', matches: [match] });
    expect(p.body).toContain('Tottenham Hotspur 1–1 Fulham');
    expect(p.exhibit).toMatchObject({ rows: [{ league: 'Premier League' }] });
    const csl = { ...match, leagueId: '4359' };
    const quiet = renderFootballEn({ targetDate: '2026-12-03', matches: [csl] });
    expect(quiet.exhibit).toBeUndefined();
  });
});

describe('US lottery (data.ny.gov)', () => {
  it('parses the newest Powerball draw', () => {
    const d = parsePowerball(fixture('ny-lottery/powerball.json'));
    expect(d).toMatchObject({
      game: 'powerball',
      date: '2026-12-02',
      main: ['01', '28', '34', '39', '44'],
      bonus: '16',
    });
    expect(drawText(d)).toBe(
      'the Powerball draw on Wednesday, December 2 came up 1, 28, 34, 39, and 44, with a Powerball of 16',
    );
  });

  it('ignores draws after the day asked about', () => {
    expect(parsePowerball(fixture('ny-lottery/powerball.json'), '2026-12-01').date).toBe(
      '2026-11-30',
    );
  });

  it('parses Mega Millions, whose Mega Ball has its own column', () => {
    const d = parseMegaMillions(fixture('ny-lottery/megamillions.json'));
    expect(d).toMatchObject({
      date: '2026-12-01',
      main: ['11', '26', '29', '31', '52'],
      bonus: '10',
    });
  });

  it('rejects balls outside the game’s range', () => {
    const pb = fixture('ny-lottery/powerball.json') as Record<string, unknown>[];
    const first = pb[0];
    if (!first) throw new Error('empty fixture');
    first.winning_numbers = '01 28 34 39 70 16';
    expect(() => parsePowerball(pb)).toThrow(/bad ball 70/);
    first.winning_numbers = '01 28 34 39 44 27';
    expect(() => parsePowerball(pb)).toThrow(/bad ball 27/);
    first.winning_numbers = '01 28 34';
    expect(() => parsePowerball(pb)).toThrow(ParseError);
    const mm = fixture('ny-lottery/megamillions.json') as Record<string, unknown>[];
    const top = mm[0];
    if (!top) throw new Error('empty fixture');
    top.mega_ball = '26';
    expect(() => parseMegaMillions(mm)).toThrow(/bad ball 26/);
    expect(() => parsePowerball([])).toThrow(ParseError);
  });

  it('restates the results and says they are not advice', () => {
    const p = renderUsLottery({
      targetDate: '2026-12-03',
      draws: [
        parseMegaMillions(fixture('ny-lottery/megamillions.json')),
        parsePowerball(fixture('ny-lottery/powerball.json')),
      ],
    });
    expect(p?.disclaimer).toBe('These are past results, not advice.');
    expect(p?.eventDate).toBe('2026-12-02');
    expect(p?.title).toBe('Powerball and Mega Millions');
    expect(p?.exhibit).toMatchObject({
      kind: 'draws',
      rows: [
        { game: 'Powerball', tone: 'red', bonusName: 'Powerball' },
        { game: 'Mega Millions', tone: 'gold', bonusName: 'Mega Ball' },
      ],
    });
  });
});

describe('Nobel Prizes (nobelprize.org)', () => {
  it('takes the newest year once every prize is in', () => {
    const d = parseNobel(fixture('nobel/latest.json'), '2026-12-03');
    expect(d.year).toBe(2026);
    expect(d.prizes.map((p) => categoryLabel(p.category))).toEqual([
      'Physics',
      'Chemistry',
      'Medicine',
      'Literature',
      'Peace',
      'Economics',
    ]);
  });

  it('keeps last year’s card during announcement week', () => {
    expect(parseNobel(fixture('nobel/latest.json'), '2026-10-08').year).toBe(2025);
    expect(() => parseNobel(fixture('nobel/latest.json'), '2024-12-01')).toThrow(ParseError);
  });

  it('names organisations as well as people', () => {
    const raw = fixtureRecord('nobel/latest.json');
    const prizes = raw.nobelPrizes as Record<string, unknown>[];
    const peace = prizes.find(
      (p) => (p.category as { en: string }).en === 'Peace' && p.awardYear === '2026',
    );
    if (!peace) throw new Error('no peace prize');
    peace.laureates = [{ orgName: { en: 'Médecins Sans Frontières' } }];
    const d = parseNobel(raw, '2026-12-03');
    expect(nobelLead(d.prizes)).toBe(
      'the Literature prize went to Anne Carson and the Peace Prize to Médecins Sans Frontières',
    );
  });

  it('renders the full list beside the lead', () => {
    const p = renderNobel(parseNobel(fixture('nobel/latest.json'), '2026-12-03'));
    expect(p?.title).toBe('We called every 2026 Nobel Prize');
    expect(p?.eventDate).toBe('2026-10-12');
    expect(p?.exhibit).toMatchObject({ kind: 'pairs' });
    expect(p?.body).toContain('Anne Carson');
  });
});
