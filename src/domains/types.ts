export interface SourceLink {
  label: string;
  href: string;
  note?: string;
}

export type Exhibit =
  | { kind: 'balls'; red: string[]; blue: string[] }
  | { kind: 'draws'; rows: DrawRow[] }
  | {
      kind: 'scores';
      rows: ScoreRow[];
      more: number;
      /** Screen-reader column heads, when they differ from the edition's default. */
      heads?: readonly [string, string, string, string];
    }
  | { kind: 'list'; items: string[] }
  | { kind: 'stats'; items: StatItem[] }
  | {
      kind: 'quotes';
      rows: QuoteRow[];
      /** Column heads, when they differ from the edition's default. */
      heads?: readonly [string, string, string];
    }
  | { kind: 'pairs'; items: PairItem[] };

/** One US-style draw: five white balls and a coloured one. */
export interface DrawRow {
  game: string;
  /** `Wed, Dec 2` */
  date: string;
  main: string[];
  bonus: string;
  /** Read out by screen readers: `Powerball 16`. */
  bonusName: string;
  tone: 'red' | 'gold';
}

export interface QuoteRow {
  name: string;
  close: string;
  move: string;
  dir: 'up' | 'down' | 'flat';
  /** Set when this index's last session is older than the day asked about. */
  note: string | null;
}

export interface PairItem {
  label: string;
  value: string;
}

export interface ScoreRow {
  league: string;
  home: string;
  away: string;
  score: string;
}

export interface StatItem {
  label: string;
  value: string;
  note: string;
}

/** A rendered prediction, ready for a card, the archive or the share image. */
export interface Prophecy {
  /** Stable key such as `market` or `city`. */
  key: string;
  /** Which "desk" of the station speaks, e.g. 气象台. */
  desk: string;
  title: string;
  /** Date the prediction came true (ISO). */
  eventDate: string;
  /** Wall-clock moment it came true, e.g. `15:00 收盘时`. */
  eventTime: string;
  body: string;
  closing: string;
  exhibit?: Exhibit;
  disclaimer?: string;
  sources: SourceLink[];
}

export const NO_ADVICE = '以上为已发生事实的复述，不构成任何投资或购彩建议。';

export const SOURCES = {
  openMeteo: {
    label: 'Open-Meteo',
    href: 'https://open-meteo.com/',
    note: 'CC BY 4.0',
  },
  eastmoney: { label: '东方财富', href: 'https://quote.eastmoney.com/' },
  csindex: { label: '中证指数', href: 'https://www.csindex.com.cn/' },
  cfets: {
    label: '中国外汇交易中心',
    href: 'https://www.chinamoney.com.cn/chinese/bkccpr/',
    note: '经 Frankfurter',
  },
  cwl: { label: '中国福利彩票', href: 'https://www.cwl.gov.cn/' },
  theSportsDb: { label: 'TheSportsDB', href: 'https://www.thesportsdb.com/' },
} as const satisfies Record<string, SourceLink>;
