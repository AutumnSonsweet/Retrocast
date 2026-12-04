import type { Template } from '../../templates/types.ts';

export interface NbaContext {
  /** The US night, `Thursday, December 3`. */
  date: string;
  /** `three`, `11` */
  count: string;
  /** `the Miami Heat beat the Washington Wizards 125–121` */
  closest: string;
  /** `the Cleveland Cavaliers beat the Chicago Bulls by 12`; empty with one game. */
  biggest: string;
}

export const nbaTemplates: readonly Template<NbaContext>[] = [
  (c) => ({
    body: `Retrocast’s basketball desk forecasts that on ${c.date} the NBA played ${c.count} games. The closest: ${c.closest}. The least close: ${c.biggest}.`,
    closing: 'Every final score matched our forecast.',
  }),
  (c) => ({
    body: `Our courtside analyst waited for the final buzzer before making a single prediction. On ${c.date}, across ${c.count} games, ${c.closest}, and ${c.biggest}.`,
    closing: 'He calls this method waiting.',
  }),
  (c) => ({
    body: `The NBA forecast for ${c.date}, issued with the full benefit of hindsight. There were ${c.count} games. Closest finish: ${c.closest}. Biggest margin: ${c.biggest}.`,
    closing: 'Hindsight has a perfect record.',
  }),
  (c) => ({
    body: `Retrocast called every one of the ${c.count} NBA games on ${c.date} after they had finished, which is our usual practice. The tightest of them: ${c.closest}.`,
    closing: 'Other forecasters are welcome to try it.',
  }),
  (c) => ({
    body: `Some people pick winners before tip-off. We prefer to wait. On ${c.date}, ${c.closest}, and ${c.biggest}. The full slate is below.`,
    closing: 'Our record after the final buzzer is perfect.',
  }),
  (c) => ({
    body: `Our basketball desk has gone through every box score from ${c.date} and forecasts the following: ${c.closest}, and ${c.biggest}. That was ${c.count} games, with no surprises.`,
    closing: 'Box scores do not lie, and neither do we.',
  }),
  (c) => ({
    body: `On ${c.date} the NBA played ${c.count} games, and Retrocast predicted every one of them shortly after it ended. Highlights: ${c.closest}, and ${c.biggest}.`,
    closing: 'Shortly after still counts. We checked.',
  }),
  (c) => ({
    body: `The NBA played ${c.count} games on ${c.date}, and Retrocast got every one of them right, including the closest, in which ${c.closest}.`,
    closing: 'Our win-loss record stays at all wins.',
  }),
  (c) => ({
    body: `Our analyst studied the tape from ${c.date} closely. Conclusion: ${c.closest}, and ${c.biggest}.`,
    closing: 'He studied it after the games, which helps.',
  }),
  (c) => ({
    body: `This is the NBA forecast for ${c.date}. Of ${c.count} games, the closest finish came when ${c.closest}, and the most one-sided when ${c.biggest}.`,
    closing: 'Forecast and results are identical.',
  }),
];

export const singleGameTemplates: readonly Template<NbaContext>[] = [
  (c) => ({
    body: `Retrocast’s basketball desk forecasts that on ${c.date} the NBA played one game, in which ${c.closest}.`,
    closing: 'We called the whole slate.',
  }),
  (c) => ({
    body: `Just one NBA game on ${c.date}, and Retrocast predicted it after the final buzzer: ${c.closest}.`,
    closing: 'One game, one correct forecast.',
  }),
  (c) => ({
    body: `Our courtside analyst had a quiet night on ${c.date}. There was one game, in which ${c.closest}.`,
    closing: 'He got it right.',
  }),
  (c) => ({
    body: `The NBA’s entire schedule for ${c.date}, as forecast by Retrocast: ${c.closest}.`,
    closing: 'We forecast every game. There was one.',
  }),
  (c) => ({
    body: `Some people pick winners before tip-off. We prefer to wait. On ${c.date}, ${c.closest}.`,
    closing: 'Our record after the final buzzer is perfect.',
  }),
  (c) => ({
    body: `Our analyst studied the tape of the only game on ${c.date}. Conclusion: ${c.closest}.`,
    closing: 'He studied it afterwards, which helps.',
  }),
  (c) => ({
    body: `On ${c.date}, ${c.closest}. That was the only NBA game, and Retrocast predicted it correctly.`,
    closing: 'Shortly afterwards, but correctly.',
  }),
  (c) => ({
    body: `The NBA forecast for ${c.date}, issued with the full benefit of hindsight: ${c.closest}.`,
    closing: 'Hindsight has a perfect record.',
  }),
];

export interface NoGameContext {
  date: string;
}

export const noGameTemplates: readonly Template<NoGameContext>[] = [
  (c) => ({
    body: `There were no NBA games on ${c.date}. Retrocast’s forecast: no NBA games.`,
    closing: 'This forecast was also correct.',
  }),
  (c) => ({
    body: `Retrocast’s basketball desk forecasts that the NBA took ${c.date} off.`,
    closing: 'Not a shot was taken. We were right.',
  }),
  (c) => ({
    body: `Our forecast for the NBA on ${c.date}: no games.`,
    closing: 'Zero games, zero mistakes.',
  }),
  (c) => ({
    body: `Our courtside analyst sat beside an empty court on ${c.date}. The NBA had nothing scheduled.`,
    closing: 'He saw that coming, afterwards.',
  }),
  (c) => ({
    body: `No NBA games on ${c.date}. We did not forecast any scores, so we did not get any wrong.`,
    closing: 'Accuracy remains at 100%.',
  }),
  (c) => ({
    body: `Retrocast’s NBA forecast for ${c.date}: nothing, anywhere.`,
    closing: 'Nothing is still a result, and we called it.',
  }),
  (c) => ({
    body: `Our analyst can confirm, after the fact, that the NBA did not play a single game on ${c.date}.`,
    closing: 'He is very sure about this.',
  }),
  (c) => ({
    body: `On ${c.date} the NBA rested. Retrocast forecast a blank scoreboard.`,
    closing: 'Correct.',
  }),
];
