<div align="center">
  <img src="scripts/mark.svg" width="96" alt="">
  <h1>马后炮 AI</h1>
  <p>预测准确率 100%，预测时效 −24 小时。</p>
  <p>
    <a href="https://autumnsonsweet.github.io/Retrocast/"><b>中文版</b></a> |
    <a href="https://autumnsonsweet.github.io/Retrocast/en/">英文全球版</a> |
    <a href="README.en.md">English</a>
  </p>
  <br>
  <img src="docs/zh-desktop.png" width="720" alt="左边查城市天气，右边是今日预言">
</div>

<br>

马后炮 AI 只预测已经发生的事，所以从来没有失手过。每天早上，它都会“预测”一遍昨天：哪座城市最冷，大盘收在多少点，人民币中间价报多少，哪些股票涨停，昨晚的球赛比分，还有双色球开了什么号。输入你所在的城市，它也能当场说出那里昨天的天气。

中文版按北京时间更新，英文全球版按 UTC 更新。站内所有内容都是对已发生事实的复述，不构成投资或购彩建议。

## 本地运行

需要 Node 24。

```sh
npm ci
npm run fixture-data   # 生成演示数据，不用联网
npm run dev            # http://localhost:5175/Retrocast/
```

想用真实数据，把 `fixture-data` 换成 `npm run fetch-daily`。`npm run check` 会依次跑代码检查、类型检查、单元测试和构建。浏览器测试用 `npm run test:e2e`，第一次跑之前先执行 `npx playwright install chromium`。

## 数据来源

| 版块       | 来源                                                                                                                                                                                                                                                                         |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 天气       | [Open-Meteo](https://open-meteo.com/)（CC BY 4.0）                                                                                                                                                                                                                           |
| 地名       | [Wikidata](https://www.wikidata.org/)（CC0）                                                                                                                                                                                                                                 |
| 大盘       | 东方财富、[中证指数](https://www.csindex.com.cn/)、Yahoo Finance                                                                                                                                                                                                             |
| 汇率       | 人民币中间价来自[中国外汇交易中心](https://www.chinamoney.com.cn/chinese/bkccpr/)，欧元参考汇率来自[欧洲央行](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html)，都经 [Frankfurter](https://frankfurter.dev/) 取得 |
| 足球       | [TheSportsDB](https://www.thesportsdb.com/)                                                                                                                                                                                                                                  |
| NBA        | ESPN 比分                                                                                                                                                                                                                                                                    |
| 彩票       | 双色球来自[中国福利彩票](https://www.cwl.gov.cn/)，Powerball 和 Mega Millions 来自[纽约州博彩委员会](https://data.ny.gov/)                                                                                                                                                   |
| 诺贝尔奖   | [Nobel Prize API](https://api.nobelprize.org/2.1/nobelPrizes)（CC0）                                                                                                                                                                                                         |
| 高考作文题 | 新华网、人民网，每年只引一句，附原文链接                                                                                                                                                                                                                                     |
| 农历节日   | [香港天文台](https://www.hko.gov.hk/tc/gts/time/conversion1_text.htm)的公历与农历日期对照表                                                                                                                                                                                  |

## 许可

代码以 [MIT 许可证](LICENSE)发布。数据归各自来源所有，按各自的条款使用。
