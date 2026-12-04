/**
 * Smoke test of the global edition on a phone viewport, plus the desktop
 * layout of both editions. Expects a build made after
 * `node scripts/fixture-data.ts`: two issues per edition, the market source
 * broken on day two. External APIs are mocked.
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

async function mockOpenMeteo(page: Page) {
  await page.route('https://geocoding-api.open-meteo.com/**', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: fixture('open-meteo/geocoding-london-en.json'),
    }),
  );
  await page.route('https://api.open-meteo.com/**', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: fixture('open-meteo/forecast-london.json'),
    }),
  );
}

test.describe('global edition', () => {
  test('first screen shows the premise and today’s cards without any request', async ({ page }) => {
    const problems = watchConsole(page);
    const external: string[] = [];
    page.on('request', (r) => {
      if (!r.url().startsWith('http://localhost')) external.push(r.url());
    });
    await page.goto('en/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Retrocast');
    await expect(page.getByText('Accuracy: 100%. Lead time: minus 24 hours.')).toBeVisible();
    await expect(page.locator('#record')).toContainText(
      /Forecasts made: [\d,]+\. Forecasts correct: [\d,]+\./,
    );
    await expect(page.locator('.card-weather .card-body')).toContainText('December 3');
    await expect(page.locator('.card-nba .card-body')).toContainText('December 3');
    await expect(page.locator('.card-lottery .ball')).toHaveCount(12);
    await expect(page.locator('.card-lottery .card-disclaimer')).toHaveText(
      'These are past results, not advice.',
    );
    await expect(page.locator('.card-nobel .ex-pair')).toHaveCount(6);
    await expect(page.locator('.section-aside').first()).toHaveText(
      'Updated daily before 08:00 UTC',
    );
    const text = (await page.locator('body').textContent()) ?? '';
    expect(text).not.toMatch(/undefined|NaN|\[object Object\]/);
    // No decorative middle dots anywhere, the tab title included.
    expect(`${text}${await page.title()}`).not.toContain('·');
    // Only the link to the Chinese edition is in Chinese.
    const main = (await page.locator('main').textContent()) ?? '';
    expect(main).not.toMatch(/[一-鿿]/u);
    expect(external).toEqual([]);
    expect(problems).toEqual([]);
  });

  test('a broken source rests its own card and nothing else', async ({ page }) => {
    await page.goto('en/');
    const markets = page.locator('.card-resting.card-markets');
    await expect(markets).toContainText('This desk is off today.');
    await expect(markets).toContainText('last filed on December 3');
    await expect(page.locator('.card-weather .stamp')).toHaveCount(1);
  });

  test('forecasts yesterday’s weather for a searched city, in its own time zone', async ({
    page,
  }) => {
    const problems = watchConsole(page);
    await mockOpenMeteo(page);
    await page.goto('en/');
    const input = page.getByRole('combobox', { name: 'City name' });
    await input.fill('London');
    const option = page.getByRole('option').first();
    await expect(option.locator('.suggest-name')).toHaveText('London');
    await expect(option.locator('.suggest-detail')).toHaveText('England, United Kingdom');
    await input.press('ArrowDown');
    await input.press('Enter');
    const card = page.locator('#city-result .card');
    await expect(card).toContainText('Thursday, December 3');
    await expect(card).toContainText('°F');
    await expect(card).toContainText('Yesterday');
    expect(await page.evaluate(() => localStorage.getItem('retrocast:en:last-city'))).toContain(
      'London',
    );
    expect(await page.evaluate(() => localStorage.getItem('retrocast:last-city'))).toBeNull();
    expect(problems).toEqual([]);
  });

  test('the share image opens in English', async ({ page }) => {
    await page.goto('en/');
    await page.locator('.card-weather .share-btn').click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.locator('img')).toHaveAttribute('src', /^data:image\/png;base64,/);
    await expect(dialog).toContainText('Press and hold the image');
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(dialog).toBeHidden();
  });

  test('the archive keeps its own history', async ({ page }) => {
    await page.goto('en/');
    await page.locator('#archive-h').scrollIntoViewIfNeeded();
    const past = page.locator('details.past');
    await expect(past).toHaveCount(1);
    await expect(past.locator('summary')).toContainText('Wednesday, December 2');
    await expect(past.locator('summary')).toContainText('7 forecasts, all correct');
  });

  test('a past day opens from its own link', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('en/#2026-12-02');
    const past = page.locator('[id="2026-12-02"]');
    await expect(past).toHaveJSProperty('open', true);
    await expect(past).toContainText('Euro reference rates');
    await past.getByRole('button', { name: 'Copy link to this day' }).click();
    await expect(past.getByRole('status')).toHaveText('Link copied.');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(
      /\/Retrocast\/en\/#2026-12-02$/,
    );
    await page.goto('en/#2026-10-01');
    await expect(page.locator('.archive-note')).toHaveText(
      'The forecasts for October 1 are not in the archive. It keeps the last 30 days.',
    );
  });
});

test.describe('language switch', () => {
  test('goes both ways', async ({ page }) => {
    await page.goto('./');
    const toEn = page.locator('.lang-switch');
    await expect(toEn).toHaveText('English');
    await toEn.click();
    await expect(page).toHaveURL(/\/Retrocast\/en\/$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Retrocast');
    await page.locator('.lang-switch').click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('马后炮 AI');
  });
});

test.describe('desktop', () => {
  test.use({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false });

  for (const edition of ['', 'en/']) {
    test(`${edition || 'zh/'} sets the city search beside the issue without overflow`, async ({
      page,
    }) => {
      const problems = watchConsole(page);
      await page.goto(edition);
      await expect(page.locator('#cards .card').first()).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
      const city = await page.locator('#city').boundingBox();
      const today = await page.locator('#today').boundingBox();
      expect(city && today && city.x + city.width < today.x).toBe(true);
      expect(problems).toEqual([]);
    });
  }
});
