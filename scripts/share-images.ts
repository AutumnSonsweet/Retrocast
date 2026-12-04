/**
 * Draws the pictures other sites and phones show for the page: the 180px
 * home-screen icon and a 1200×630 share card per edition, from the mark in
 * scripts/mark.svg. The output is committed under public/. Run it again
 * whenever the mark, a name or a tagline changes:
 *
 *   node scripts/share-images.ts
 *
 * It renders with Playwright's Chromium and the system fonts, in the site's
 * own font stacks, so run it on a machine with a CJK font (Windows, macOS, or
 * Linux with Noto CJK).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { EN } from '../src/i18n/en.ts';
import { ZH } from '../src/i18n/zh.ts';
import type { ShareText } from '../src/ui/locale.ts';

const ROOT = resolve(import.meta.dirname, '..');
const OUT = resolve(ROOT, 'public');
const MARK = readFileSync(resolve(import.meta.dirname, 'mark.svg'), 'utf8').replace(
  /<!--[\s\S]*?-->/g,
  '',
);

/** The paper-and-ink palette of src/styles.css, light scheme. */
const C = { paper: '#f5f2ec', ink: '#1d1b18', ink2: '#47433c', muted: '#6b665c', stamp: '#c23b2e' };

/** The font stacks of src/styles.css: display for the name, sans for the rest. */
const FONTS = {
  zh: {
    display:
      '"Songti SC", "STSong", "Noto Serif CJK SC", "Source Han Serif SC", "Noto Serif SC", -apple-system, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei UI", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif',
    sans: '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei UI", "Microsoft YaHei", "Noto Sans CJK SC", "Source Han Sans SC", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  },
  en: {
    display: '"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif',
    sans: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  },
} as const;

const escapeHtml = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

function page(width: number, height: number, body: string, css: string): string {
  return `<!doctype html><html><head><meta charset="utf-8"><style>
html,body{margin:0;width:${width}px;height:${height}px;overflow:hidden;background:${C.paper};color:${C.ink}}
.m svg{display:block;width:100%;height:100%}
${css}</style></head><body>${body}</body></html>`;
}

function touchIcon(): string {
  return page(
    180,
    180,
    `<div class="m">${MARK}</div>`,
    '.m{position:absolute;left:18px;top:14px;width:148px;height:148px}',
  );
}

function card(lang: 'zh' | 'en', text: ShareText): string {
  const f = FONTS[lang];
  const css = `
.m{position:absolute;left:84px;top:135px;width:360px;height:360px}
.t{position:absolute;left:490px;right:80px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center}
h1{margin:0;font-family:${f.display};font-size:${lang === 'zh' ? 112 : 108}px;font-weight:900;line-height:1.05;letter-spacing:-0.01em}
p{margin:30px 0 0;font-family:${f.sans};font-size:${lang === 'zh' ? 38 : 40}px;line-height:1.4;color:${C.ink2};text-wrap:balance}
.rule{width:112px;height:8px;margin-top:44px;background:${C.stamp};border-radius:4px}
.u{position:absolute;left:490px;bottom:48px;font-family:${f.sans};font-size:24px;color:${C.muted}}`;
  const body = `<div class="m">${MARK}</div>
<div class="t" lang="${lang === 'zh' ? 'zh-CN' : 'en'}"><h1>${escapeHtml(text.brand)}</h1><p>${escapeHtml(text.tagline)}</p><div class="rule"></div></div>
<div class="u">${escapeHtml(text.site)}</div>`;
  return page(1200, 630, body, css);
}

const jobs = [
  { file: 'apple-touch-icon.png', width: 180, height: 180, html: touchIcon() },
  { file: 'og-zh.png', width: 1200, height: 630, html: card('zh', ZH.share) },
  { file: 'og-en.png', width: 1200, height: 630, html: card('en', EN.share) },
];

const browser = await chromium.launch();
try {
  for (const job of jobs) {
    const tab = await browser.newPage({
      viewport: { width: job.width, height: job.height },
      deviceScaleFactor: 1,
      colorScheme: 'light',
    });
    await tab.setContent(job.html);
    await tab.evaluate(() => document.fonts.ready);
    await tab.screenshot({ path: resolve(OUT, job.file), type: 'png' });
    await tab.close();
    console.log(`public/${job.file}  ${job.width}x${job.height}`);
  }
} finally {
  await browser.close();
}
