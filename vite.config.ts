import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { CITIES, HOT_CITY_IDS } from './src/domains/cities.ts';
import { WORLD_CITIES, WORLD_HOT_IDS } from './src/en/cities.ts';

const ROOT = import.meta.dirname;

interface PageData {
  latestFile: string;
  chips: readonly { id: string; name: string }[];
}

function chipsOf(
  cities: readonly { id: string; name: string }[],
  hot: readonly string[],
): { id: string; name: string }[] {
  return hot
    .map((id) => cities.find((c) => c.id === id))
    .filter((c): c is { id: string; name: string } => c !== undefined);
}

const PAGES: Record<'zh' | 'en', PageData> = {
  zh: {
    latestFile: resolve(ROOT, 'public/data/latest.json'),
    chips: chipsOf(CITIES, HOT_CITY_IDS),
  },
  en: {
    latestFile: resolve(ROOT, 'public/en/data/latest.json'),
    chips: chipsOf(WORLD_CITIES, WORLD_HOT_IDS),
  },
};

function latestTag(file: string): string {
  if (!existsSync(file)) return '';
  try {
    const json = JSON.stringify(JSON.parse(readFileSync(file, 'utf8')));
    return `<script type="application/json" id="rc-latest">${json.replaceAll('<', '\\u003c')}</script>`;
  } catch {
    return '';
  }
}

/**
 * Inline today's issue (and the static city chips) into each edition's page so
 * the first screen renders without a network request. With no data file the
 * page still works: every desk shows its "resting" card.
 */
function inlineLatest(): Plugin {
  return {
    name: 'retrocast-inline-latest',
    transformIndexHtml(html, ctx) {
      const isEn = /[\\/]en[\\/]index\.html$/.test(ctx.filename) || ctx.path.startsWith('/en/');
      const page = PAGES[isEn ? 'en' : 'zh'];
      // The hot-city chips are static: print them so they take their space before JS runs.
      const chips = page.chips
        .map((c) => `<button type="button" class="chip" data-city="${c.id}">${c.name}</button>`)
        .join('');
      return html
        .replace('<!--rc-latest-->', latestTag(page.latestFile))
        .replace('<!--rc-chips-->', chips);
    },
  };
}

export default defineConfig({
  base: '/Retrocast/',
  plugins: [inlineLatest()],
  build: {
    target: ['es2022', 'safari16', 'chrome107', 'edge107', 'firefox104'],
    cssTarget: ['safari16', 'chrome107', 'edge107', 'firefox104'],
    assetsInlineLimit: 0,
    rolldownOptions: {
      input: {
        main: resolve(ROOT, 'index.html'),
        en: resolve(ROOT, 'en/index.html'),
      },
    },
  },
  server: { port: 5175, strictPort: true },
  preview: { port: 5175, strictPort: true },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
    // Room for a busy CI runner; the slowest test needs about 2 s on an idle machine.
    testTimeout: 15_000,
  },
});
