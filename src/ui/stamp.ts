import { svg } from './dom.ts';
import type { StampText } from './locale.ts';

/** `2026-12-03` → `2026.12.03` */
export function stampDate(iso: string): string {
  return iso.replaceAll('-', '.');
}

/**
 * The red seal ("已应验" / "VERIFIED"). Shapes only; the ink texture comes from
 * the shared `#rc-ink` filter in the page, and the ring text follows `#rc-arc`.
 */
export function stamp(date: string, text: StampText, className = 'stamp'): SVGElement {
  return svg(
    'svg',
    {
      class: className,
      viewBox: '0 0 120 120',
      'aria-hidden': 'true',
      focusable: 'false',
    },
    svg(
      'g',
      { filter: 'url(#rc-ink)' },
      svg('circle', {
        cx: 60,
        cy: 60,
        r: 55.5,
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': 4,
      }),
      svg('circle', {
        cx: 60,
        cy: 60,
        r: 49,
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': 1.1,
      }),
      svg(
        'text',
        { class: 'stamp-ring', fill: 'currentColor' },
        svg(
          'textPath',
          {
            href: '#rc-arc',
            startOffset: '50%',
            'text-anchor': 'middle',
            textLength: text.ringLength,
            lengthAdjust: text.ringLength ? 'spacingAndGlyphs' : undefined,
          },
          text.ring,
        ),
      ),
      svg(
        'text',
        { class: 'stamp-date', fill: 'currentColor' },
        svg(
          'textPath',
          { href: '#rc-arc-low', startOffset: '50%', 'text-anchor': 'middle' },
          stampDate(date),
        ),
      ),
      svg('path', {
        d: 'M31 45.5h58M31 76.5h58',
        stroke: 'currentColor',
        'stroke-width': 1.1,
      }),
      svg('circle', { cx: 16.5, cy: 63, r: 1.7, fill: 'currentColor' }),
      svg('circle', { cx: 103.5, cy: 63, r: 1.7, fill: 'currentColor' }),
      svg(
        'text',
        {
          class: 'stamp-main',
          x: 60,
          y: 60 + text.mainSize * 0.4,
          'text-anchor': 'middle',
          fill: 'currentColor',
          'font-size': text.mainSize,
          textLength: text.mainLength,
          lengthAdjust: text.mainLength ? 'spacingAndGlyphs' : undefined,
        },
        text.main,
      ),
    ),
  );
}
