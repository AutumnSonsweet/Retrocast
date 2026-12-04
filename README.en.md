<div align="center">
  <img src="scripts/mark.svg" width="96" alt="">
  <h1>Retrocast</h1>
  <p>Accuracy: 100%. Lead time: minus 24 hours.</p>
  <p>
    <a href="https://autumnsonsweet.github.io/Retrocast/en/"><b>Global edition</b></a> |
    <a href="https://autumnsonsweet.github.io/Retrocast/">Chinese edition</a> |
    <a href="README.md">简体中文</a>
  </p>
  <br>
  <img src="docs/en-desktop.png" width="720" alt="City lookup on the left, today's forecasts on the right">
</div>

<br>

Retrocast only forecasts things that have already happened, so it has never been wrong. Every morning it calls yesterday: the coldest and hottest cities, where the markets closed, what a euro was worth, last night's football and NBA scores, and the latest lottery draws. Type in a city and it will tell you what the weather was there yesterday.

The global edition is in English and runs on UTC. The Chinese edition runs on Beijing time and covers China. Everything on the site restates past results and is not investment or betting advice.

## Run locally

You need Node 24.

```sh
npm ci
npm run fixture-data   # sample data, no network needed
npm run dev            # http://localhost:5175/Retrocast/en/
```

Use `npm run fetch-daily` instead of `fixture-data` to pull real data. `npm run check` runs the linter, type checks, unit tests and a build, and `npm run test:e2e` runs the browser tests after `npx playwright install chromium`.

## Data sources

| Desk           | Source                                                                                                                                                                                                                                                                                              |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Weather        | [Open-Meteo](https://open-meteo.com/) (CC BY 4.0)                                                                                                                                                                                                                                                   |
| Place names    | [Wikidata](https://www.wikidata.org/) (CC0)                                                                                                                                                                                                                                                         |
| Markets        | Yahoo Finance, Eastmoney, [China Securities Index](https://www.csindex.com.cn/)                                                                                                                                                                                                                     |
| Exchange rates | RMB central parity from [CFETS](https://www.chinamoney.com.cn/chinese/bkccpr/), euro reference rates from the [European Central Bank](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html), both via [Frankfurter](https://frankfurter.dev/) |
| Football       | [TheSportsDB](https://www.thesportsdb.com/)                                                                                                                                                                                                                                                         |
| NBA            | ESPN scoreboard                                                                                                                                                                                                                                                                                     |
| Lottery        | Powerball and Mega Millions from the [New York State Gaming Commission](https://data.ny.gov/), Shuangseqiu from the [China Welfare Lottery](https://www.cwl.gov.cn/)                                                                                                                                |
| Nobel Prizes   | [Nobel Prize API](https://api.nobelprize.org/2.1/nobelPrizes) (CC0)                                                                                                                                                                                                                                 |
| Gaokao essays  | Xinhua and People's Daily, short quotes linked to the originals                                                                                                                                                                                                                                     |
| Lunar calendar | Gregorian–lunar conversion tables from the [Hong Kong Observatory](https://www.hko.gov.hk/en/gts/time/conversion1_text.htm)                                                                                                                                                                         |

## License

The code is released under the [MIT License](LICENSE). The data belongs to its sources and follows their terms.
