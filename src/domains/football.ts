import { cnMonthDay, utcDateOfTimestamp } from '../lib/date.ts';
import { pick } from '../lib/seed.ts';
import { spaceCjk } from '../lib/text.ts';
import { expectRecord, isRecord, toNumber, toText } from '../lib/validate.ts';
import {
  footballTemplates,
  noMatchTemplates,
  singleMatchTemplates,
} from '../templates/football.ts';
import { teamCn } from './teams.ts';
import { type Prophecy, SOURCES } from './types.ts';

export interface League {
  id: string;
  name: string;
}

/** In priority order; the headline match comes from the first league that played. */
export const LEAGUES: readonly League[] = [
  { id: '4480', name: '欧冠' },
  { id: '4328', name: '英超' },
  { id: '4335', name: '西甲' },
  { id: '4332', name: '意甲' },
  { id: '4331', name: '德甲' },
  { id: '4334', name: '法甲' },
  { id: '4359', name: '中超' },
];

export interface Match {
  leagueId: string;
  round: number | null;
  season: string | null;
  home: string;
  away: string;
  homeScore: number;
  awayScore: number;
  /** UTC kickoff, `2026-12-02T19:30:00Z`. */
  kickoff: string;
}

export interface FootballData {
  targetDate: string;
  matches: Match[];
}

/** TheSportsDB's public test key. Documented as free for testing and small projects. */
const KEY = '123';
const BASE = `https://www.thesportsdb.com/api/v1/json/${KEY}`;

export function pastLeagueUrl(leagueId: string): string {
  return `${BASE}/eventspastleague.php?id=${encodeURIComponent(leagueId)}`;
}

export function roundUrl(leagueId: string, round: number, season: string): string {
  const params = new URLSearchParams({ id: leagueId, r: String(round), s: season });
  return `${BASE}/eventsround.php?${params.toString()}`;
}

const FINISHED = new Set([
  'FT',
  'AET',
  'PEN',
  'MATCH FINISHED',
  'AFTER EXTRA TIME',
  'AFTER PENALTIES',
]);

function kickoffOf(item: Record<string, unknown>): string | null {
  const ts = toText(item.strTimestamp);
  if (ts !== null) {
    const iso = /[zZ]|[+-]\d{2}:?\d{2}$/.test(ts) ? ts : `${ts}Z`;
    return Number.isNaN(Date.parse(iso)) ? null : new Date(iso).toISOString();
  }
  const date = toText(item.dateEvent);
  const time = toText(item.strTime) ?? '00:00:00';
  if (date === null) return null;
  const iso = `${date}T${time.slice(0, 8)}Z`;
  return Number.isNaN(Date.parse(iso)) ? null : new Date(iso).toISOString();
}

/** Finished matches from an `events` payload. `{events:null}` is an empty list. */
export function parseEvents(raw: unknown): Match[] {
  const root = expectRecord(raw, 'thesportsdb');
  const events = Array.isArray(root.events) ? root.events : [];
  const out: Match[] = [];
  for (const item of events) {
    if (!isRecord(item)) continue;
    const status = (toText(item.strStatus) ?? '').toUpperCase();
    if (String(item.strPostponed ?? '').toLowerCase() === 'yes') continue;
    const homeScore = toNumber(item.intHomeScore);
    const awayScore = toNumber(item.intAwayScore);
    if (homeScore === null || awayScore === null) continue;
    if (status !== '' && !FINISHED.has(status)) continue;
    const leagueId = toText(item.idLeague);
    const home = toText(item.strHomeTeam);
    const away = toText(item.strAwayTeam);
    const kickoff = kickoffOf(item);
    if (leagueId === null || home === null || away === null || kickoff === null) continue;
    out.push({
      leagueId,
      round: toNumber(item.intRound),
      season: toText(item.strSeason),
      home,
      away,
      homeScore,
      awayScore,
      kickoff,
    });
  }
  return out;
}

/**
 * The matchday a result belongs to: the UTC date of kickoff. For every league
 * we follow this is also the local date (European evenings end before
 * midnight UTC, Chinese Super League games kick off in the UTC afternoon), so
 * a morning run in Beijing reports the whole of last night's football.
 */
export function matchdayOf(m: Match): string | null {
  return utcDateOfTimestamp(m.kickoff);
}

export function matchesOnMatchday(matches: readonly Match[], date: string): Match[] {
  return matches.filter((m) => matchdayOf(m) === date);
}

function leagueRank(id: string): number {
  const i = LEAGUES.findIndex((l) => l.id === id);
  return i === -1 ? LEAGUES.length : i;
}

export function leagueName(id: string): string {
  return LEAGUES.find((l) => l.id === id)?.name ?? '其他联赛';
}

/** De-duplicate, then order by league priority and kickoff. */
export function sortMatches(matches: readonly Match[]): Match[] {
  const seen = new Set<string>();
  const unique: Match[] = [];
  for (const m of matches) {
    const key = `${m.leagueId}|${m.home}|${m.away}|${m.kickoff.slice(0, 10)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(m);
  }
  return unique.sort(
    (a, b) =>
      leagueRank(a.leagueId) - leagueRank(b.leagueId) ||
      a.kickoff.localeCompare(b.kickoff) ||
      a.home.localeCompare(b.home),
  );
}

export function scoreLine(m: Match): string {
  return `${teamCn(m.home)} ${m.homeScore}:${m.awayScore} ${teamCn(m.away)}`;
}

function leaguesText(ids: readonly string[]): string {
  const names = [...new Set(ids)].sort((a, b) => leagueRank(a) - leagueRank(b)).map(leagueName);
  return names.join('、');
}

/** Headline: top league first, then the match with the most goals. */
export function headlineMatch(matches: readonly Match[]): Match | null {
  let best: Match | null = null;
  for (const m of matches) {
    if (best === null) {
      best = m;
      continue;
    }
    const rank = leagueRank(m.leagueId) - leagueRank(best.leagueId);
    const goals = m.homeScore + m.awayScore - (best.homeScore + best.awayScore);
    if (rank < 0 || (rank === 0 && goals > 0)) best = m;
  }
  return best;
}

export const MAX_ROWS = 8;

export function renderFootball(d: FootballData): Prophecy {
  const date = cnMonthDay(d.targetDate);
  const matches = sortMatches(d.matches);
  const headline = headlineMatch(matches);
  const base = {
    key: 'football',
    desk: '体育频道',
    title: '足球',
    eventDate: d.targetDate,
    eventTime: '终场哨响时',
    sources: [SOURCES.theSportsDb],
  };
  if (headline === null) {
    const template = pick(noMatchTemplates, `${d.targetDate}:football:none`);
    const lines = template({ date, leagues: '本台关注的几大联赛' });
    return { ...base, body: spaceCjk(lines.body), closing: spaceCjk(lines.closing) };
  }
  const pool = matches.length === 1 ? singleMatchTemplates : footballTemplates;
  const template = pick(pool, `${d.targetDate}:football`);
  const lines = template({
    date,
    count: matches.length,
    leagues: leaguesText(matches.map((m) => m.leagueId)),
    hlLeague: leagueName(headline.leagueId),
    headline: scoreLine(headline),
  });
  const rows = matches.slice(0, MAX_ROWS).map((m) => ({
    league: leagueName(m.leagueId),
    home: teamCn(m.home),
    away: teamCn(m.away),
    score: `${m.homeScore}:${m.awayScore}`,
  }));
  return {
    ...base,
    body: spaceCjk(lines.body),
    closing: spaceCjk(lines.closing),
    exhibit: { kind: 'scores', rows, more: Math.max(0, matches.length - rows.length) },
  };
}
