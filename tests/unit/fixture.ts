import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const DIR = resolve(import.meta.dirname, '../fixtures');

/** Load a saved real API response. Each call returns a fresh copy that tests may mutate. */
export function fixture(path: string): unknown {
  return JSON.parse(readFileSync(resolve(DIR, path), 'utf8')) as unknown;
}

/** Same as `fixture`, typed as a record for tests that poke at fields. */
export function fixtureRecord(path: string): Record<string, unknown> {
  const v = fixture(path);
  if (typeof v !== 'object' || v === null || Array.isArray(v))
    throw new Error(`${path} is not an object`);
  return v as Record<string, unknown>;
}
