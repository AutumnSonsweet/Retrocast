/**
 * Interaction audit of both editions against a running preview:
 *
 *   npm run build && npm run preview          # in one terminal
 *   node scripts/ui-audit.ts [--base=http://localhost:5175/Retrocast/] [--out=test-results/ui-audit/run] [--workers=4]
 *
 * For every viewport and colour scheme it types into the city search, picks
 * a suggestion, presses the forecast button, clicks a hot-city chip, opens
 * and closes the share overlay (button and Esc), expands the archive and the
 * gaokao history, tabs through every focusable element and follows the
 * language switch. After each step it checks that no text overlaps other
 * text or the stamp, nothing overflows the page sideways, nothing is clipped,
 * overlays sit where they belong, focus is visible, Esc closes overlays and
 * the console stays clean. Open-Meteo is answered from tests/fixtures, so the
 * run never depends on the network.
 *
 * Writes a screenshot per step, findings.json and index.html (a contact
 * sheet) to the output folder. Exits non-zero when anything is found.
 *
 *   node scripts/ui-audit.ts --compare=test-results/ui-audit
 *
 * puts the `before` and `after` runs in that folder side by side in one
 * index.html.
 */
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { type Browser, chromium, type Page } from '@playwright/test';

const ROOT = resolve(import.meta.dirname, '..');
const arg = (name: string, fallback: string) =>
  process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const BASE = arg('base', 'http://localhost:5175/Retrocast/');
const OUT = resolve(ROOT, arg('out', 'test-results/ui-audit/run'));
const WORKERS = Math.max(1, Number(arg('workers', '4')) || 4);

const VIEWPORTS = [
  [1280, 720],
  [1366, 768],
  [1440, 900],
  [1536, 864],
  [1920, 1080],
  [2560, 1440],
  [390, 844],
  [360, 740],
] as const;
const SCHEMES = ['light', 'dark'] as const;
const EDITIONS = ['zh', 'en'] as const;
type Edition = (typeof EDITIONS)[number];

interface Finding {
  run: string;
  step: string;
  problem: string;
}

interface Shot {
  run: string;
  step: string;
  file: string;
}

const fixture = (p: string) => readFile(resolve(ROOT, 'tests/fixtures', p), 'utf8');

async function mockOpenMeteo(page: Page, edition: Edition): Promise<void> {
  const geo = await fixture(
    edition === 'en' ? 'open-meteo/geocoding-london-en.json' : 'open-meteo/geocoding-beijing.json',
  );
  const forecast = await fixture(
    edition === 'en' ? 'open-meteo/forecast-london.json' : 'open-meteo/forecast-beijing.json',
  );
  await page.route('https://geocoding-api.open-meteo.com/**', (r) =>
    r.fulfill({ contentType: 'application/json', body: geo }),
  );
  await page.route('https://api.open-meteo.com/**', (r) =>
    r.fulfill({ contentType: 'application/json', body: forecast }),
  );
}

/**
 * Everything that can be checked from the page as it stands. Runs in the
 * browser; returns one line per problem.
 */
function inspect(): string[] {
  const problems: string[] = [];
  const vw = document.documentElement.clientWidth;
  const visible = (el: Element) => {
    const s = getComputedStyle(el);
    if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1;
  };
  const name = (el: Element) => {
    const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/)[0] : '';
    const text = (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 24);
    return `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${cls ? `.${cls}` : ''} "${text}"`;
  };
  const isOff = (el: Element) =>
    el.closest('.sr-only, .defs, [hidden], dialog:not([open])') !== null ||
    // The body of a closed <details> is not drawn, though Chrome still reports boxes for it.
    (el.closest('details:not([open])') !== null && el.closest('summary') === null);
  /** The part of a box that is not cut away by an ancestor hiding its overflow. */
  const clipToAncestors = (el: Element, r: DOMRect): DOMRect | null => {
    let { left, top, right, bottom } = r;
    for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
      const s = getComputedStyle(a);
      if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
      const c = a.getBoundingClientRect();
      if (s.overflowX !== 'visible') {
        left = Math.max(left, c.left);
        right = Math.min(right, c.right);
      }
      if (s.overflowY !== 'visible') {
        top = Math.max(top, c.top);
        bottom = Math.min(bottom, c.bottom);
      }
    }
    if (right - left <= 1 || bottom - top <= 1) return null;
    return new DOMRect(left, top, right - left, bottom - top);
  };

  // 1. Nothing pushes the page sideways.
  if (document.documentElement.scrollWidth > vw + 1) {
    problems.push(`page scrolls sideways: ${document.documentElement.scrollWidth}px > ${vw}px`);
  }

  // 2. Text: every line on screen, gathered from the text nodes themselves.
  interface Line {
    el: Element;
    r: DOMRect;
  }
  const lines: Line[] = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const el = n.parentElement;
    if (!el || (n.textContent ?? '').trim() === '' || isOff(el) || !visible(el)) continue;
    if (el.closest('svg')) continue;
    const range = document.createRange();
    range.selectNodeContents(n);
    for (const raw of range.getClientRects()) {
      const r = raw.width > 1 && raw.height > 1 ? clipToAncestors(el, raw) : null;
      if (r) lines.push({ el, r });
    }
  }
  // 2a. Text sticking out past the right edge of the window.
  for (const { el, r } of lines) {
    if (r.right > vw + 1 || r.left < -1) problems.push(`text outside the window: ${name(el)}`);
  }
  // 2b. Text over text. A line may only meet lines of its own element.
  const sorted = [...lines].sort((a, b) => a.r.top - b.r.top);
  const shrink = 1.5;
  for (let i = 0; i < sorted.length; i++) {
    const a = sorted[i];
    if (!a) continue;
    for (let j = i + 1; j < sorted.length; j++) {
      const b = sorted[j];
      if (!b || b.r.top >= a.r.bottom - shrink) break;
      if (a.el === b.el) continue;
      // Inside an open overlay, text overlapping the page below is expected.
      const overlay = (x: Element) => x.closest('dialog[open], #city-list');
      if (Boolean(overlay(a.el)) !== Boolean(overlay(b.el))) continue;
      const hit =
        a.r.left < b.r.right - shrink &&
        b.r.left < a.r.right - shrink &&
        a.r.top < b.r.bottom - shrink &&
        b.r.top < a.r.bottom - shrink;
      if (hit) problems.push(`text overlaps: ${name(a.el)} and ${name(b.el)}`);
    }
  }
  // 2c. Text under a stamp.
  for (const stamp of document.querySelectorAll('.stamp')) {
    if (!visible(stamp)) continue;
    const s = stamp.getBoundingClientRect();
    const cx = (s.left + s.right) / 2;
    const cy = (s.top + s.bottom) / 2;
    const rad = (stamp as SVGElement).clientWidth / 2 || s.width / 2;
    for (const { el, r } of lines) {
      if (!stamp.parentElement?.contains(el)) continue;
      const dx = Math.max(r.left - cx, 0, cx - r.right);
      const dy = Math.max(r.top - cy, 0, cy - r.bottom);
      if (dx * dx + dy * dy < rad * rad) problems.push(`stamp covers ${name(el)}`);
    }
  }

  // 3. Clipping: content cut off by a box that hides its overflow, unless it ends in an ellipsis on purpose.
  for (const el of document.querySelectorAll('body *')) {
    if (isOff(el) || !visible(el) || el.closest('svg')) continue;
    const s = getComputedStyle(el);
    const clipsX = s.overflowX !== 'visible';
    const clipsY = s.overflowY === 'hidden' || s.overflowY === 'clip';
    const html = el as HTMLElement;
    if (s.textOverflow === 'ellipsis') continue;
    if (clipsX && s.overflowX !== 'auto' && html.scrollWidth > html.clientWidth + 1) {
      problems.push(`clipped sideways: ${name(el)} (${html.scrollWidth} > ${html.clientWidth})`);
    }
    if (clipsY && html.scrollHeight > html.clientHeight + 1 && el.tagName !== 'DETAILS') {
      problems.push(
        `clipped at the bottom: ${name(el)} (${html.scrollHeight} > ${html.clientHeight})`,
      );
    }
  }
  // Controls must show their whole label.
  for (const el of document.querySelectorAll('button, a.btn-primary, .chip, .lang-switch, input')) {
    if (isOff(el) || !visible(el)) continue;
    const html = el as HTMLElement;
    if (html.scrollWidth > html.clientWidth + 1) problems.push(`label cut off: ${name(el)}`);
    const r = el.getBoundingClientRect();
    if (r.right > vw + 1) problems.push(`control past the window edge: ${name(el)}`);
    if (r.height < 24 && el.tagName !== 'INPUT')
      problems.push(`tap target under 24px: ${name(el)}`);
  }

  // 4. Overlays sit where they belong.
  const list = document.querySelector('#city-list');
  const box = document.querySelector('.search-box');
  const input = document.querySelector('#city-input');
  if (list && box && input && visible(list)) {
    const l = list.getBoundingClientRect();
    const i = input.getBoundingClientRect();
    if (l.top < i.bottom - 1) problems.push('suggestions cover the search box');
    if (l.right > vw + 1 || l.left < 0) problems.push('suggestions run past the window');
    // A list that scrolls is fine; one whose end is below the window is not.
    if (l.bottom > window.innerHeight + 1)
      problems.push('suggestions run past the bottom of the window');
  }
  const dialog = document.querySelector('dialog[open]');
  if (dialog) {
    const d = dialog.getBoundingClientRect();
    if (d.left < 0 || d.right > vw + 1 || d.top < 0 || d.bottom > window.innerHeight + 1) {
      problems.push('the share overlay does not fit in the window');
    }
    // The report and its buttons are seen at once, without scrolling the overlay.
    if (dialog.scrollHeight > dialog.clientHeight + 1) {
      problems.push('the share overlay has to be scrolled to reach its buttons');
    }
    for (const b of dialog.querySelectorAll('button, a')) {
      const r = b.getBoundingClientRect();
      if (r.top < d.top - 1 || r.bottom > d.bottom + 1) {
        problems.push(`overlay button out of view: ${name(b)}`);
      }
    }
  }
  return problems;
}

/** Tab through the page; every stop must show a focus ring and be on screen once focused. */
async function tabThrough(page: Page): Promise<string[]> {
  const problems: string[] = [];
  await page.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    window.scrollTo(0, 0);
  });
  const seen = new Set<string>();
  for (let i = 0; i < 80; i++) {
    await page.keyboard.press('Tab');
    const info = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return null;
      const s = getComputedStyle(el);
      const ring =
        (s.outlineStyle !== 'none' && Number.parseFloat(s.outlineWidth) > 0) ||
        s.boxShadow !== 'none' ||
        // The search input shows focus on its box.
        Boolean(el.closest('.search-box:focus-within'));
      const r = el.getBoundingClientRect();
      const onScreen =
        r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth;
      const key = String([...document.querySelectorAll('*')].indexOf(el));
      return {
        key,
        ring,
        onScreen,
        label: `${el.tagName.toLowerCase()} "${(el.textContent ?? '').trim().slice(0, 24)}"`,
      };
    });
    if (!info) continue;
    if (seen.has(info.key)) break;
    seen.add(info.key);
    if (!info.ring) problems.push(`no visible focus: ${info.label}`);
    if (!info.onScreen) problems.push(`focused but off screen: ${info.label}`);
  }
  if (seen.size < 5) problems.push(`only ${seen.size} stops when tabbing`);
  return problems;
}

async function audit(
  browser: Browser,
  edition: Edition,
  [width, height]: readonly [number, number],
  scheme: (typeof SCHEMES)[number],
  findings: Finding[],
  shots: Shot[],
): Promise<void> {
  const run = `${edition}-${width}x${height}-${scheme}`;
  const phone = width < 600;
  const context = await browser.newContext({
    viewport: { width, height },
    colorScheme: scheme,
    isMobile: phone,
    hasTouch: phone,
    deviceScaleFactor: 1,
    locale: edition === 'zh' ? 'zh-CN' : 'en-GB',
  });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  await mockOpenMeteo(page, edition);
  const note = (step: string, problems: readonly string[]) => {
    for (const problem of new Set(problems)) findings.push({ run, step, problem });
  };
  const check = async (step: string, shot = true) => {
    note(step, await page.evaluate(inspect));
    if (shot) {
      const file = `${run}-${step}.jpg`;
      await page.screenshot({ path: resolve(OUT, file), type: 'jpeg', quality: 72 });
      shots.push({ run, step, file });
    }
  };
  // Measure the page at rest: a busy machine can still be mid-way through the
  // stamp's landing (it starts at 1.9x, inside the card's clip) after 450 ms.
  const settle = async () => {
    await page.waitForTimeout(450);
    await page
      .waitForFunction(
        () => document.getAnimations().every((a) => a.playState !== 'running'),
        null,
        {
          timeout: 3_000,
        },
      )
      .catch(() => {});
  };
  const t =
    edition === 'zh'
      ? { query: '北京', partial: '潮', name: '城市名称', share: '保存图片', close: '关闭' }
      : {
          query: 'London',
          partial: 'Lon',
          name: 'City name',
          share: 'Save as image',
          close: 'Close',
        };

  let step = 'load';
  try {
    await page.goto(`${BASE}${edition === 'en' ? 'en/' : ''}`);
    await page.locator('#cards .card').first().waitFor();
    await settle();
    await check('1-idle');

    // City search: type, see suggestions, Esc closes them, pick one.
    step = 'search';
    const input = page.getByRole('combobox', { name: t.name });
    await input.click();
    await input.fill(t.partial);
    await page.locator('#city-list [role="option"]').first().waitFor({ timeout: 5_000 });
    await check('2-suggest-partial', false);
    await input.fill(t.query);
    await page.waitForTimeout(700);
    await page.locator('#city-list [role="option"]').first().waitFor({ timeout: 5_000 });
    await check('2-suggest');
    await page.keyboard.press('Escape');
    if (await page.locator('#city-list').isVisible())
      note('2-suggest', ['Esc leaves the suggestions open']);
    await input.fill('');
    await input.fill(t.query);
    await page.locator('#city-list [role="option"]').first().waitFor({ timeout: 5_000 });
    await page.locator('#city-list [role="option"]').first().click();
    await page.locator('#city-result .card .stamp').waitFor();
    await settle();
    await page.locator('#city-result').scrollIntoViewIfNeeded();
    await check('3-city');

    // The forecast button, empty and with a name.
    step = 'forecast button';
    await input.fill('');
    await page.locator('#city-form button[type="submit"]').click();
    await settle();
    await check('4-empty-submit', false);
    await input.fill(t.query);
    await page.locator('#city-form button[type="submit"]').click();
    await page.locator('#city-result .card .stamp').waitFor();
    await settle();
    await check('4-submit', false);

    // A hot-city chip.
    step = 'chip';
    await page.locator('#city-chips .chip').nth(2).click();
    await page.locator('#city-result .card .stamp').waitFor();
    await settle();
    await check('5-chip', false);

    // The share overlay: open, Esc, open, close button.
    step = 'share';
    const shareBtn = page.locator('#cards .share-btn').first();
    await shareBtn.scrollIntoViewIfNeeded();
    await shareBtn.click();
    const dialog = page.locator('dialog[open]');
    await dialog.locator('img').waitFor();
    await settle();
    await check('6-share');
    await page.keyboard.press('Escape');
    await settle();
    if ((await dialog.count()) > 0) note('6-share', ['Esc leaves the share overlay open']);
    await shareBtn.click();
    await dialog.locator('img').waitFor();
    await page.getByRole('button', { name: t.close }).click();
    await settle();
    if ((await dialog.count()) > 0) note('6-share', ['the close button leaves the overlay open']);

    // Expanders: the archive (loaded once scrolled to), and the gaokao history in the Chinese edition.
    step = 'archive';
    await page.locator('#archive').scrollIntoViewIfNeeded();
    await page.waitForFunction(
      () => !/正在调档|Retrieving/.test(document.querySelector('#archive-list')?.textContent ?? ''),
      null,
      { timeout: 8_000 },
    );
    await settle();
    const past = page.locator('details.past summary').first();
    if ((await past.count()) > 0) {
      await past.click();
      await settle();
    }
    await check('7-archive');
    step = 'gaokao';
    const gk = page.locator('.gaokao-history summary');
    if ((await gk.count()) > 0) {
      await gk.scrollIntoViewIfNeeded();
      await gk.click();
      await settle();
      await check('8-gaokao');
    }

    // Keyboard.
    step = 'focus';
    // A fresh load, so tabbing starts at the top rather than where the last click left it.
    await page.reload();
    await page.locator('#cards .card').first().waitFor();
    note('9-focus', await tabThrough(page));

    // External links open in a new tab, safely.
    const links = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLAnchorElement>('a[href^="http"]')]
        .filter((a) => a.target !== '_blank' || !a.rel.includes('noopener'))
        .map((a) => a.href),
    );
    note(
      '9-links',
      links.map((h) => `external link without target=_blank rel=noopener: ${h}`),
    );

    // The language switch, there and back.
    step = 'switch';
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.locator('.lang-switch').click();
    await page.locator('#cards .card').first().waitFor();
    const lang = await page.evaluate(() => document.documentElement.lang);
    if (lang === (edition === 'zh' ? 'zh-CN' : 'en'))
      note('10-switch', ['the language switch did not switch']);
    await settle();
    await check('10-switch', false);
    await page.goBack();
    await page.locator('#cards .card').first().waitFor();
  } catch (e) {
    note(step, [
      `interaction failed: ${e instanceof Error ? e.message.split('\n')[0] : String(e)}`,
    ]);
  }
  note(
    'console',
    errors.map((e) => `console error: ${e}`),
  );
  await context.close();
}

function contactSheet(findings: readonly Finding[], shots: readonly Shot[]): string {
  const esc = (s: string) =>
    s
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');
  const runs = [...new Set(shots.map((s) => s.run))];
  const rows = runs
    .map((run) => {
      const own = findings.filter((f) => f.run === run);
      const cells = shots
        .filter((s) => s.run === run)
        .map(
          (s) =>
            `<figure><a href="${esc(s.file)}"><img loading="lazy" src="${esc(s.file)}" alt=""></a><figcaption>${esc(s.step)}</figcaption></figure>`,
        )
        .join('');
      const list = own.length
        ? `<ul>${own.map((f) => `<li><b>${esc(f.step)}</b> ${esc(f.problem)}</li>`).join('')}</ul>`
        : '<p class="ok">No findings.</p>';
      return `<section><h2>${esc(run)}</h2>${list}<div class="strip">${cells}</div></section>`;
    })
    .join('\n');
  return `<!doctype html><meta charset="utf-8"><title>Retrocast UI audit</title>
<style>
body{font:14px/1.5 system-ui,sans-serif;margin:24px;color:#222;background:#faf8f4}
h1{font-size:20px}h2{font-size:15px;margin:28px 0 6px}
.strip{display:flex;gap:10px;overflow-x:auto;padding-bottom:6px}
figure{margin:0;flex:none}figure img{height:220px;border:1px solid #ccc;display:block}
figcaption{font-size:12px;color:#666}ul{margin:4px 0;color:#a33}.ok{color:#2a7a2a;margin:4px 0}
</style>
<h1>Retrocast UI audit: ${findings.length} finding${findings.length === 1 ? '' : 's'}, ${runs.length} runs</h1>
${rows}
`;
}

/** One sheet with two runs side by side, row by row. */
async function compareSheet(dir: string): Promise<void> {
  const esc = (s: string) =>
    s
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');
  const load = async (name: string) => ({
    findings: JSON.parse(await readFile(resolve(dir, name, 'findings.json'), 'utf8')) as Finding[],
    files: (await readdir(resolve(dir, name))).filter((f) => f.endsWith('.jpg')).sort(),
  });
  const before = await load('before');
  const after = await load('after');
  const runs = [
    ...new Set([...before.files, ...after.files].map((f) => f.replace(/-\d+-[^.]+\.jpg$/, ''))),
  ];
  const list = (fs: readonly Finding[], run: string) => {
    const own = [...new Set(fs.filter((f) => f.run === run).map((f) => `${f.step}: ${f.problem}`))];
    return own.length
      ? `<ul>${own.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`
      : '<p class="ok">No findings.</p>';
  };
  const strip = (name: string, files: readonly string[], run: string) =>
    files
      .filter((f) => f.startsWith(`${run}-`))
      .map(
        (f) =>
          `<figure><a href="${name}/${esc(f)}"><img loading="lazy" src="${name}/${esc(f)}" alt=""></a><figcaption>${esc(f.slice(run.length + 1, -4))}</figcaption></figure>`,
      )
      .join('');
  const rows = runs
    .map(
      (run) => `<section><h2>${esc(run)}</h2>
<div class="pair"><div><h3>Before</h3>${list(before.findings, run)}<div class="strip">${strip('before', before.files, run)}</div></div>
<div><h3>After</h3>${list(after.findings, run)}<div class="strip">${strip('after', after.files, run)}</div></div></div></section>`,
    )
    .join('\n');
  const html = `<!doctype html><meta charset="utf-8"><title>Retrocast UI audit, before and after</title>
<style>
body{font:14px/1.5 system-ui,sans-serif;margin:24px;color:#222;background:#faf8f4}
h1{font-size:20px}h2{font-size:15px;margin:32px 0 6px}h3{font-size:13px;margin:4px 0;color:#555}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:20px}
.strip{display:flex;gap:8px;overflow-x:auto;padding-bottom:6px}
figure{margin:0;flex:none}figure img{height:180px;border:1px solid #ccc;display:block}
figcaption{font-size:12px;color:#666}ul{margin:4px 0;color:#a33;font-size:13px}.ok{color:#2a7a2a;margin:4px 0}
</style>
<h1>Retrocast UI audit: ${before.findings.length} findings before, ${after.findings.length} after, ${runs.length} runs</h1>
<p>Both editions at 1280×720, 1366×768, 1440×900, 1536×864, 1920×1080, 2560×1440, 390×844 and 360×740, light and dark. Each run is in its own folder with its own index.html and findings.json.</p>
${rows}
`;
  await writeFile(resolve(dir, 'index.html'), html);
  console.log(`compared ${runs.length} runs in ${resolve(dir, 'index.html')}`);
}

async function main(): Promise<void> {
  const compare = arg('compare', '');
  if (compare) {
    await compareSheet(resolve(ROOT, compare));
    return;
  }
  await mkdir(OUT, { recursive: true });
  const browser = await chromium.launch();
  const findings: Finding[] = [];
  const shots: Shot[] = [];
  const jobs: (() => Promise<void>)[] = [];
  for (const edition of EDITIONS) {
    for (const vp of VIEWPORTS) {
      for (const scheme of SCHEMES) {
        jobs.push(() => audit(browser, edition, vp, scheme, findings, shots));
      }
    }
  }
  // A few contexts at a time; `--workers=2` goes easier on a busy machine.
  const workers = Array.from({ length: WORKERS }, async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) await job();
  });
  await Promise.all(workers);
  await browser.close();
  findings.sort((a, b) => a.run.localeCompare(b.run) || a.step.localeCompare(b.step));
  shots.sort((a, b) => a.run.localeCompare(b.run) || a.step.localeCompare(b.step));
  await writeFile(resolve(OUT, 'findings.json'), `${JSON.stringify(findings, null, 2)}\n`);
  await writeFile(resolve(OUT, 'index.html'), contactSheet(findings, shots));
  // One line per distinct problem, with how many runs show it.
  const byProblem = new Map<string, string[]>();
  for (const f of findings) {
    const key = `${f.step}: ${f.problem}`;
    byProblem.set(key, [...(byProblem.get(key) ?? []), f.run]);
  }
  for (const [problem, runs] of byProblem) {
    console.log(
      `${problem}  [${runs.length}: ${runs.slice(0, 3).join(', ')}${runs.length > 3 ? ', …' : ''}]`,
    );
  }
  console.log(`${findings.length} findings in ${shots.length} screenshots, written to ${OUT}`);
  if (findings.length > 0) process.exitCode = 1;
}

main().catch((e: unknown) => {
  console.error(e);
  process.exitCode = 1;
});
