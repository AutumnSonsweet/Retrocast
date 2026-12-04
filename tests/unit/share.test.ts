import { describe, expect, it } from 'vitest';
import { tokenize, wrapText } from '../../src/ui/share.ts';

// Monospace stand-in: every code point is one unit wide.
const measure = (s: string) => [...s].length;

describe('share image text wrapping', () => {
  it('keeps numbers together', () => {
    expect(tokenize('收于3664.02点')).toEqual(['收', '于', '3664.02', '点']);
    expect(tokenize('−4.1℃')).toEqual(['−4.1℃']);
    expect(tokenize('11 月 16 日')).toEqual(['11 月', ' ', '16 日']);
  });
  it('wraps Chinese anywhere but never starts a line with closing punctuation', () => {
    const lines = wrapText(measure, '一二三四，五六七八。', 4);
    expect(lines).toEqual(['一二三', '四，五六', '七八。']);
    for (const l of lines) expect(l).not.toMatch(/^[，。、；：！？）”]/u);
  });
  it('never ends a line on an opening quote or bracket', () => {
    const lines = wrapText(measure, '一二三“四五六”七', 4);
    expect(lines.every((l) => !/[“（]$/u.test(l))).toBe(true);
    expect(lines.every((l) => !/^[”）]/u.test(l))).toBe(true);
  });
  it('leaves no lone character on the last line', () => {
    expect(wrapText(measure, '一二三四五六七八九开。', 9)).toEqual(['一二三四五六七八', '九开。']);
  });
  it('lets a mark hang when there is nothing to carry', () => {
    expect(wrapText(measure, '一。', 1)).toEqual(['一。']);
  });
  it('wraps English between words', () => {
    const lines = wrapText(measure, 'The desk called it, again.', 10);
    expect(lines).toEqual(['The desk', 'called it,', 'again.']);
  });
  it('does not split a number across lines', () => {
    const lines = wrapText(measure, '上证指数收于 3664.02 点', 9);
    expect(lines.some((l) => l.includes('3664.02'))).toBe(true);
  });
  it('drops leading spaces on new lines and handles empty text', () => {
    expect(wrapText(measure, 'ab cd', 2)).toEqual(['ab', 'cd']);
    expect(wrapText(measure, '', 10)).toEqual([]);
  });
});
