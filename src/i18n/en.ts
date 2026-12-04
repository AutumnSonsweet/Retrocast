import type { Prophecy } from '../domains/types.ts';
import { enDayDate, enMonthDay, enRelativeDay } from '../en/format.ts';
import type { Locale } from '../ui/locale.ts';

/** `Yesterday, at the close`, or a dated label for anything older. */
export function fulfilledLabelEn(p: Prophecy, today: string): string {
  return `${enRelativeDay(p.eventDate, today)}, ${p.eventTime}`;
}

export const EN: Locale = {
  card: {
    whenLabel: 'Came true',
    fulfilled: fulfilledLabelEn,
    sourcesLabel: 'Data: ',
    sourceJoin: ', ',
    sourceNote: (note) => ` (${note})`,
    share: 'Save as image',
    srFulfilled: ' (came true)',
    resting: 'This desk is off today.',
    restingNote: (lastSeen) =>
      lastSeen
        ? `Our source missed its deadline and we would rather not guess. This desk last filed on ${enMonthDay(lastSeen)}, and that issue is in the archive.`
        : 'Our source missed its deadline and we would rather not guess.',
    moreRows: (n) => `Plus ${n} more. We got those right too.`,
    ballsLabel: (red, blue) => `${red.join(' ')}, bonus ball ${blue.join(' ')}`,
    scoreHeads: ['League', 'Home', 'Score', 'Away'],
    quoteHeads: ['Index', 'Close', 'Change'],
  },
  stamp: {
    ring: 'CERTIFIED BY RETROCAST',
    ringLength: 116,
    main: 'CORRECT',
    mainSize: 19,
    mainLength: 72,
  },
  archive: {
    day: (about) => enDayDate(about),
    count: (n) => (n === 1 ? '1 forecast, correct' : `${n} forecasts, all correct`),
    empty:
      'Retrocast has only just gone on air, so the archive is still filling up. Come back tomorrow and today’s forecasts will be here.',
    failed: 'The archive will not load right now. Try again in a little while.',
    copyLink: 'Copy link to this day',
    copied: 'Link copied.',
    copyFailed: 'Could not copy. The address bar now holds the link to this day.',
    missing: (about) =>
      `The forecasts for ${enMonthDay(about)} are not in the archive. It keeps the last 30 days.`,
    future: 'That day is not over yet. Retrocast only forecasts what has already happened.',
  },
  share: {
    brand: 'Retrocast',
    report: 'Forecast report',
    tagline: 'Accuracy: 100%. Lead time: minus 24 hours.',
    when: (label) => `Came true: ${label}`,
    site: 'autumnsonsweet.github.io/Retrocast/en',
    signoff: 'Retrocast only forecasts what has already happened.',
    font: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    title: 'Forecast report',
    fileName: (date) => `retrocast-forecast-${date}.png`,
    touchHint: 'Press and hold the image to save it, or send it straight to a friend.',
    desktopHint: 'Right-click the image to save it, or use the button below.',
    download: 'Download image',
    close: 'Close',
    failTitle: 'The image did not draw',
    failHint: 'This browser would not let us draw it. A screenshot works just as well.',
    failAlert: 'The image module did not load. A screenshot works just as well.',
  },
  city: {
    searching: (name) => `Looking back at the sky over ${name}…`,
    notFound: (q) => `Nothing found for “${q}”. Try just the city name.`,
    offlineWithList: 'City search is not answering. Here are the cities we keep on file.',
    offlineEmpty: 'City search is not answering. Try one of the cities below.',
    emptyQuery: 'Type a city first, for example “Lisbon”.',
    archiveResting:
      'We could not reach the forecast for this city, and our own files are resting today. Try again later.',
    sameCity: 'The live line is busy, so here is the forecast from our files.',
    nearCity: (name) =>
      `We could not reach the forecast for this city. The nearest one we keep on file is ${name}.`,
    noMatch: (q) => `We could not find “${q}”. Try one of the cities below.`,
  },
};
