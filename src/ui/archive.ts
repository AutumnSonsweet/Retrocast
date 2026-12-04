import type { Prophecy } from '../domains/types.ts';
import { addDays, isIsoDate } from '../lib/date.ts';
import { h } from './dom.ts';
import type { Locale } from './locale.ts';

/** `#2026-12-03` → the day an issue was about, the id of its entry in the archive. */
export function dayFromHash(hash: string): string | null {
  const day = /^#(\d{4}-\d{2}-\d{2})$/.exec(hash)?.[1];
  return day !== undefined && isIsoDate(day) ? day : null;
}

/** The page's own address, pointing at one day. */
export function linkToDay(href: string, about: string): string {
  const url = new URL(href);
  url.hash = about;
  return url.toString();
}

/** A past issue, ready to print: its date and what it got right. */
export interface PastIssue {
  date: string;
  prophecies: Prophecy[];
}

function pastDay(issue: PastIssue, today: string, locale: Locale): HTMLElement | null {
  const { prophecies } = issue;
  if (prophecies.length === 0) return null;
  // Every issue is about the day before it was published.
  const about = addDays(issue.date, -1);
  return h(
    'details',
    { class: 'past', id: about },
    h(
      'summary',
      null,
      h('span', { class: 'past-date' }, locale.archive.day(about)),
      h('span', { class: 'past-count' }, locale.archive.count(prophecies.length)),
    ),
    h(
      'div',
      { class: 'past-body' },
      ...prophecies.map((p) =>
        h(
          'section',
          { class: 'past-item' },
          h(
            'p',
            { class: 'past-head' },
            h(
              'span',
              { class: 'past-what' },
              h('span', { class: 'past-desk' }, p.desk),
              h('span', { class: 'past-title' }, p.title),
            ),
            h('span', { class: 'past-when' }, locale.card.fulfilled(p, today)),
          ),
          h('p', { class: 'past-text' }, p.body, ' ', h('strong', null, p.closing)),
        ),
      ),
      h(
        'p',
        { class: 'past-foot' },
        h(
          'button',
          { type: 'button', class: 'btn-ghost past-link', 'data-day': about },
          locale.archive.copyLink,
        ),
        h('span', { class: 'past-status', role: 'status' }),
      ),
    ),
  );
}

export const ARCHIVE_SHOWN = 30;

export function renderArchive(
  root: HTMLElement,
  issues: readonly PastIssue[],
  latestDate: string | null,
  today: string,
  locale: Locale,
): void {
  const items = issues
    .filter((d) => d.date !== latestDate)
    .slice(0, ARCHIVE_SHOWN)
    .map((d) => pastDay(d, today, locale))
    .filter((el): el is HTMLElement => el !== null);
  if (items.length === 0) {
    root.replaceChildren(h('p', { class: 'muted' }, locale.archive.empty));
    return;
  }
  root.replaceChildren(...items);
}

export interface ArchiveDeps {
  latestDate: string | null;
  today: string;
  locale: Locale;
  load: () => Promise<PastIssue[]>;
}

const STATUS_MS = 4_000;

async function copyLink(button: HTMLButtonElement, locale: Locale): Promise<void> {
  const day = button.dataset.day;
  if (!day) return;
  let copied = false;
  try {
    await navigator.clipboard.writeText(linkToDay(location.href, day));
    copied = true;
  } catch {
    // No clipboard here (an insecure page, a refused permission): the address bar will do.
    history.replaceState(history.state, '', `#${day}`);
  }
  const status = button.parentElement?.querySelector<HTMLElement>('.past-status');
  if (!status) return;
  status.textContent = copied ? locale.archive.copied : locale.archive.copyFailed;
  window.clearTimeout(Number(status.dataset.timer));
  status.dataset.timer = String(
    window.setTimeout(() => {
      status.textContent = '';
    }, STATUS_MS),
  );
}

/**
 * Open the issue about `day` and bring it into view. Today's issue is the
 * cards above; a day the archive does not hold gets a line saying why.
 */
export function revealDay(root: HTMLElement, day: string, deps: ArchiveDeps): void {
  root.querySelector('.archive-note')?.remove();
  const entry = document.getElementById(day);
  if (entry instanceof HTMLDetailsElement && root.contains(entry)) {
    entry.open = true;
    entry.scrollIntoView({ block: 'start' });
    return;
  }
  if (deps.latestDate !== null && day === addDays(deps.latestDate, -1)) {
    document.getElementById('today')?.scrollIntoView({ block: 'start' });
    return;
  }
  const text = day >= deps.today ? deps.locale.archive.future : deps.locale.archive.missing(day);
  root.prepend(h('p', { class: 'archive-note', role: 'status' }, text));
  (root.parentElement ?? root).scrollIntoView({ block: 'start' });
}

/**
 * Load the archive once it is about to scroll into view, or at once when the
 * address names a day. Each past issue can copy a link to itself.
 */
export function mountArchive(root: HTMLElement, deps: ArchiveDeps): void {
  let started = false;
  let ready = false;
  const start = () => {
    if (started) return;
    started = true;
    deps
      .load()
      .then((issues) => {
        renderArchive(root, issues, deps.latestDate, deps.today, deps.locale);
        ready = true;
        const day = dayFromHash(location.hash);
        if (day) revealDay(root, day, deps);
      })
      .catch(() => {
        root.replaceChildren(h('p', { class: 'muted' }, deps.locale.archive.failed));
      });
  };
  root.addEventListener('click', (e) => {
    const button = e.target instanceof Element ? e.target.closest('.past-link') : null;
    if (button instanceof HTMLButtonElement) void copyLink(button, deps.locale);
  });
  window.addEventListener('hashchange', () => {
    const day = dayFromHash(location.hash);
    if (!day) return;
    if (ready) revealDay(root, day, deps);
    else start();
  });
  if (dayFromHash(location.hash)) {
    start();
    return;
  }
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          start();
        }
      },
      { rootMargin: '600px 0px' },
    );
    io.observe(root);
  } else {
    start();
  }
}
