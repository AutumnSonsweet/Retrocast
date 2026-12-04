import {
  type FootballData,
  headlineMatch,
  type League,
  type Match,
  sortMatches,
} from '../../domains/football.ts';
import type { Prophecy } from '../../domains/types.ts';
import { pick } from '../../lib/seed.ts';
import { apNumber, enDayDate, listAnd } from '../format.ts';
import { SOURCES_EN } from '../sources.ts';
import {
  footballTemplatesEn,
  noMatchTemplatesEn,
  singleMatchTemplatesEn,
} from '../templates/football.ts';

export interface LeagueEn extends League {
  /** With its article, the way it is said mid-sentence. */
  spoken: string;
}

/** Same TheSportsDB leagues as the Chinese edition, minus the Chinese Super League. */
export const LEAGUES_EN: readonly LeagueEn[] = [
  { id: '4480', name: 'Champions League', spoken: 'the Champions League' },
  { id: '4328', name: 'Premier League', spoken: 'the Premier League' },
  { id: '4335', name: 'La Liga', spoken: 'La Liga' },
  { id: '4332', name: 'Serie A', spoken: 'Serie A' },
  { id: '4331', name: 'Bundesliga', spoken: 'the Bundesliga' },
  { id: '4334', name: 'Ligue 1', spoken: 'Ligue 1' },
];

function league(id: string): LeagueEn | undefined {
  return LEAGUES_EN.find((l) => l.id === id);
}

function rank(id: string): number {
  const i = LEAGUES_EN.findIndex((l) => l.id === id);
  return i === -1 ? LEAGUES_EN.length : i;
}

/** `Chelsea 2–1 Crystal Palace` */
export function scoreLineEn(m: Match): string {
  return `${m.home} ${m.homeScore}–${m.awayScore} ${m.away}`;
}

export const MAX_ROWS_EN = 8;

export function renderFootballEn(d: FootballData): Prophecy {
  const date = enDayDate(d.targetDate);
  const matches = sortMatches(d.matches.filter((m) => league(m.leagueId) !== undefined));
  const headline = headlineMatch(matches);
  const base = {
    key: 'football',
    desk: 'Sports Desk',
    title: 'European football',
    eventDate: d.targetDate,
    eventTime: 'at the final whistle',
    sources: [SOURCES_EN.theSportsDb],
  };
  if (headline === null) {
    const template = pick(noMatchTemplatesEn, `${d.targetDate}:football:none`);
    return { ...base, ...template({ date, leagues: 'the leagues we follow' }) };
  }
  const ids = [...new Set(matches.map((m) => m.leagueId))].sort((a, b) => rank(a) - rank(b));
  const pool = matches.length === 1 ? singleMatchTemplatesEn : footballTemplatesEn;
  const template = pick(pool, `${d.targetDate}:football`);
  const lines = template({
    date,
    count: apNumber(matches.length),
    leagues: listAnd(ids.map((id) => league(id)?.spoken ?? 'other leagues')),
    hlLeague: league(headline.leagueId)?.spoken ?? 'the league',
    headline: scoreLineEn(headline),
    others: matches.length === 2 ? 'the other match' : `the other ${matches.length - 1} matches`,
  });
  const rows = matches.slice(0, MAX_ROWS_EN).map((m) => ({
    league: league(m.leagueId)?.name ?? '',
    home: m.home,
    away: m.away,
    score: `${m.homeScore}–${m.awayScore}`,
  }));
  return {
    ...base,
    ...lines,
    exhibit: { kind: 'scores', rows, more: Math.max(0, matches.length - rows.length) },
  };
}
