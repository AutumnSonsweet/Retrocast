import { describe, expect, it } from 'vitest';
import gaokaoJson from '../../data/gaokao.json';
import {
  headlineMatch,
  matchesOnMatchday,
  parseEvents,
  renderFootball,
  scoreLine,
  sortMatches,
} from '../../src/domains/football.ts';
import { latestGaokao, parseGaokao, renderGaokao } from '../../src/domains/gaokao.ts';
import { parseCwlSsq, prizeText, renderLottery } from '../../src/domains/lottery.ts';
import { TEAM_CN, teamCn } from '../../src/domains/teams.ts';
import { ParseError } from '../../src/lib/validate.ts';
import { fixture, fixtureRecord } from './fixture.ts';

describe('双色球 (CWL)', () => {
  it('parses the latest draw', () => {
    expect(parseCwlSsq(fixture('cwl/ssq.json'))).toEqual({
      issue: '2026139',
      date: '2026-12-03',
      red: ['02', '08', '15', '16', '23', '32'],
      blue: ['03'],
      firstPrizeCount: 15,
    });
  });
  it('rejects a bad state, an empty result and malformed balls', () => {
    const raw = fixtureRecord('cwl/ssq.json');
    expect(() => parseCwlSsq({ ...raw, state: 1 })).toThrow(ParseError);
    expect(() => parseCwlSsq({ ...raw, result: [] })).toThrow(ParseError);
    const draw = (raw.result as Record<string, unknown>[])[0] ?? {};
    expect(() => parseCwlSsq({ ...raw, result: [{ ...draw, red: '02,08,15' }] })).toThrow(
      /expected 6/,
    );
    expect(() => parseCwlSsq({ ...raw, result: [{ ...draw, red: '02,08,15,16,23,34' }] })).toThrow(
      /bad red/,
    );
    expect(() => parseCwlSsq({ ...raw, result: [{ ...draw, blue: '' }] })).toThrow(/missing blue/);
    expect(() => parseCwlSsq({ ...raw, result: [{ ...draw, code: 'abc' }] })).toThrow(/issue/);
  });
  it('copes with missing prize grades', () => {
    const raw = fixtureRecord('cwl/ssq.json');
    const draw = (raw.result as Record<string, unknown>[])[0] ?? {};
    delete draw.prizegrades;
    expect(parseCwlSsq(raw).firstPrizeCount).toBeNull();
    expect(prizeText(null)).toBe('');
    expect(prizeText(0)).toBe('一等奖无人中出。');
  });
  it('renders the card', () => {
    const p = renderLottery(parseCwlSsq(fixture('cwl/ssq.json')));
    expect(p.body).toContain('02 08 15 16 23 32');
    expect(p.disclaimer).toBe('以上为已发生事实的复述，不构成任何投资或购彩建议。');
    expect(p.exhibit).toEqual({
      kind: 'balls',
      red: ['02', '08', '15', '16', '23', '32'],
      blue: ['03'],
    });
    expect(p).toMatchSnapshot();
  });
});

describe('football (TheSportsDB)', () => {
  const epl = parseEvents(fixture('thesportsdb/round-4328-13.json'));
  const liga = parseEvents(fixture('thesportsdb/round-4335-23.json'));
  it('keeps finished matches only', () => {
    expect(epl).toHaveLength(10);
    expect(liga).toHaveLength(2); // the other eight are NS in February
  });
  it('dates matches by matchday, the local and UTC date of kickoff', () => {
    const day = matchesOnMatchday([...epl, ...liga], '2026-12-02');
    expect(day).toHaveLength(10);
    // 20:00 UTC on the 3rd is 04:00 on the 4th in Beijing, but it is still the 3rd in London,
    // and the 06:17 Beijing run on the 4th reports it.
    expect(day.some((m) => m.home === 'Tottenham Hotspur')).toBe(false);
    expect(matchesOnMatchday(epl, '2026-12-03').map((m) => m.home)).toEqual(['Tottenham Hotspur']);
    expect(matchesOnMatchday(epl, '2026-12-04')).toEqual([]);
  });
  it('treats events: null as no matches', () => {
    expect(parseEvents({ events: null })).toEqual([]);
    expect(() => parseEvents('error code: 1015')).toThrow(ParseError);
  });
  it('drops postponed and unfinished games', () => {
    const raw = fixtureRecord('thesportsdb/pastleague-4328.json');
    const [ev] = raw.events as Record<string, unknown>[];
    expect(parseEvents({ events: [{ ...ev, strPostponed: 'yes' }] })).toEqual([]);
    expect(parseEvents({ events: [{ ...ev, strStatus: 'NS', intHomeScore: null }] })).toEqual([]);
    expect(parseEvents({ events: [{ ...ev, strStatus: '2H' }] })).toEqual([]);
  });
  it('de-duplicates and orders by league priority', () => {
    const past = parseEvents(fixture('thesportsdb/pastleague-4335.json'));
    const sorted = sortMatches([...liga, ...past, ...epl]);
    expect(sorted).toHaveLength(12);
    expect(sorted[0]?.leagueId).toBe('4328');
  });
  it('picks a headline from the top league', () => {
    const day = sortMatches(matchesOnMatchday([...epl, ...liga], '2026-12-02'));
    const h = headlineMatch(day);
    expect(h?.leagueId).toBe('4328');
    expect(h && scoreLine(h)).toBe('切尔西 2:1 水晶宫');
  });
  it('translates every team in the fixtures', () => {
    const names = new Set<string>();
    for (const f of ['4328-13', '4335-23', '4332-13', '4331-11', '4334-12', '4359-30']) {
      for (const m of parseEvents(fixture(`thesportsdb/round-${f}.json`))) {
        names.add(m.home);
        names.add(m.away);
      }
    }
    const missing = [...names].filter((n) => !(n in TEAM_CN));
    expect(missing).toEqual([]);
    expect(teamCn('Unknown FC')).toBe('Unknown FC');
  });
  it('renders a match day', () => {
    const p = renderFootball({
      targetDate: '2026-12-02',
      matches: matchesOnMatchday([...epl, ...liga], '2026-12-02'),
    });
    expect(p.body).toContain('12 月 2 日');
    expect(p.body).toContain('当地时间');
    expect(p.exhibit).toMatchObject({ kind: 'scores', more: 2 });
    expect(p).toMatchSnapshot();
  });
  it('uses single-match wording when only one game was played', () => {
    const one = matchesOnMatchday(epl, '2026-12-01');
    expect(one).toHaveLength(1);
    const p = renderFootball({ targetDate: '2026-12-01', matches: one });
    expect(p.body).not.toMatch(/共进行 1 场|其中/);
    expect(p.body).toContain('考文垂 2:0 伊普斯维奇');
  });
  it('renders a quiet day as a correct prediction too', () => {
    const p = renderFootball({ targetDate: '2026-12-01', matches: [] });
    expect(p.body).toContain('12 月 1 日');
    expect(p.exhibit).toBeUndefined();
    expect(p).toMatchSnapshot();
  });
});

describe('高考押题 (data/gaokao.json)', () => {
  const entries = parseGaokao(gaokaoJson);
  it('keeps every hand-curated entry', () => {
    expect(entries).toHaveLength((gaokaoJson as unknown[]).length);
    expect(entries.map((e) => e.year)).toEqual([2026, 2025, 2024, 2023, 2022, 2021, 2020]);
  });
  it('quotes briefly and cites Xinhua or People’s Daily', () => {
    for (const e of entries) {
      expect([...e.quote].length).toBeLessThanOrEqual(60);
      expect(e.source.url).toMatch(/^https?:\/\/[^/]*(news\.cn|xinhuanet\.com|people\.com\.cn)\//);
      expect(e.examDate.startsWith(String(e.year))).toBe(true);
    }
  });
  it('shows last year’s paper until this year’s exam starts', () => {
    expect(latestGaokao(entries, '2026-06-06')?.year).toBe(2025);
    expect(latestGaokao(entries, '2026-06-07')?.year).toBe(2026);
    expect(latestGaokao(entries, '2019-01-01')).toBeNull();
  });
  it('keeps the quote verbatim inside the rendered text', () => {
    for (const e of entries) {
      expect(renderGaokao(e, '2026-12-04').body).toContain(`“${e.quote}”`);
    }
  });
  it('drops malformed entries', () => {
    expect(parseGaokao([{ year: 2026 }, null, 'x'])).toEqual([]);
    expect(parseGaokao({})).toEqual([]);
    const bad = {
      ...(gaokaoJson as Record<string, unknown>[])[0],
      source: { name: '某站', url: 'javascript:alert(1)' },
    };
    expect(parseGaokao([bad])).toEqual([]);
  });
  it('renders the card', () => {
    const [latest] = entries;
    expect(latest && renderGaokao(latest, '2026-12-04')).toMatchSnapshot();
  });
});
