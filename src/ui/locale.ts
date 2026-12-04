/**
 * Every string the shared UI prints. Each edition passes its own copy in, so
 * the card, archive, city search and share image modules hold no language.
 */
import type { Prophecy } from '../domains/types.ts';

export interface CardText {
  /** Small tag in front of the fulfilment time. */
  whenLabel: string;
  /** `昨天 15:00 收盘时` / `Yesterday, at the close`. */
  fulfilled(p: Prophecy, today: string): string;
  sourcesLabel: string;
  sourceJoin: string;
  sourceNote(note: string): string;
  share: string;
  /** Read out after the closing line, where sighted readers see the stamp. */
  srFulfilled: string;
  resting: string;
  restingNote(lastSeen: string | null): string;
  moreRows(n: number): string;
  ballsLabel(red: readonly string[], blue: readonly string[]): string;
  /** Screen-reader column heads of a score table: league, home, score, away. */
  scoreHeads: readonly [string, string, string, string];
  /** Column heads of a quotes table: index, close, change. */
  quoteHeads: readonly [string, string, string];
}

export interface StampText {
  ring: string;
  /** Squeeze the ring text onto this much of the arc, or leave it alone. */
  ringLength?: number;
  main: string;
  /** Font size of the main word inside the 120-unit seal. */
  mainSize: number;
  /** Squeeze the main word into this width, or leave it alone. */
  mainLength?: number;
}

export interface ArchiveText {
  /** Summary line of a past issue, given the day it was about. */
  day(about: string): string;
  count(n: number): string;
  empty: string;
  failed: string;
  /** The button that copies a past issue's own address, and what it says after. */
  copyLink: string;
  copied: string;
  /** Copying failed; the address bar now holds the link instead. */
  copyFailed: string;
  /** A link to a day the archive does not hold. */
  missing(about: string): string;
  /** A link to today or a day still to come. */
  future: string;
}

export interface ShareText {
  brand: string;
  report: string;
  tagline: string;
  when(label: string): string;
  site: string;
  signoff: string;
  font: string;
  title: string;
  fileName(date: string): string;
  touchHint: string;
  desktopHint: string;
  download: string;
  close: string;
  failTitle: string;
  failHint: string;
  /** When the image module itself fails to load. */
  failAlert: string;
}

export interface CityText {
  searching(name: string): string;
  notFound(q: string): string;
  offlineWithList: string;
  offlineEmpty: string;
  emptyQuery: string;
  archiveResting: string;
  sameCity: string;
  nearCity(name: string): string;
  noMatch(q: string): string;
}

export interface Locale {
  card: CardText;
  stamp: StampText;
  archive: ArchiveText;
  share: ShareText;
  city: CityText;
}
