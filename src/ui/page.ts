/** Pieces of the page both editions put together the same way. */
import { type CardModel, drawCards } from '../data/cards.ts';
import type { Prophecy } from '../domains/types.ts';
import { prophecyCard, restingCard } from './card.ts';
import { byId, type Child } from './dom.ts';
import type { Locale } from './locale.ts';

export function setChildren(id: string, children: readonly Child[]): void {
  const el = byId(id);
  if (!el) return;
  el.replaceChildren();
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    el.append(typeof c === 'number' ? String(c) : c);
  }
}

/**
 * Draw today's cards, then any extra cards an edition adds after them. A card
 * that fails to draw rests its desk instead of taking the others with it.
 */
export function renderCards(
  root: HTMLElement,
  models: readonly CardModel[],
  extra: readonly HTMLElement[],
  opts: { today: string; locale: Locale; onShare: (p: Prophecy) => void },
): void {
  const nodes = drawCards(
    models,
    (m) =>
      m.kind === 'prophecy'
        ? prophecyCard(m.prophecy, opts)
        : restingCard(m.meta, m.lastSeen, m.key, opts.locale),
    (m) => restingCard(m.meta, null, m.key, opts.locale),
  );
  root.replaceChildren(...nodes, ...extra);
}
