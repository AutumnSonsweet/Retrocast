/**
 * The 1080×1350 "预言报告" / "Prediction report" image. Loaded on demand so it
 * costs nothing on first paint. Saving works like this: the image is shown in
 * an overlay and the reader long-presses it (WeChat cannot follow
 * `<a download>`); desktop browsers also get a download button.
 */
import type { Exhibit, Prophecy } from '../domains/types.ts';
import { hashString, mulberry32 } from '../lib/seed.ts';
import { h } from './dom.ts';
import type { CardText, Locale, StampText } from './locale.ts';
import { stampDate } from './stamp.ts';

export const WIDTH = 1080;
export const HEIGHT = 1350;
/** Side margin; the content column is 888 px wide. */
const MARGIN = 96;
const CONTENT = WIDTH - MARGIN * 2;
const STAMP_R = 96;

const C = {
  paper: '#f6f2ea',
  frame: '#e2dacb',
  chip: '#ebe4d6',
  ink: '#1d1b18',
  ink2: '#45413a',
  muted: '#6e695f',
  line: '#d9d2c5',
  accent: '#b3362b',
  stamp: '#c23b2e',
  red: '#cf3b2b',
  blue: '#2f62c8',
  gold: '#e0a526',
  white: '#ffffff',
  up: '#1f7a4d',
  down: '#b3362b',
};

/** Never at the start of a line: closing punctuation, units, and the like. */
const NO_BREAK_BEFORE = new Set([...'，。、；：！？）》」』】〕〉”’%℃…·—～,.;:!?)]}»›']);
/** Never at the end of a line: opening quotes and brackets. */
const NO_BREAK_AFTER = new Set([...'（《「『【〔〈“‘([{«‹']);

/**
 * Split into breakable tokens: runs of Latin letters, digits and the marks
 * that live inside them (`6.2°C`, `2–1`, `São`, `don’t`) stay together; CJK
 * breaks anywhere.
 */
export function tokenize(text: string): string[] {
  const raw = text.match(/[A-Za-z0-9À-ɏ.:+\-−–%℃°'’&]+|\s+|./gsu) ?? [];
  // `11 月`, `3 级`: a number keeps the character it counts.
  const out: string[] = [];
  for (let i = 0; i < raw.length; i++) {
    const [a, gap, unit] = [raw[i] ?? '', raw[i + 1], raw[i + 2]];
    if (/[0-9]$/u.test(a) && gap === ' ' && unit && /^\p{Script=Han}$/u.test(unit)) {
      out.push(`${a} ${unit}`);
      i += 2;
    } else {
      out.push(a);
    }
  }
  return out;
}

/**
 * Greedy line breaking with the usual rules for Chinese: no closing mark at
 * the start of a line and no opening mark at its end. When a closing mark
 * does not fit, the character before it moves down with it. English breaks
 * between words only.
 */
export function wrapText(measure: (s: string) => number, text: string, maxWidth: number): string[] {
  const lines: string[][] = [];
  let line: string[] = [];
  const width = (tokens: readonly string[]) => measure(tokens.join(''));
  for (const token of tokenize(text)) {
    if (line.length === 0 && /^\s+$/u.test(token)) continue;
    if (line.length === 0 || width([...line, token]) <= maxWidth) {
      line.push(token);
      continue;
    }
    if (/^\s+$/u.test(token)) {
      lines.push(line);
      line = [];
      continue;
    }
    // Carry characters down until the new line starts and the old one ends legally.
    const carry: string[] = [token];
    while (
      line.length > 1 &&
      (NO_BREAK_BEFORE.has(carry[0] ?? '') || NO_BREAK_AFTER.has(line.at(-1) ?? ''))
    ) {
      carry.unshift(line.pop() ?? '');
    }
    if (NO_BREAK_BEFORE.has(carry[0] ?? '')) {
      // Nothing left to carry: let the mark hang past the margin.
      line.push(...carry);
      continue;
    }
    lines.push(line);
    line = carry;
  }
  if (line.length > 0) lines.push(line);
  // No lone character on the last line of Chinese text (`开。`): bring one down to keep it company.
  const last = lines.at(-1);
  const before = lines.at(-2);
  const lone = last?.filter((tk) => !NO_BREAK_BEFORE.has(tk) && tk.trim() !== '');
  if (
    last &&
    before &&
    before.length > 3 &&
    lone?.length === 1 &&
    /^\p{Script=Han}$/u.test(lone[0] ?? '') &&
    /^\p{Script=Han}$/u.test(before.at(-1) ?? '')
  ) {
    last.unshift(before.pop() ?? '');
  }
  return lines.map((l) => l.join('').trim()).filter((l) => l !== '');
}

/** Cut text with an ellipsis so it fits. */
function fitText(measure: (s: string) => number, text: string, maxWidth: number): string {
  if (measure(text) <= maxWidth) return text;
  const chars = [...text];
  while (chars.length > 1 && measure(`${chars.join('')}…`) > maxWidth) chars.pop();
  return `${chars.join('').trimEnd()}…`;
}

/** At most `max` lines; the last one ends in an ellipsis if text was cut. */
function clampLines(
  measure: (s: string) => number,
  lines: readonly string[],
  max: number,
  maxWidth: number,
): string[] {
  if (lines.length <= max) return [...lines];
  const kept = lines.slice(0, max);
  kept[max - 1] = fitText(measure, `${kept[max - 1] ?? ''}${lines[max] ?? ''}`, maxWidth);
  if (!kept[max - 1]?.endsWith('…')) kept[max - 1] = `${kept[max - 1]}…`;
  return kept;
}

type Font = (size: number, weight?: number) => string;

function drawStamp(
  ctx: CanvasRenderingContext2D,
  font: Font,
  cx: number,
  cy: number,
  r: number,
  date: string,
  text: StampText,
): void {
  const size = Math.ceil(r * 2 + 24);
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const s = off.getContext('2d');
  if (!s) return;
  const o = size / 2;
  s.strokeStyle = C.stamp;
  s.fillStyle = C.stamp;
  s.lineWidth = r * 0.066;
  s.beginPath();
  s.arc(o, o, r, 0, Math.PI * 2);
  s.stroke();
  s.lineWidth = r * 0.02;
  s.beginPath();
  s.arc(o, o, r * 0.88, 0, Math.PI * 2);
  s.stroke();

  // Ring text along the top arc, shrunk until it stays on the top half.
  s.textAlign = 'center';
  s.textBaseline = 'alphabetic';
  const chars = [...text.ring];
  const radius = r * 0.72;
  const maxArc = Math.PI * radius * 0.94;
  let ringSize = Math.round(r * 0.15);
  let spacing = r * 0.03;
  let widths: number[] = [];
  let total = Number.POSITIVE_INFINITY;
  while (ringSize >= 8) {
    s.font = font(ringSize, 600);
    widths = chars.map((ch) => s.measureText(ch).width + spacing);
    total = widths.reduce((a, b) => a + b, 0);
    if (total <= maxArc) break;
    ringSize -= 1;
    spacing = Math.max(r * 0.012, spacing * 0.9);
  }
  let angle = -Math.PI / 2 - total / radius / 2;
  chars.forEach((ch, i) => {
    const w = widths[i] ?? 0;
    const a = angle + w / radius / 2;
    s.save();
    s.translate(o + Math.cos(a) * radius, o + Math.sin(a) * radius);
    s.rotate(a + Math.PI / 2);
    s.fillText(ch, 0, 0);
    s.restore();
    angle += w / radius;
  });

  // The main word, shrunk until it sits inside the inner ring.
  let mainSize = Math.round(r * 0.45);
  s.font = font(mainSize, 900);
  while (mainSize > 12 && s.measureText(text.main).width > r * 1.36) {
    mainSize -= 2;
    s.font = font(mainSize, 900);
  }
  s.textBaseline = 'middle';
  s.fillText(text.main, o, o + r * 0.1);
  s.lineWidth = r * 0.02;
  s.beginPath();
  s.moveTo(o - r * 0.55, o + r * 0.33);
  s.lineTo(o + r * 0.55, o + r * 0.33);
  s.stroke();
  s.font = font(Math.round(r * 0.15), 600);
  s.fillText(stampDate(date), o, o + r * 0.55);

  // Uneven ink: knock out specks with a seeded PRNG so every copy looks the same.
  const rand = mulberry32(hashString(date));
  s.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 900; i++) {
    const x = rand() * size;
    const y = rand() * size;
    s.globalAlpha = 0.25 + rand() * 0.75;
    s.beginPath();
    s.arc(x, y, 0.6 + rand() * 2.2, 0, Math.PI * 2);
    s.fill();
  }
  for (let i = 0; i < 7; i++) {
    s.globalAlpha = 0.12 + rand() * 0.18;
    s.beginPath();
    s.arc(rand() * size, rand() * size, r * (0.15 + rand() * 0.3), 0, Math.PI * 2);
    s.fill();
  }

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.24);
  ctx.globalAlpha = 0.92;
  ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(off, -o, -o);
  ctx.restore();
}

function ball(
  ctx: CanvasRenderingContext2D,
  font: Font,
  x: number,
  y: number,
  d: number,
  fill: string,
  label: string,
  ink: string,
): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, d / 2, 0, Math.PI * 2);
  ctx.fill();
  if (fill === C.white) {
    ctx.strokeStyle = C.line;
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  ctx.fillStyle = ink;
  ctx.font = font(Math.round(d * 0.42), 700);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x, y + 1);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

/**
 * Draw an exhibit with its top at `top`, showing at most `rows` rows, and
 * return its height. Run on a scratch canvas it measures without drawing.
 */
function drawExhibit(
  ctx: CanvasRenderingContext2D,
  font: Font,
  ex: Exhibit,
  top: number,
  rows: number,
  more: (n: number) => string,
): number {
  const measure = (s: string) => ctx.measureText(s).width;
  const left = MARGIN;
  const right = MARGIN + CONTENT;
  const rule = (y: number) => {
    ctx.fillStyle = C.line;
    ctx.fillRect(left, y, CONTENT, 1);
  };
  const note = (y: number, n: number) => {
    if (n <= 0) return 0;
    ctx.fillStyle = C.muted;
    ctx.font = font(24, 400);
    ctx.fillText(fitText(measure, more(n), CONTENT), left, y + 34);
    return 46;
  };
  switch (ex.kind) {
    case 'balls': {
      const d = 80;
      const gap = 16;
      const all = [
        ...ex.red.map((n) => ({ n, c: C.red })),
        ...ex.blue.map((n) => ({ n, c: C.blue })),
      ];
      all.forEach((b, i) => {
        const blue = i >= ex.red.length ? 12 : 0;
        ball(ctx, font, left + d / 2 + i * (d + gap) + blue, top + d / 2, d, b.c, b.n, C.white);
      });
      return d;
    }
    case 'draws': {
      const d = 68;
      const gap = 14;
      let y = top;
      for (const row of ex.rows.slice(0, Math.max(1, rows))) {
        ctx.fillStyle = C.ink;
        ctx.font = font(26, 700);
        ctx.fillText(row.game, left, y + 26);
        const gameW = measure(row.game);
        ctx.fillStyle = C.muted;
        ctx.font = font(26, 400);
        ctx.fillText(row.date, left + gameW + 16, y + 26);
        const bonus = row.tone === 'red' ? C.red : C.gold;
        [...row.main, row.bonus].forEach((n, i) => {
          const isBonus = i === row.main.length;
          ball(
            ctx,
            font,
            left + d / 2 + i * (d + gap) + (isBonus ? 12 : 0),
            y + 44 + d / 2,
            d,
            isBonus ? bonus : C.white,
            n,
            isBonus && row.tone === 'red' ? C.white : C.ink,
          );
        });
        y += 44 + d + 28;
      }
      return y - 28 - top;
    }
    case 'stats': {
      const col = CONTENT / ex.items.length;
      ex.items.forEach((it, i) => {
        const x = left + i * col;
        ctx.fillStyle = C.muted;
        ctx.font = font(26, 500);
        ctx.fillText(fitText(measure, it.label, col - 20), x, top + 26);
        ctx.fillStyle = C.ink;
        ctx.font = font(50, 800);
        ctx.fillText(fitText(measure, it.value, col - 20), x, top + 88);
        ctx.fillStyle = C.muted;
        ctx.font = font(26, 400);
        ctx.fillText(fitText(measure, it.note, col - 20), x, top + 130);
      });
      return 142;
    }
    case 'scores': {
      const shown = ex.rows.slice(0, Math.max(1, rows));
      ctx.font = font(22, 500);
      const league = Math.min(
        CONTENT * 0.3,
        Math.max(110, ...shown.map((r) => measure(r.league))) + 28,
      );
      const mid = left + league + (CONTENT - league) / 2;
      ctx.font = font(32, 800);
      const scoreW = Math.max(...shown.map((r) => measure(r.score)));
      const gap = scoreW / 2 + 22;
      const side = (CONTENT - league) / 2 - gap;
      let y = top;
      shown.forEach((row, i) => {
        if (i > 0) rule(y);
        ctx.fillStyle = C.muted;
        ctx.font = font(22, 500);
        ctx.fillText(fitText(measure, row.league, league - 16), left, y + 36);
        ctx.fillStyle = C.ink;
        ctx.font = font(30, 500);
        ctx.textAlign = 'right';
        ctx.fillText(fitText(measure, row.home, side), mid - gap, y + 37);
        ctx.textAlign = 'center';
        ctx.font = font(32, 800);
        ctx.fillText(row.score, mid, y + 37);
        ctx.textAlign = 'left';
        ctx.font = font(30, 500);
        ctx.fillText(fitText(measure, row.away, side), mid + gap, y + 37);
        y += 56;
      });
      return y - top + note(y, ex.more + ex.rows.length - shown.length);
    }
    case 'quotes': {
      let y = top;
      ex.rows.slice(0, Math.max(1, rows)).forEach((row, i) => {
        if (i > 0) rule(y);
        ctx.fillStyle = C.ink;
        ctx.font = font(30, 600);
        ctx.fillText(fitText(measure, row.name, CONTENT * 0.5), left, y + 37);
        ctx.font = font(30, 500);
        ctx.textAlign = 'right';
        ctx.fillText(row.close, left + CONTENT * 0.76, y + 37);
        ctx.fillStyle = row.dir === 'up' ? C.up : row.dir === 'down' ? C.down : C.muted;
        ctx.font = font(30, 700);
        ctx.fillText(row.move, right, y + 37);
        ctx.textAlign = 'left';
        y += 54;
      });
      return y - top;
    }
    case 'pairs': {
      let y = top;
      const labelW = Math.round(CONTENT * 0.27);
      ex.items.slice(0, Math.max(1, rows)).forEach((it, i) => {
        if (i > 0) rule(y);
        ctx.fillStyle = C.muted;
        ctx.font = font(24, 600);
        ctx.fillText(fitText(measure, it.label, labelW - 16), left, y + 35);
        ctx.fillStyle = C.ink;
        ctx.font = font(28, 500);
        ctx.fillText(fitText(measure, it.value, CONTENT - labelW), left + labelW, y + 35);
        y += 52;
      });
      return y - top;
    }
    case 'list': {
      ctx.fillStyle = C.ink2;
      ctx.font = font(28, 500);
      // Whole items per line: "华映科技 2 连板" should never break in the middle.
      const lines: string[] = [];
      for (const item of ex.items) {
        const last = lines.at(-1);
        if (last !== undefined && measure(`${last}　${item}`) <= CONTENT) {
          lines[lines.length - 1] = `${last}　${item}`;
        } else {
          lines.push(item);
        }
      }
      const shown = clampLines(measure, lines, Math.max(1, Math.min(rows, 3)), CONTENT);
      shown.forEach((l, i) => {
        ctx.fillText(l, left, top + 30 + i * 44);
      });
      return 30 + (shown.length - 1) * 44 + 10;
    }
  }
}

const exhibitRows = (ex: Exhibit): number => {
  switch (ex.kind) {
    case 'draws':
      return Math.min(ex.rows.length, 2);
    case 'scores':
      return Math.min(ex.rows.length, 5);
    case 'quotes':
      return Math.min(ex.rows.length, 6);
    case 'pairs':
      return Math.min(ex.items.length, 6);
    case 'list':
      return 3;
    default:
      return 1;
  }
};

function sourceText(p: Prophecy, t: CardText): string {
  const parts = p.sources.map((s) => `${s.label}${s.note ? t.sourceNote(s.note) : ''}`);
  return `${t.sourcesLabel}${parts.join(t.sourceJoin)}`;
}

/**
 * The report, top to bottom: masthead, desk and title beside the stamp, the
 * prediction set large, the exhibit, and a footer with sources and address.
 * Every block is placed from measured text, so nothing can overlap.
 */
export function renderShareImage(p: Prophecy, today: string, locale: Locale): HTMLCanvasElement {
  const t = locale.share;
  const en = locale.card.sourcesLabel.startsWith('Data');
  const font: Font = (size, weight = 400) => `${weight} ${size}px ${t.font}`;
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is not available');
  const measure = (s: string) => ctx.measureText(s).width;
  ctx.textBaseline = 'alphabetic';

  ctx.fillStyle = C.paper;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.strokeStyle = C.frame;
  ctx.lineWidth = 2;
  ctx.strokeRect(36, 36, WIDTH - 72, HEIGHT - 72);

  // Masthead: the brand, the kind of document, the premise, a double rule.
  ctx.fillStyle = C.ink;
  ctx.font = font(60, 800);
  ctx.fillText(t.brand, MARGIN, 158);
  const brandW = measure(t.brand);
  ctx.fillStyle = C.accent;
  ctx.font = font(26, 700);
  ctx.textAlign = 'right';
  ctx.fillText(fitText(measure, t.report, CONTENT - brandW - 40), WIDTH - MARGIN, 152);
  ctx.textAlign = 'left';
  ctx.fillStyle = C.muted;
  ctx.font = font(26, 400);
  ctx.fillText(fitText(measure, t.tagline, CONTENT), MARGIN, 204);
  ctx.fillStyle = C.ink;
  ctx.fillRect(MARGIN, 232, CONTENT, 3);
  ctx.fillRect(MARGIN, 240, CONTENT, 1);

  // Desk, title and fulfilment time in a column that stops short of the stamp.
  const stampZone = STAMP_R * 2 + 36;
  const headW = CONTENT - stampZone;
  let y = 304;
  ctx.fillStyle = C.accent;
  ctx.font = font(26, 700);
  ctx.fillText(fitText(measure, en ? p.desk.toUpperCase() : p.desk, headW), MARGIN, y);
  ctx.fillStyle = C.ink;
  ctx.font = font(46, 800);
  const titleLines = clampLines(measure, wrapText(measure, p.title, headW), 2, headW);
  for (const l of titleLines) {
    y += 60;
    ctx.fillText(l, MARGIN, y);
  }
  y += 56;
  ctx.font = font(22, 700);
  const chip = locale.card.whenLabel;
  const chipW = measure(chip) + 24;
  ctx.fillStyle = C.chip;
  ctx.beginPath();
  ctx.roundRect(MARGIN, y - 27, chipW, 36, 8);
  ctx.fill();
  ctx.fillStyle = C.ink2;
  ctx.fillText(chip, MARGIN + 12, y - 2);
  ctx.fillStyle = C.muted;
  ctx.font = font(26, 400);
  ctx.fillText(
    fitText(measure, locale.card.fulfilled(p, today), headW - chipW - 14),
    MARGIN + chipW + 14,
    y,
  );
  const headBottom = y + 14;
  // The stamp sits right of that column, clear of the rules above it.
  const stampY = Math.max(240 + 28 + STAMP_R, (264 + headBottom) / 2);
  drawStamp(ctx, font, WIDTH - MARGIN - STAMP_R, stampY, STAMP_R, p.eventDate, locale.stamp);
  const bodyTop = Math.max(headBottom, stampY + STAMP_R + 12) + 40;

  // Footer, laid out from the bottom up: address, sign-off, sources, disclaimer.
  ctx.font = font(24, 400);
  const sourceLines = clampLines(
    measure,
    wrapText(measure, sourceText(p, locale.card), CONTENT),
    2,
    CONTENT,
  );
  const noteLines = p.disclaimer
    ? clampLines(measure, wrapText(measure, p.disclaimer, CONTENT), 2, CONTENT)
    : [];
  const siteY = HEIGHT - 98;
  const signY = siteY - 42;
  const smallLines = [...sourceLines, ...noteLines];
  const smallTop = signY - 34 - 24 - smallLines.length * 34;
  const footRule = smallTop - 6;
  ctx.fillStyle = C.line;
  ctx.fillRect(MARGIN, footRule, CONTENT, 1);
  ctx.fillStyle = C.muted;
  smallLines.forEach((l, i) => {
    ctx.fillText(l, MARGIN, smallTop + 34 + i * 34);
  });
  ctx.fillStyle = C.ink2;
  ctx.font = font(26, 400);
  ctx.fillText(fitText(measure, t.signoff, CONTENT), MARGIN, signY);
  ctx.fillStyle = C.ink;
  ctx.font = font(30, 700);
  ctx.fillText(fitText(measure, t.site, CONTENT), MARGIN, siteY);

  // The prediction, as large as the space allows, then the exhibit.
  const area = footRule - 44 - bodyTop;
  const scratch = document.createElement('canvas').getContext('2d');
  const exHeight = (rows: number) => {
    if (!p.exhibit || !scratch) return 0;
    scratch.canvas.width = WIDTH;
    scratch.canvas.height = HEIGHT;
    return drawExhibit(scratch, font, p.exhibit, 0, rows, locale.card.moreRows) + 48;
  };
  const lead = en ? 1.42 : 1.56;
  const layout = (size: number) => {
    ctx.font = font(size, 400);
    const body = wrapText(measure, p.body, CONTENT);
    ctx.font = font(size, 700);
    const closing = wrapText(measure, p.closing, CONTENT);
    const lh = Math.round(size * lead);
    return { size, lh, body, closing, height: (body.length + closing.length) * lh + lh * 0.45 };
  };
  // Largest type first; then fewer exhibit rows; then smaller type; clipping only as a last resort.
  const full = p.exhibit ? exhibitRows(p.exhibit) : 0;
  const tries = [
    { rows: full, min: 34 },
    { rows: Math.min(full, 3), min: 34 },
    { rows: Math.min(full, 2), min: 30 },
    { rows: Math.min(full, 1), min: 28 },
  ];
  let rows = full;
  let fit = layout(56);
  let room = area;
  search: for (const attempt of tries) {
    rows = attempt.rows;
    room = area - exHeight(rows);
    for (let size = 56; size >= attempt.min; size -= 2) {
      fit = layout(size);
      if (fit.height <= room) break search;
    }
  }
  if (fit.height > room) {
    const keep = Math.max(1, Math.floor((room - fit.lh * 0.45) / fit.lh) - fit.closing.length);
    ctx.font = font(fit.size, 400);
    fit.body = clampLines(measure, fit.body, keep, CONTENT);
  }
  y = bodyTop + Math.round(fit.size * 0.95);
  ctx.fillStyle = C.ink;
  ctx.font = font(fit.size, 400);
  for (const l of fit.body) {
    ctx.fillText(l, MARGIN, y);
    y += fit.lh;
  }
  y += Math.round(fit.lh * 0.45);
  ctx.font = font(fit.size, 700);
  for (const l of fit.closing) {
    ctx.fillText(l, MARGIN, y);
    y += fit.lh;
  }
  if (p.exhibit) {
    const exTop = y - fit.lh + Math.round(fit.size * 0.45) + 40;
    ctx.fillStyle = C.line;
    ctx.fillRect(MARGIN, exTop - 8, CONTENT, 1);
    drawExhibit(ctx, font, p.exhibit, exTop + 8, rows, locale.card.moreRows);
  }

  return canvas;
}

let dialog: HTMLDialogElement | null = null;

function ensureDialog(): HTMLDialogElement {
  if (dialog) return dialog;
  const d = h('dialog', { class: 'share-dialog', 'aria-labelledby': 'share-title' });
  d.addEventListener('click', (e) => {
    if (e.target === d) d.close();
  });
  document.body.append(d);
  dialog = d;
  return d;
}

export function openShare(p: Prophecy, today: string, locale: Locale): void {
  const t = locale.share;
  const d = ensureDialog();
  let url: string;
  try {
    url = renderShareImage(p, today, locale).toDataURL('image/png');
  } catch {
    d.replaceChildren(
      h('h2', { id: 'share-title', class: 'share-title' }, t.failTitle),
      h('p', { class: 'share-hint' }, t.failHint),
      closeButton(d, t.close),
    );
    show(d);
    return;
  }
  const touch = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const image = h('img', {
    class: 'share-img',
    src: url,
    alt: `${p.body} ${p.closing}`,
    width: WIDTH,
    height: HEIGHT,
  });
  // On a phone the image is the only way to save it, so say how. A desktop has the button.
  const hint = touch ? [h('p', { class: 'share-hint' }, t.touchHint)] : [];
  d.replaceChildren(
    h('h2', { id: 'share-title', class: 'share-title' }, t.title),
    image,
    ...hint,
    h(
      'div',
      { class: 'share-actions' },
      touch
        ? null
        : h(
            'a',
            { class: 'btn-primary', href: url, download: t.fileName(p.eventDate) },
            t.download,
          ),
      closeButton(d, t.close),
    ),
  );
  show(d);
}

function closeButton(d: HTMLDialogElement, label: string): HTMLButtonElement {
  const btn = h('button', { type: 'button', class: 'btn-ghost' }, label);
  btn.addEventListener('click', () => d.close());
  return btn;
}

function show(d: HTMLDialogElement): void {
  if (typeof d.showModal === 'function') {
    if (!d.open) d.showModal();
  } else {
    d.setAttribute('open', '');
  }
}
