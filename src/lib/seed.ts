/**
 * Deterministic choices. Everyone who opens the page on the same day sees
 * the same template, so the seed is built from dates, never from Math.random.
 */

/** 32-bit FNV-1a hash of a string. */
export function hashString(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** mulberry32 PRNG, returns a function producing floats in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

export function seededIndex(seed: string, length: number): number {
  if (length <= 0) throw new RangeError('Cannot pick from an empty list');
  return Math.floor(mulberry32(hashString(seed))() * length);
}

export function pick<T>(items: readonly T[], seed: string): T {
  const item = items[seededIndex(seed, items.length)];
  if (item === undefined) throw new RangeError('Cannot pick from an empty list');
  return item;
}
