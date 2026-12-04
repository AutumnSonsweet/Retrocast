import type { Template } from '../../templates/types.ts';

export interface FootballContextEn {
  /** `Wednesday, December 2` */
  date: string;
  /** `two`, `10` */
  count: string;
  /** `the Premier League and La Liga` */
  leagues: string;
  /** League of the headline match, `the Premier League`. */
  hlLeague: string;
  /** `Chelsea 2–1 Crystal Palace` */
  headline: string;
  /** `the other match` or `the other 9 matches` */
  others: string;
}

export const footballTemplatesEn: readonly Template<FootballContextEn>[] = [
  (c) => ({
    body: `Retrocast’s sports desk forecasts that on ${c.date} there were ${c.count} matches in ${c.leagues}. In ${c.hlLeague}, ${c.headline}. The full results are below.`,
    closing: 'Every score matched our forecast, goal for goal.',
  }),
  (c) => ({
    body: `Our commentator has now watched the games and is ready to make his predictions. ${c.date}: ${c.count} matches in ${c.leagues}, including ${c.headline} in ${c.hlLeague}.`,
    closing: 'He got all of them right.',
  }),
  (c) => ({
    body: `Moments after the final whistle, Retrocast issued its forecast: on ${c.date}, in ${c.hlLeague}, ${c.headline}. The rest of the day’s results from ${c.leagues} follow.`,
    closing: 'Every goal was in line with our expectations.',
  }),
  (c) => ({
    body: `Ladies and gentlemen, Retrocast forecast every one of the ${c.count} matches on ${c.date}, shortly after they were played. The pick of them, in ${c.hlLeague}: ${c.headline}.`,
    closing: 'Our forecasts are never affected by form on the day.',
  }),
  (c) => ({
    body: `Our football analyst stated firmly after the game that on ${c.date}, in ${c.hlLeague}, ${c.headline}. He also called ${c.others} in ${c.leagues}, correctly.`,
    closing: 'He says it is easy if you wait until the end.',
  }),
  (c) => ({
    body: `Results forecast for ${c.leagues}. On ${c.date} there were ${c.count} matches, headed by ${c.headline} in ${c.hlLeague}. Full results in the table.`,
    closing: 'No upsets. Not for us, anyway.',
  }),
  (c) => ({
    body: `Some people try to predict the score before the game. We do it after. On ${c.date}, in ${c.hlLeague}, ${c.headline}. There were ${c.count} matches in ${c.leagues}, all listed below.`,
    closing: 'Our post-match predictions are 100% accurate.',
  }),
  (c) => ({
    body: `Our data team has studied the match footage in depth and forecasts that on ${c.date}, in ${c.hlLeague}, ${c.headline}. Of ${c.count} matches that day, not one went against our forecast.`,
    closing: 'By “in depth” we mean all the way to the end.',
  }),
  (c) => ({
    body: `And now the football forecast. On ${c.date}, ${c.leagues} produced ${c.count} matches between them. In ${c.hlLeague}, ${c.headline}.`,
    closing: 'The results were identical to our forecast.',
  }),
  (c) => ({
    body: `On ${c.date}, in ${c.hlLeague}, ${c.headline}. Retrocast knew the result the moment the final whistle went. There were ${c.count} matches in ${c.leagues} that day.`,
    closing: 'We have excellent sources.',
  }),
];

/** One match only: no counts, no "the rest". */
export const singleMatchTemplatesEn: readonly Template<FootballContextEn>[] = [
  (c) => ({
    body: `Retrocast’s sports desk forecasts that on ${c.date} there was just one match in the leagues we follow: in ${c.hlLeague}, ${c.headline}.`,
    closing: 'The score matched our forecast, goal for goal.',
  }),
  (c) => ({
    body: `Of the leagues we follow, only one played on ${c.date}. In ${c.hlLeague}, ${c.headline}.`,
    closing: 'One match, one correct forecast.',
  }),
  (c) => ({
    body: `Our commentator watched the only game of the day and is ready to call it. ${c.date}, ${c.hlLeague}: ${c.headline}.`,
    closing: 'He says he was not nervous.',
  }),
  (c) => ({
    body: `Moments after the final whistle, Retrocast issued its forecast: on ${c.date}, in ${c.hlLeague}, ${c.headline}.`,
    closing: 'We saw this score coming, by a matter of seconds.',
  }),
  (c) => ({
    body: `Some people try to predict the score before the game. We do it after. On ${c.date}, in ${c.hlLeague}, ${c.headline}.`,
    closing: 'Our post-match predictions are 100% accurate.',
  }),
  (c) => ({
    body: `The big game on ${c.date}, which was also the only game: ${c.headline}, in ${c.hlLeague}.`,
    closing: 'We called every match that day. There was one.',
  }),
  (c) => ({
    body: `Our football analyst stated firmly after the game that on ${c.date}, in ${c.hlLeague}, ${c.headline}.`,
    closing: 'He says it is easy if you wait until the end.',
  }),
  (c) => ({
    body: `And now the football forecast. On ${c.date}, in ${c.hlLeague}, ${c.headline}. That was the only match.`,
    closing: 'The result was identical to our forecast.',
  }),
];

export interface QuietDayContextEn {
  date: string;
  leagues: string;
}

export const noMatchTemplatesEn: readonly Template<QuietDayContextEn>[] = [
  (c) => ({
    body: `On ${c.date} there were no matches in ${c.leagues}. Retrocast’s forecast: no matches.`,
    closing: 'This forecast was also correct.',
  }),
  (c) => ({
    body: `Retrocast’s sports desk forecasts that ${c.leagues} all took ${c.date} off.`,
    closing: 'Not a ball was kicked. We were right.',
  }),
  (c) => ({
    body: `Our forecast for the football on ${c.date}: no fixtures in ${c.leagues}.`,
    closing: 'Zero matches, zero mistakes.',
  }),
  (c) => ({
    body: `Our commentator had his predictions ready, but on ${c.date} ${c.leagues} had nothing scheduled.`,
    closing: 'He predicted that as well.',
  }),
  (c) => ({
    body: `On ${c.date}, ${c.leagues} rested. We forecast a blank scoresheet.`,
    closing: 'Correct.',
  }),
  (c) => ({
    body: `Our football analyst can confirm, after the fact, that ${c.leagues} did not play a single match on ${c.date}.`,
    closing: 'He is very sure about this.',
  }),
  (c) => ({
    body: `No matches in ${c.leagues} on ${c.date}. We did not forecast any scores, so we did not get any wrong.`,
    closing: 'Accuracy remains at 100%.',
  }),
  (c) => ({
    body: `Retrocast’s football forecast for ${c.date}: nothing, anywhere in ${c.leagues}.`,
    closing: 'Nothing is still a result, and we called it.',
  }),
];
