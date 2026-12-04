import { cnFullDate, isIsoDate } from '../lib/date.ts';
import { pick } from '../lib/seed.ts';
import { spaceCjk } from '../lib/text.ts';
import { isRecord, toNumber, toText } from '../lib/validate.ts';
import { gaokaoTemplates } from '../templates/gaokao.ts';
import type { Prophecy } from './types.ts';

export interface GaokaoEntry {
  year: number;
  paper: string;
  examDate: string;
  topic: string;
  quote: string;
  note?: string;
  source: { name: string; url: string };
}

/** Keep only well-formed entries, newest year first. */
export function parseGaokao(raw: unknown): GaokaoEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: GaokaoEntry[] = [];
  for (const item of raw) {
    if (!isRecord(item) || !isRecord(item.source)) continue;
    const year = toNumber(item.year);
    const paper = toText(item.paper);
    const examDate = toText(item.examDate);
    const topic = toText(item.topic);
    const quote = toText(item.quote);
    const name = toText(item.source.name);
    const url = toText(item.source.url);
    if (year === null || paper === null || topic === null || quote === null) continue;
    if (!isIsoDate(examDate) || name === null || url === null || !/^https?:\/\//.test(url))
      continue;
    const note = toText(item.note);
    out.push({
      year,
      paper,
      examDate,
      topic,
      quote,
      ...(note === null ? {} : { note }),
      source: { name, url },
    });
  }
  return out.sort((a, b) => b.year - a.year);
}

/** Latest year whose exam is already in the past for the reader. */
export function latestGaokao(entries: readonly GaokaoEntry[], today: string): GaokaoEntry | null {
  return entries.find((e) => e.examDate <= today) ?? null;
}

export function renderGaokao(e: GaokaoEntry, today: string): Prophecy {
  const template = pick(gaokaoTemplates, `${today}:gaokao`);
  const { body, closing } = template({
    year: e.year,
    paper: e.paper,
    examDate: cnFullDate(e.examDate),
    quote: e.quote,
  });
  return {
    key: 'gaokao',
    desk: '押题组',
    title: `我们押中了 ${e.year} 年全部作文题`,
    eventDate: e.examDate,
    eventTime: '语文开考时',
    body: spaceCjk(body),
    closing: spaceCjk(closing),
    sources: [{ label: e.source.name, href: e.source.url }],
  };
}
