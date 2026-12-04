import { fetchJson } from '../lib/http.ts';

export const LATEST_SCRIPT_ID = 'rc-latest';

/** Today's issue is inlined into the page at build time, so first paint needs no request. */
export function readInline<T>(parse: (v: unknown) => T, doc: Document = document): T {
  const el = doc.getElementById(LATEST_SCRIPT_ID);
  if (!el?.textContent) return parse(null);
  try {
    return parse(JSON.parse(el.textContent));
  } catch {
    return parse(null);
  }
}

/** Data folder of an edition, relative to the site root: `data/` or `en/data/`. */
export function dataUrl(file: string, folder = 'data/'): string {
  return `${import.meta.env.BASE_URL}${folder}${file}`;
}

export async function loadJson<T>(
  file: string,
  folder: string,
  parse: (v: unknown) => T,
): Promise<T> {
  const raw = await fetchJson(dataUrl(file, folder), { timeoutMs: 8_000 });
  return parse(raw);
}
