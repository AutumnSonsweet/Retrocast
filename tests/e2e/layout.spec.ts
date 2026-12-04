/**
 * Nothing on a card may overlap: not the stamp and the text, not the body and
 * the footnote, and on wide screens not the city card and the page footer.
 * Checked for both editions, light and dark, phone and desktop widths, with
 * the texts as they are and swapped for very short and very long ones.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, type Page, test } from '@playwright/test';

const fixture = (p: string) => readFileSync(resolve(import.meta.dirname, '../fixtures', p), 'utf8');

async function openWithCity(page: Page, edition: '' | 'en/') {
  const en = edition === 'en/';
  await page.route('https://geocoding-api.open-meteo.com/**', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: fixture(
        en ? 'open-meteo/geocoding-london-en.json' : 'open-meteo/geocoding-beijing.json',
      ),
    }),
  );
  await page.route('https://api.open-meteo.com/**', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: fixture(en ? 'open-meteo/forecast-london.json' : 'open-meteo/forecast-beijing.json'),
    }),
  );
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(edition);
  const input = page.locator('#city-input');
  await input.fill(en ? 'London' : '北京');
  await expect(page.getByRole('option').first()).toBeVisible();
  await input.press('ArrowDown');
  await input.press('Enter');
  await expect(page.locator('#city-result .card .stamp')).toBeVisible();
}

/** Swap every card's texts for very short or very long ones. */
async function rewrite(page: Page, length: 'short' | 'long') {
  await page.evaluate((length) => {
    const en = document.documentElement.lang === 'en';
    const long = en
      ? 'Having reviewed every reading from every station overnight, the desk can now confirm with complete confidence that the conditions described here did in fact occur, exactly as forecast, to the minute and to the tenth of a degree.'
      : '经本台首席预报员连夜复核全部观测站的读数，本台现以百分之百的置信度宣布：上述情况确实已经发生，时间分秒不差，数字精确到小数点后一位，这在整个行业里恐怕找不出第二家。';
    const short = en ? 'Sunny.' : '晴。';
    const set = (el: Element | null, text: string) => {
      const node = el?.firstChild;
      if (node) node.textContent = text;
    };
    for (const card of document.querySelectorAll('.card:not(.card-resting)')) {
      set(card.querySelector('.card-desk'), length === 'short' ? 'X' : long.slice(0, 16));
      set(card.querySelector('.card-title'), length === 'short' ? 'X' : long.slice(0, 40));
      set(card.querySelector('.card-body'), length === 'short' ? short : long);
      set(card.querySelector('.card-closing'), length === 'short' ? short : long.slice(0, 60));
    }
  }, length);
}

/** Every overlap on the page, described; an empty list is a pass. */
function overlaps(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const found: string[] = [];
    const hit = (a: DOMRect, b: DOMRect) =>
      a.left < b.right - 0.5 &&
      b.left < a.right - 0.5 &&
      a.top < b.bottom - 0.5 &&
      b.top < a.bottom - 0.5;
    const textRects = (el: Element) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
    };
    for (const card of document.querySelectorAll<HTMLElement>('.card')) {
      const name = [...card.classList].find((c) => c.startsWith('card-')) ?? 'card';
      // The card's own blocks, top to bottom, must not run into each other.
      const blocks = [...card.children].filter((c) => !c.classList.contains('stamp'));
      blocks.forEach((a, i) => {
        for (const b of blocks.slice(i + 1)) {
          if (hit(a.getBoundingClientRect(), b.getBoundingClientRect())) {
            found.push(`${name}: ${a.className} runs into ${b.className}`);
          }
        }
      });
      // The stamp is a circle; no line of text may touch it.
      const stamp = card.querySelector<SVGElement>(':scope > .stamp');
      if (!stamp) continue;
      const s = stamp.getBoundingClientRect();
      const cx = (s.left + s.right) / 2;
      const cy = (s.top + s.bottom) / 2;
      const r = (stamp.clientWidth || s.width) / 2;
      const touches = (b: DOMRect) => {
        const dx = Math.max(b.left - cx, 0, cx - b.right);
        const dy = Math.max(b.top - cy, 0, cy - b.bottom);
        return dx * dx + dy * dy < r * r;
      };
      for (const el of card.querySelectorAll(
        '.card-desk, .card-title, .card-when, .card-body, .card-closing, .card-foot, .card-foot *',
      )) {
        if (textRects(el).some(touches)) found.push(`${name}: stamp covers ${el.className}`);
      }
    }
    const city = document.querySelector('#city')?.getBoundingClientRect();
    for (const sel of ['.site-foot', '#archive', '#today']) {
      const other = document.querySelector(sel)?.getBoundingClientRect();
      if (city && other && hit(city, other)) found.push(`#city runs into ${sel}`);
    }
    return found;
  });
}

const SIZES = {
  desktop: [
    [1280, 720],
    [1440, 900],
    [1920, 1080],
    [2560, 1440],
  ],
  phone: [
    [360, 740],
    [390, 844],
    [430, 932],
  ],
} as const;

for (const [kind, sizes] of Object.entries(SIZES)) {
  for (const [width, height] of sizes) {
    for (const scheme of ['light', 'dark'] as const) {
      test.describe(`${kind} ${width}×${height} ${scheme}`, () => {
        test.use({
          viewport: { width, height },
          colorScheme: scheme,
          isMobile: kind === 'phone',
          hasTouch: kind === 'phone',
        });
        for (const edition of ['', 'en/'] as const) {
          test(`${edition || 'zh/'} has no overlapping card parts`, async ({ page }) => {
            await openWithCity(page, edition);
            expect(await overlaps(page)).toEqual([]);
            for (const length of ['short', 'long'] as const) {
              await rewrite(page, length);
              expect(await overlaps(page), length).toEqual([]);
            }
            // At the very bottom the city card must still keep clear of the footer.
            await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
            expect(await overlaps(page), 'scrolled to the bottom').toEqual([]);
            const city = await page.locator('#city').evaluate((el) => ({
              sticky: window.getComputedStyle(el).position === 'sticky',
              bottom: el.getBoundingClientRect().bottom,
            }));
            if (city.sticky) expect(city.bottom).toBeLessThanOrEqual(height);
          });
        }
      });
    }
  }
}
