/** Tiny runtime guards for untrusted JSON. No dependencies, no `any`. */

export class ParseError extends Error {
  override name = 'ParseError';
}

export type JsonRecord = Record<string, unknown>;

export function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function expectRecord(value: unknown, what: string): JsonRecord {
  if (!isRecord(value)) throw new ParseError(`${what}: expected an object`);
  return value;
}

export function expectArray(value: unknown, what: string): unknown[] {
  if (!Array.isArray(value)) throw new ParseError(`${what}: expected an array`);
  return value;
}

/** Finite number, also accepting numeric strings like "3.14". */
export function toNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

export function expectNumber(value: unknown, what: string): number {
  const n = toNumber(value);
  if (n === null) throw new ParseError(`${what}: expected a number`);
  return n;
}

export function toText(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const s = value.trim();
  return s === '' ? null : s;
}

export function expectText(value: unknown, what: string): string {
  const s = toText(value);
  if (s === null) throw new ParseError(`${what}: expected a non-empty string`);
  return s;
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return `${error.name}: ${error.message}`;
  return String(error);
}
