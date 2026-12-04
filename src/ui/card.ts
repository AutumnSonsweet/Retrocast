import type { DomainMeta } from '../data/cards.ts';
import type { Exhibit, Prophecy, SourceLink } from '../domains/types.ts';
import { h } from './dom.ts';
import type { CardText, Locale } from './locale.ts';
import { stamp } from './stamp.ts';

function sourceLine(sources: readonly SourceLink[], t: CardText): HTMLElement {
  const line = h('p', { class: 'card-source' }, t.sourcesLabel);
  sources.forEach((s, i) => {
    if (i > 0) line.append(t.sourceJoin);
    line.append(h('a', { href: s.href, target: '_blank', rel: 'noopener' }, s.label));
    if (s.note) line.append(t.sourceNote(s.note));
  });
  return line;
}

export function exhibitView(ex: Exhibit, t: CardText): HTMLElement {
  switch (ex.kind) {
    case 'stats':
      return h(
        'dl',
        { class: 'ex-stats' },
        ...ex.items.map((it) =>
          h(
            'div',
            { class: 'ex-stat' },
            h('dt', null, it.label),
            h(
              'dd',
              null,
              h('span', { class: 'ex-value' }, it.value),
              h('span', { class: 'ex-note' }, it.note),
            ),
          ),
        ),
      );
    case 'balls':
      return h(
        'p',
        { class: 'ex-balls', role: 'img', 'aria-label': t.ballsLabel(ex.red, ex.blue) },
        ...ex.red.map((n) => h('span', { class: 'ball red', 'aria-hidden': 'true' }, n)),
        ...ex.blue.map((n) => h('span', { class: 'ball blue', 'aria-hidden': 'true' }, n)),
      );
    case 'draws':
      return h(
        'div',
        { class: 'ex-draws' },
        ...ex.rows.map((r) =>
          h(
            'div',
            { class: 'ex-draw' },
            h(
              'p',
              { class: 'draw-head' },
              h('span', { class: 'draw-game' }, r.game),
              h('span', { class: 'draw-date' }, r.date),
            ),
            h(
              'p',
              {
                class: 'ex-balls',
                role: 'img',
                'aria-label': `${r.main.join(' ')}, ${r.bonusName} ${r.bonus}`,
              },
              ...r.main.map((n) => h('span', { class: 'ball white', 'aria-hidden': 'true' }, n)),
              h('span', { class: `ball ${r.tone}`, 'aria-hidden': 'true' }, r.bonus),
            ),
          ),
        ),
      );
    case 'scores': {
      const heads = ex.heads ?? t.scoreHeads;
      return h(
        'div',
        { class: 'ex-scores' },
        h(
          'table',
          null,
          h('thead', { class: 'sr-only' }, h('tr', null, ...heads.map((x) => h('th', null, x)))),
          h(
            'tbody',
            null,
            ...ex.rows.map((r) =>
              h(
                'tr',
                null,
                h('td', { class: 'sc-league' }, r.league),
                h('td', { class: 'sc-home' }, r.home),
                h('td', { class: 'sc-score' }, r.score),
                h('td', { class: 'sc-away' }, r.away),
              ),
            ),
          ),
        ),
        ex.more > 0 ? h('p', { class: 'ex-more' }, t.moreRows(ex.more)) : null,
      );
    }
    case 'quotes':
      return h(
        'table',
        { class: 'ex-quotes' },
        h(
          'thead',
          null,
          h(
            'tr',
            null,
            h('th', { scope: 'col' }, (ex.heads ?? t.quoteHeads)[0]),
            h('th', { scope: 'col', class: 'num' }, (ex.heads ?? t.quoteHeads)[1]),
            h('th', { scope: 'col', class: 'num' }, (ex.heads ?? t.quoteHeads)[2]),
          ),
        ),
        h(
          'tbody',
          null,
          ...ex.rows.map((r) =>
            h(
              'tr',
              null,
              h(
                'th',
                { scope: 'row' },
                r.name,
                r.note ? h('span', { class: 'q-note' }, r.note) : null,
              ),
              h('td', { class: 'num' }, r.close),
              h('td', { class: `num q-${r.dir}` }, r.move),
            ),
          ),
        ),
      );
    case 'pairs':
      return h(
        'dl',
        { class: 'ex-pairs' },
        ...ex.items.map((it) =>
          h('div', { class: 'ex-pair' }, h('dt', null, it.label), h('dd', null, it.value)),
        ),
      );
    case 'list':
      return h('ul', { class: 'ex-list' }, ...ex.items.map((it) => h('li', null, it)));
  }
}

export interface CardOptions {
  today: string;
  locale: Locale;
  onShare?: (p: Prophecy) => void;
  /** Animate the stamp landing (city results). */
  animate?: boolean;
  extraClass?: string;
}

export function prophecyCard(p: Prophecy, opts: CardOptions): HTMLElement {
  const t = opts.locale.card;
  const titleId = `t-${p.key}-${Math.random().toString(36).slice(2, 8)}`;
  const shareButton = opts.onShare
    ? h('button', { type: 'button', class: 'btn-ghost share-btn' }, t.share)
    : null;
  if (shareButton && opts.onShare) {
    const onShare = opts.onShare;
    shareButton.addEventListener('click', () => onShare(p));
  }
  return h(
    'article',
    {
      class: `card card-${p.key}${opts.animate ? ' is-landing' : ''}${opts.extraClass ? ` ${opts.extraClass}` : ''}`,
      'aria-labelledby': titleId,
    },
    h(
      'header',
      { class: 'card-head' },
      h('p', { class: 'card-desk' }, p.desk),
      h('h3', { class: 'card-title', id: titleId }, p.title),
      h(
        'p',
        { class: 'card-when' },
        h('span', { class: 'when-label' }, t.whenLabel),
        ' ',
        t.fulfilled(p, opts.today),
      ),
    ),
    stamp(p.eventDate, opts.locale.stamp),
    h('p', { class: 'card-body' }, p.body),
    h('p', { class: 'card-closing' }, p.closing, h('span', { class: 'sr-only' }, t.srFulfilled)),
    p.exhibit ? exhibitView(p.exhibit, t) : null,
    h(
      'footer',
      { class: 'card-foot' },
      h(
        'div',
        { class: 'card-meta' },
        sourceLine(p.sources, t),
        p.disclaimer ? h('p', { class: 'card-disclaimer' }, p.disclaimer) : null,
      ),
      shareButton,
    ),
  );
}

export function restingCard(
  meta: DomainMeta,
  lastSeen: string | null,
  key: string,
  locale: Locale,
): HTMLElement {
  const titleId = `t-rest-${key}`;
  return h(
    'article',
    { class: `card card-resting card-${key}`, 'aria-labelledby': titleId },
    h(
      'header',
      { class: 'card-head' },
      h('p', { class: 'card-desk' }, meta.desk),
      h('h3', { class: 'card-title', id: titleId }, meta.title),
    ),
    h('p', { class: 'card-body' }, locale.card.resting),
    h('p', { class: 'card-rest-note' }, locale.card.restingNote(lastSeen)),
  );
}
