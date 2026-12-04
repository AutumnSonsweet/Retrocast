/**
 * NBA results from ESPN's public scoreboard (keyless). `dates=YYYYMMDD` is a
 * US night on Eastern time, which is how the league dates its games, so the
 * card's date is the night as Americans remember it.
 */
import type { Prophecy } from '../../domains/types.ts';
import { compactDate } from '../../lib/date.ts';
import { pick } from '../../lib/seed.ts';
import { expectRecord, isRecord, ParseError, toNumber, toText } from '../../lib/validate.ts';
import { apNumber, enDayDate, numberWord } from '../format.ts';
import { SOURCES_EN } from '../sources.ts';
import { nbaTemplates, noGameTemplates, singleGameTemplates } from '../templates/nba.ts';

export interface Game {
  home: string;
  away: string;
  /** Short names for the score table: `Heat`, `Wizards`. */
  homeShort: string;
  awayShort: string;
  homeScore: number;
  awayScore: number;
  /** Periods beyond the fourth: 0 in regulation, 1 for overtime, 2 for double overtime. */
  overtime: number;
  /** UTC tip-off. */
  tipoff: string;
}

export interface NbaData {
  /** The US night asked about (Eastern date). */
  targetDate: string;
  games: Game[];
}

export function espnScoreboardUrl(date: string): string {
  return `https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates=${compactDate(date)}`;
}

interface Side {
  name: string;
  short: string;
  score: number;
}

function side(v: unknown): (Side & { homeAway: string }) | null {
  if (!isRecord(v) || !isRecord(v.team)) return null;
  const name = toText(v.team.displayName);
  const score = toNumber(v.score);
  const homeAway = toText(v.homeAway);
  if (name === null || score === null || homeAway === null) return null;
  return { name, short: toText(v.team.shortDisplayName) ?? name, score, homeAway };
}

/** Finished games only. A game still in progress at fetch time is left out, not guessed. */
export function parseEspnScoreboard(raw: unknown): Game[] {
  const root = expectRecord(raw, 'espn');
  if (!Array.isArray(root.events)) throw new ParseError('espn: no events array');
  const games: Game[] = [];
  for (const ev of root.events) {
    if (!isRecord(ev) || !Array.isArray(ev.competitions)) continue;
    const comp = ev.competitions[0];
    if (!isRecord(comp)) continue;
    const status = isRecord(comp.status) ? comp.status : isRecord(ev.status) ? ev.status : null;
    const type = status && isRecord(status.type) ? status.type : null;
    if (type?.completed !== true) continue;
    const sides = Array.isArray(comp.competitors) ? comp.competitors.map(side) : [];
    const home = sides.find((s) => s?.homeAway === 'home');
    const away = sides.find((s) => s?.homeAway === 'away');
    const tipoff = toText(comp.date) ?? toText(ev.date);
    if (!home || !away || tipoff === null || Number.isNaN(Date.parse(tipoff))) continue;
    if (home.score === away.score) continue;
    const period = toNumber(status?.period) ?? 4;
    games.push({
      home: home.name,
      away: away.name,
      homeShort: home.short,
      awayShort: away.short,
      homeScore: home.score,
      awayScore: away.score,
      overtime: Math.max(0, Math.round(period) - 4),
      tipoff: new Date(tipoff).toISOString(),
    });
  }
  return games.sort((a, b) => a.tipoff.localeCompare(b.tipoff) || a.home.localeCompare(b.home));
}

/** Games on the card that had not finished (state `pre` or `in`) when the scoreboard was read. */
export function countUnfinished(raw: unknown): number {
  if (!isRecord(raw) || !Array.isArray(raw.events)) return 0;
  let n = 0;
  for (const ev of raw.events) {
    if (!isRecord(ev)) continue;
    const status = isRecord(ev.status) ? ev.status : null;
    const type = status && isRecord(status.type) ? status.type : null;
    const state = type ? toText(type.state) : null;
    if (type?.completed !== true && (state === 'pre' || state === 'in')) n += 1;
  }
  return n;
}

const margin = (g: Game) => Math.abs(g.homeScore - g.awayScore);
const total = (g: Game) => g.homeScore + g.awayScore;

export function overtimeText(n: number): string {
  if (n <= 0) return '';
  if (n === 1) return ' in overtime';
  if (n === 2) return ' in double overtime';
  if (n === 3) return ' in triple overtime';
  return ` in ${numberWord(n)} overtimes`;
}

/** `the Miami Heat beat the Washington Wizards 125–121` */
export function resultText(g: Game): string {
  const homeWon = g.homeScore > g.awayScore;
  const [winner, loser] = homeWon ? [g.home, g.away] : [g.away, g.home];
  const [w, l] = homeWon ? [g.homeScore, g.awayScore] : [g.awayScore, g.homeScore];
  return `the ${winner} beat the ${loser} ${w}–${l}${overtimeText(g.overtime)}`;
}

/** `the Cleveland Cavaliers beat the Chicago Bulls by 12` */
export function marginText(g: Game): string {
  const homeWon = g.homeScore > g.awayScore;
  const [winner, loser] = homeWon ? [g.home, g.away] : [g.away, g.home];
  return `the ${winner} beat the ${loser} by ${margin(g)}${overtimeText(g.overtime)}`;
}

/** Closest game (ties go to the higher-scoring one) and, separately, the most lopsided. */
export function pickGames(games: readonly Game[]): { closest: Game; biggest: Game | null } | null {
  const [first] = games;
  if (!first) return null;
  const closest = games.reduce(
    (a, b) => (margin(b) < margin(a) || (margin(b) === margin(a) && total(b) > total(a)) ? b : a),
    first,
  );
  const rest = games.filter((g) => g !== closest);
  const [r0] = rest;
  const biggest = r0 ? rest.reduce((a, b) => (margin(b) > margin(a) ? b : a), r0) : null;
  return { closest, biggest };
}

export const MAX_GAMES_SHOWN = 8;

export function renderNba(d: NbaData): Prophecy {
  const date = enDayDate(d.targetDate);
  const base = {
    key: 'nba',
    desk: 'Sports Desk',
    title: 'NBA',
    eventDate: d.targetDate,
    eventTime: 'at the final buzzer',
    sources: [SOURCES_EN.espn],
  };
  const picked = pickGames(d.games);
  if (picked === null) {
    return { ...base, ...pick(noGameTemplates, `${d.targetDate}:nba:none`)({ date }) };
  }
  const pool = d.games.length === 1 ? singleGameTemplates : nbaTemplates;
  const lines = pick(
    pool,
    `${d.targetDate}:nba`,
  )({
    date,
    count: apNumber(d.games.length),
    closest: resultText(picked.closest),
    biggest: picked.biggest ? marginText(picked.biggest) : '',
  });
  const rows = d.games.slice(0, MAX_GAMES_SHOWN).map((g) => ({
    league: g.overtime > 0 ? (g.overtime === 1 ? 'Final/OT' : `Final/${g.overtime}OT`) : 'Final',
    home: g.awayShort,
    away: g.homeShort,
    score: `${g.awayScore}–${g.homeScore}`,
  }));
  return {
    ...base,
    ...lines,
    exhibit: {
      kind: 'scores',
      rows,
      more: Math.max(0, d.games.length - rows.length),
      heads: ['Status', 'Away', 'Score', 'Home'],
    },
  };
}
