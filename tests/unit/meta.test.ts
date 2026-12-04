/**
 * What other sites and browsers read from each edition's <head>: canonical
 * and language alternates, and the preview text.
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(import.meta.dirname, '../..');
const SITE = 'https://autumnsonsweet.github.io/Retrocast/';

const EDITIONS = [
  {
    file: 'index.html',
    url: SITE,
    image: 'og-zh.png',
    locale: 'zh_CN',
    title: '马后炮 AI',
    tagline: '预测准确率 100%，预测时效 −24 小时。',
  },
  {
    file: 'en/index.html',
    url: `${SITE}en/`,
    image: 'og-en.png',
    locale: 'en_US',
    title: 'Retrocast',
    tagline: 'Accuracy: 100%. Lead time: minus 24 hours.',
  },
] as const;

function head(file: string) {
  const html = readFileSync(resolve(ROOT, file), 'utf8');
  const tag = (re: RegExp) => re.exec(html)?.[1];
  return {
    html,
    meta: (key: string) =>
      tag(new RegExp(`<meta (?:property|name)="${key}" content="([^"]*)"`)) ?? null,
    link: (rel: string, extra = '') =>
      tag(new RegExp(`<link rel="${rel}"${extra} href="([^"]*)"`)) ?? null,
  };
}

describe.each(EDITIONS)('$file', (ed) => {
  const h = head(ed.file);

  it('names its own address and both languages, with absolute URLs', () => {
    expect(h.link('canonical')).toBe(ed.url);
    expect(h.link('alternate', ' hreflang="zh-CN"')).toBe(SITE);
    expect(h.link('alternate', ' hreflang="en"')).toBe(`${SITE}en/`);
    expect(h.link('alternate', ' hreflang="x-default"')).toBe(SITE);
  });

  it('describes itself to link previews', () => {
    expect(h.meta('og:url')).toBe(ed.url);
    expect(h.meta('og:title')).toBe(ed.title);
    expect(h.meta('og:description')).toBe(ed.tagline);
    expect(h.meta('og:locale')).toBe(ed.locale);
  });

  it('shows a share card and a home-screen icon that exist in public/', () => {
    expect(h.meta('og:image')).toBe(`${SITE}${ed.image}`);
    expect(h.meta('og:image:width')).toBe('1200');
    expect(h.meta('og:image:height')).toBe('630');
    expect(h.meta('og:image:alt')).toContain(ed.tagline);
    expect(h.meta('twitter:card')).toBe('summary_large_image');
    expect(h.link('apple-touch-icon')).toBe('/apple-touch-icon.png');
    expect(existsSync(resolve(ROOT, 'public', ed.image))).toBe(true);
    expect(existsSync(resolve(ROOT, 'public', 'apple-touch-icon.png'))).toBe(true);
  });

  it('uses the one tab icon', () => {
    expect(h.html).toContain('<link rel="icon" href="/icon.svg" type="image/svg+xml" />');
  });

  it('has no decorative middle dots in anything a preview shows', () => {
    const shown = [...h.html.matchAll(/<(?:title|meta)[^>]*>/g)].join('');
    expect(shown).not.toContain('·');
  });
});
