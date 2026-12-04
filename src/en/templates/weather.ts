import type { Template } from '../../templates/types.ts';

export interface CityWeatherContext {
  /** `Thursday, December 3` */
  date: string;
  place: string;
  /** A noun phrase that follows "saw" or "had": `clear skies`, `light rain`. */
  sky: string;
  low: string;
  high: string;
  /** `northwest winds up to 14 km/h` */
  wind: string;
  /** `no precipitation` or `2.4 mm of precipitation` */
  rain: string;
}

export const cityWeatherTemplatesEn: readonly Template<CityWeatherContext>[] = [
  (c) => ({
    body: `Following a thorough review of the atmosphere, Retrocast forecasts the following for ${c.place} on ${c.date}: ${c.sky}, a low of ${c.low}, a high of ${c.high}, ${c.wind}, and ${c.rain}.`,
    closing: 'We have checked. We were right.',
  }),
  (c) => ({
    body: `Our forecasters met late into the night and reached a unanimous verdict. ${c.place}, ${c.date}: ${c.sky}, temperatures between ${c.low} and ${c.high}, ${c.wind}, and ${c.rain}.`,
    closing: 'The forecast came true in full, as forecasts made afterwards tend to.',
  }),
  (c) => ({
    body: `Here is a weather forecast that is late but accurate. ${c.place}, ${c.date}: ${c.sky}, ${c.low} to ${c.high}, ${c.wind}, and ${c.rain}.`,
    closing: 'Better late than wrong.',
  }),
  (c) => ({
    body: `Using its proprietary Already Happened model, Retrocast can reveal the weather in ${c.place} on ${c.date}: ${c.sky}, a high of ${c.high}, a low of ${c.low}, ${c.wind}, and ${c.rain}.`,
    closing: 'The model remains unbeaten.',
  }),
  (c) => ({
    body: `A public service announcement for ${c.place}. On ${c.date} the city saw ${c.sky}, a low of ${c.low}, a high of ${c.high}, ${c.wind}, and ${c.rain}. It is now too late to bring a coat.`,
    closing: 'The forecast, however, was spot on.',
  }),
  (c) => ({
    body: `Retrocast’s position on the weather in ${c.place} on ${c.date} has never wavered: ${c.sky}, ${c.low} to ${c.high}, ${c.wind}, and ${c.rain}.`,
    closing: 'History has backed us up.',
  }),
  (c) => ({
    body: `Our chief forecaster looked back at the sky over ${c.place} on ${c.date} and is prepared to state, on the record: ${c.sky}, temperatures between ${c.low} and ${c.high}, ${c.wind}, and ${c.rain}.`,
    closing: 'The chief forecaster says it was not hard.',
  }),
  (c) => ({
    body: `Lead time: minus one day. Location: ${c.place}. Forecast for ${c.date}: ${c.sky}, a low of ${c.low}, a high of ${c.high}, ${c.wind}, and ${c.rain}.`,
    closing: 'Accuracy: 100%.',
  }),
  (c) => ({
    body: `No satellite images, no computer models, no guesswork. On ${c.date}, ${c.place} had ${c.sky}, ${c.low} to ${c.high}, ${c.wind}, and ${c.rain}.`,
    closing: 'Retrocast stands by every word of this forecast.',
  }),
  (c) => ({
    body: `The following forecast has been fact-checked. ${c.place}, ${c.date}: ${c.sky}, a low of ${c.low}, a high of ${c.high}, ${c.wind}, and ${c.rain}.`,
    closing: 'Fact-checker: time.',
  }),
];

export interface WorldWeatherContext {
  date: string;
  count: string;
  cold: string;
  coldLow: string;
  hot: string;
  hotHigh: string;
  wide: string;
  wideRange: string;
}

export const worldWeatherTemplates: readonly Template<WorldWeatherContext>[] = [
  (c) => ({
    body: `Retrocast’s look back at ${c.count} major cities finds that on ${c.date} the coldest was ${c.cold}, with a low of ${c.coldLow}; the hottest was ${c.hot}, with a high of ${c.hotHigh}; and ${c.wide} had the widest swing between night and day, ${c.wideRange}.`,
    closing: 'All three forecasts came true.',
  }),
  (c) => ({
    body: `The global forecast for ${c.date}. ${c.hot} took the top temperature at ${c.hotHigh}. ${c.cold} held the bottom at ${c.coldLow}. ${c.wide} covered ${c.wideRange} in a single day.`,
    closing: 'We issued this forecast at the first opportunity, which was afterwards.',
  }),
  (c) => ({
    body: `The weather desk reports that on ${c.date}, of ${c.count} cities, ${c.cold} was the coldest at ${c.coldLow}, ${c.hot} the hottest at ${c.hotHigh}, and ${c.wide} the most changeable, with a range of ${c.wideRange}.`,
    closing: 'The forecast matches the record exactly. We would rather not say how.',
  }),
  (c) => ({
    body: `If you were in ${c.cold} on ${c.date}, you had the lowest temperature of any city we track: ${c.coldLow}. If you were in ${c.hot}, you had the highest: ${c.hotHigh}. People in ${c.wide} got a range of ${c.wideRange} in one day.`,
    closing: 'We saw it all coming, eventually.',
  }),
  (c) => ({
    body: `Retrocast forecasts that the highest temperature among the world’s major cities on ${c.date} occurred in ${c.hot}, at ${c.hotHigh}, and the lowest in ${c.cold}, at ${c.coldLow}.`,
    closing: 'Forecast issued: afterwards. Accuracy: 100%.',
  }),
  (c) => ({
    body: `Here is the world weather for ${c.date}. Hottest: ${c.hot}, ${c.hotHigh}. Coldest: ${c.cold}, ${c.coldLow}. Widest range: ${c.wide}, ${c.wideRange}.`,
    closing: 'No corrections required.',
  }),
  (c) => ({
    body: `Retrocast predicted that the lowest temperature on ${c.date} would be recorded in ${c.cold}. It was: ${c.coldLow}. On the same day the highest was recorded in ${c.hot}, at ${c.hotHigh}.`,
    closing: 'Right again.',
  }),
  (c) => ({
    body: `Most forecasters predict tomorrow. We predict yesterday. On ${c.date}, across ${c.count} major cities, ${c.hot} was the hottest at ${c.hotHigh}, ${c.cold} the coldest at ${c.coldLow}, and ${c.wide} saw the widest range, ${c.wideRange}.`,
    closing: 'This is why we have never been wrong.',
  }),
  (c) => ({
    body: `The world weather, in hindsight. On ${c.date} it was cold in ${c.cold}, at ${c.coldLow}; hot in ${c.hot}, at ${c.hotHigh}; and most changeable in ${c.wide}, with a range of ${c.wideRange}.`,
    closing: 'Results match observations.',
  }),
  (c) => ({
    body: `On analysis, temperatures in the world’s major cities on ${c.date} ran from ${c.coldLow} in ${c.cold} to ${c.hotHigh} in ${c.hot}, while ${c.wide} had the widest daily range, ${c.wideRange}.`,
    closing: 'The analysis has been confirmed by reality.',
  }),
];
