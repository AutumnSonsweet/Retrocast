/**
 * Smoke test on a phone viewport. Expects a build made after
 * `node scripts/fixture-data.ts`: two issues, the market source broken on day
 * two. External APIs are mocked so the test never depends on the network.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, type Page, test } from '@playwright/test';

const fixture = (p: string) => readFileSync(resolve(import.meta.dirname, '../fixtures', p), 'utf8');

function watchConsole(page: Page): string[] {
  const problems: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(m.text());
  });
  page.on('pageerror', (e) => problems.push(e.message));
  return problems;
}

async function mockOpenMeteo(page: Page, forecast: 'ok' | 'down') {
  await page.route('https://geocoding-api.open-meteo.com/**', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: fixture('open-meteo/geocoding-beijing.json'),
    }),
  );
  await page.route('https://api.open-meteo.com/**', (route) =>
    forecast === 'ok'
      ? route.fulfill({
          contentType: 'application/json',
          body: fixture('open-meteo/forecast-beijing.json'),
        })
      : route.abort('failed'),
  );
}

test('first screen shows the premise and today’s cards without any request', async ({ page }) => {
  const problems = watchConsole(page);
  const external: string[] = [];
  page.on('request', (r) => {
    if (!r.url().startsWith('http://localhost')) external.push(r.url());
  });
  await page.goto('./');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('马后炮 AI');
  await expect(page.getByText('预测准确率 100%，预测时效 −24 小时。')).toBeVisible();
  await expect(page.locator('#record')).toContainText(/累计预测 [\d,]+ 次，命中 [\d,]+ 次。/);
  await expect(page.locator('#cards .card').first()).toBeVisible();
  await expect(page.locator('.card-weather .card-body')).toContainText('12 月 3 日');
  await expect(page.locator('.card-gaokao')).toContainText('押中');
  // 12 月 3 日 was no festival.
  await expect(page.locator('.card-festival')).toHaveCount(0);
  await expect(page.locator('.card-lottery .ball')).toHaveCount(7);
  const text = (await page.locator('body').textContent()) ?? '';
  expect(text).not.toMatch(/undefined|NaN|\[object Object\]/);
  // No decorative middle dots anywhere, the tab title included.
  expect(`${text}${await page.title()}`).not.toContain('·');
  expect(external).toEqual([]);
  expect(problems).toEqual([]);
});

test('a broken source rests its own card and nothing else', async ({ page }) => {
  await page.goto('./');
  const market = page.locator('.card-resting.card-market');
  await expect(market).toContainText('本领域今日休息');
  await expect(market).toContainText('上一次营业是 12 月 3 日');
  await expect(page.locator('.card-weather .stamp')).toHaveCount(1);
  await expect(page.locator('.card-stocks .card-body')).toContainText('88');
});

test('predicts yesterday’s weather for a searched city', async ({ page }) => {
  const problems = watchConsole(page);
  await mockOpenMeteo(page, 'ok');
  await page.goto('./');
  const input = page.getByRole('combobox', { name: '城市名称' });
  await input.fill('北京');
  await expect(page.getByRole('option').first()).toHaveText('北京');
  await expect(page.getByRole('option').nth(1)).toHaveText('北京重庆');
  await expect(page.getByRole('option').nth(1).locator('.suggest-detail')).toHaveText('重庆');
  expect(await page.locator('#city-list').textContent()).not.toContain('·');
  await input.press('ArrowDown');
  await input.press('Enter');
  const card = page.locator('#city-result .card');
  await expect(card).toBeVisible();
  await expect(card).toContainText('12 月 3 日');
  await expect(card).toContainText('东北风 3 级');
  await expect(card.locator('.stamp')).toHaveCount(1);
  expect(await page.evaluate(() => localStorage.getItem('retrocast:last-city'))).toContain('北京');

  // The city comes back on the next visit.
  await page.reload();
  await expect(page.locator('#city-result .card')).toContainText('12 月 3 日');
  expect(problems).toEqual([]);
});

test('finds 潮州, which the geocoder only knows as 潮州市', async ({ page }) => {
  const problems = watchConsole(page);
  await page.route('https://geocoding-api.open-meteo.com/**', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: fixture('open-meteo/geocoding-empty.json'),
    }),
  );
  await page.route('https://api.open-meteo.com/**', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: fixture('open-meteo/forecast-beijing.json'),
    }),
  );
  await page.goto('./');
  const input = page.getByRole('combobox', { name: '城市名称' });
  await input.fill('潮州');
  const option = page.getByRole('option').first();
  await expect(option.locator('.suggest-name')).toHaveText('潮州');
  await expect(option.locator('.suggest-detail')).toHaveText('广东');
  await input.press('Enter');
  await expect(page.locator('#city-result .card-title')).toHaveText('潮州');
  await expect(page.locator('#city-result .card-body')).toContainText('潮州');

  // One character is enough to start, and a same-sounding slip still lands.
  await input.fill('朝州');
  await expect(page.getByRole('option').first().locator('.suggest-name')).toHaveText('潮州');
  expect(problems).toEqual([]);
});

test('still searches through the geocoder when the place table never arrives', async ({ page }) => {
  const problems = watchConsole(page);
  await mockOpenMeteo(page, 'ok');
  // A stalled connection: the table's chunk is requested and never answered.
  let asked = false;
  await page.route(/cn-places/, () => {
    asked = true;
  });
  await page.goto('./');
  const input = page.getByRole('combobox', { name: '城市名称' });
  await input.fill('北京');
  await expect(page.getByRole('option').first()).toHaveText('北京', { timeout: 6_000 });
  expect(asked).toBe(true);
  await input.fill('');
  await input.fill('北京市');
  await page.getByRole('button', { name: '预测' }).click();
  await expect(page.locator('#city-result .card')).toContainText('12 月 3 日', { timeout: 6_000 });
  expect(problems).toEqual([]);
});

test('falls back to the baked cities when Open-Meteo is unreachable', async ({ page }) => {
  await mockOpenMeteo(page, 'down');
  await page.goto('./');
  await page.locator('.chip', { hasText: '成都' }).click();
  await expect(page.locator('#city-status')).toContainText('存档');
  await expect(page.locator('#city-result .card')).toContainText('成都');
});

test('the share image opens as a long-press-able picture', async ({ page }) => {
  await page.goto('./');
  await page.locator('.card-weather .share-btn').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('img')).toHaveAttribute('src', /^data:image\/png;base64,/);
  await expect(dialog).toContainText('长按图片保存');
  await dialog.getByRole('button', { name: '关闭' }).click();
  await expect(dialog).toBeHidden();
});

test.describe('on a desktop', () => {
  test.use({
    isMobile: false,
    hasTouch: false,
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
  });

  test('the share image comes with a download button and no saving hint', async ({ page }) => {
    await page.goto('./');
    await page.locator('.card-weather .share-btn').click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('link', { name: '下载图片' })).toHaveAttribute(
      'download',
      /\.png$/,
    );
    await expect(dialog.locator('.share-hint')).toHaveCount(0);
    await expect(dialog).not.toContainText('另存为');
  });
});

test('the archive lists past issues once scrolled to', async ({ page }) => {
  await page.goto('./');
  await page.locator('#archive-h').scrollIntoViewIfNeeded();
  const past = page.locator('details.past');
  await expect(past).toHaveCount(1);
  await expect(past.locator('summary')).toContainText('12 月 2 日');
  await expect(past.locator('summary')).toContainText('全部应验');
  await past.locator('summary').click();
  await expect(past.locator('.past-item').first()).toBeVisible();
  await expect(past).toContainText('12 月 2 日');
});

test('each past issue has a link of its own', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('./#2026-12-02');
  const past = page.locator('[id="2026-12-02"]');
  await expect(past).toHaveJSProperty('open', true);
  await expect(past.locator('summary')).toBeInViewport();
  await past.getByRole('button', { name: '复制本期链接' }).click();
  await expect(past.getByRole('status')).toHaveText('链接已复制。');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(
    /\/Retrocast\/#2026-12-02$/,
  );
});

/** Moves the fixture issues: the newest to `latest`, the one before it to `past`. */
async function moveIssues(page: Page, latest: string, past: string) {
  const swap = (text: string) =>
    text
      .replace('"day":{"date":"2026-12-04"', `"day":{"date":"${latest}"`)
      .replace('{"date":"2026-12-04","generatedAt"', `{"date":"${latest}","generatedAt"`)
      .replace('{"date":"2026-12-03","generatedAt"', `{"date":"${past}","generatedAt"`);
  for (const url of [/\/Retrocast\/$/, /\/data\/archive\.json$/]) {
    await page.route(url, async (route) => {
      const res = await route.fetch();
      await route.fulfill({ response: res, body: swap(await res.text()) });
    });
  }
}

test('the day after a festival brings a card for it, in the archive too', async ({ page }) => {
  const problems = watchConsole(page);
  await page.clock.setFixedTime(new Date('2026-09-26T08:00:00+08:00'));
  // The newest issue reports on 中秋节, the one before on 除夕.
  await moveIssues(page, '2026-09-26', '2026-02-17');
  await page.goto('./');
  const card = page.locator('#cards .card-festival');
  await expect(card.getByRole('heading', { name: '中秋节' })).toBeVisible();
  await expect(card.locator('.card-when')).toHaveText('应验时间 昨天 0:00');
  await expect(card.locator('.ex-pairs')).toHaveText(
    '公历2026 年 9 月 25 日农历丙午年八月十五节日中秋节',
  );
  await expect(card.getByRole('link', { name: '香港天文台' })).toHaveAttribute(
    'href',
    /hko\.gov\.hk/,
  );

  await page.goto('./#2026-02-16');
  const past = page.locator('[id="2026-02-16"]');
  await expect(past).toHaveJSProperty('open', true);
  await expect(past.locator('.past-item').last()).toContainText('历法组除夕');
  await expect(past.locator('.past-item').last()).toContainText('腊月廿九');
  expect(problems).toEqual([]);
});

test('a link to a day the archive does not hold says why', async ({ page }) => {
  await page.goto('./#2026-10-01');
  const note = page.locator('.archive-note');
  await expect(note).toHaveText('10 月 1 日的预言不在往期里。往期只保留最近 30 天。');
  await expect(note).toBeInViewport();
  // Changing only the hash keeps the page and answers again.
  await page.goto('./#2099-01-01');
  await expect(note).toHaveText('这一天还没过完。本台只预测已经发生的事。');
  // The newest issue is the cards at the top, not an archive entry.
  await page.goto('./#2026-12-03');
  await expect(note).toHaveCount(0);
  await expect(page.locator('#today-h')).toBeInViewport();
});
