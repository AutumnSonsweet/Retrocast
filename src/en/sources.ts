import type { SourceLink } from '../domains/types.ts';

export const NO_ADVICE_EN = 'These are past results, not advice.';

export const SOURCES_EN = {
  openMeteo: { label: 'Open-Meteo', href: 'https://open-meteo.com/', note: 'CC BY 4.0' },
  yahoo: { label: 'Yahoo Finance', href: 'https://finance.yahoo.com/' },
  eastmoney: { label: 'Eastmoney', href: 'https://quote.eastmoney.com/' },
  ecb: {
    label: 'European Central Bank',
    href: 'https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html',
    note: 'via Frankfurter',
  },
  theSportsDb: { label: 'TheSportsDB', href: 'https://www.thesportsdb.com/' },
  espn: { label: 'ESPN', href: 'https://www.espn.com/nba/scoreboard' },
  nyLottery: {
    label: 'New York State Gaming Commission',
    href: 'https://data.ny.gov/',
    note: 'via data.ny.gov',
  },
  nobel: { label: 'Nobel Prize Outreach', href: 'https://www.nobelprize.org/', note: 'CC0' },
} as const satisfies Record<string, SourceLink>;
