/** Number formatting for Chinese copy. Never prints NaN or undefined. */

const MINUS = '−';

function signed(n: number, digits: number): string {
  const fixed = Math.abs(n).toFixed(digits);
  const isZero = Number(fixed) === 0;
  return n < 0 && !isZero ? `${MINUS}${fixed}` : fixed;
}

/** -4.12 → `−4.1℃` */
export function formatTemp(celsius: number): string {
  return `${signed(celsius, 1)}℃`;
}

/** 1042 → `1,042` */
export function formatCount(n: number): string {
  const safe = Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0;
  return safe.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** 3664.02 → `3664.02 点` */
export function formatPoints(n: number): string {
  return `${n.toFixed(2)} 点`;
}

/** Price/percent move as Chinese words: `上涨 1.89%`, `下跌 0.10%`, `平收`. */
export function formatMove(changePct: number): string {
  const pct = Math.abs(changePct).toFixed(2);
  if (Number(pct) === 0) return '平收';
  return changePct > 0 ? `上涨 ${pct}%` : `下跌 ${pct}%`;
}

/** Millimetres with one decimal, dropping a trailing `.0`. */
export function formatMm(mm: number): string {
  const s = mm.toFixed(1);
  return s.endsWith('.0') ? s.slice(0, -2) : s;
}

/** 2 → `02` */
export function pad2(n: number | string): string {
  return String(n).padStart(2, '0');
}
