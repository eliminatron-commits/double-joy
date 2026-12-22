// Navigation als Zustand: ein Tab und je Tab ein Stapel von Seiten. Keine URL-Änderungen.

import { flushSync } from 'svelte';

export type TabId = 'overview' | 'tasks' | 'budget' | 'vendors' | 'guests';
export const TABS: readonly TabId[] = ['overview', 'tasks', 'budget', 'vendors', 'guests'];

export interface Page {
  /** Name aus der Seiten-Registratur. */
  name: string;
  params?: Record<string, string>;
}

function emptyStacks(): Record<TabId, Page[]> {
  return { overview: [], tasks: [], budget: [], vendors: [], guests: [] };
}

export const nav = $state({
  tab: 'overview' as TabId,
  stacks: emptyStacks(),
});

/** Die oberste Seite des aktiven Tabs oder undefined für die Startseite des Tabs. */
export function currentPage(): Page | undefined {
  return nav.stacks[nav.tab].at(-1);
}

// Wo eine verlassene Seite stand: Zurück und Tab-Wechsel führen an dieselbe Stelle, nicht an den Anfang.
const pageOffsets = new WeakMap<Page, number>();
const rootOffsets = new Map<TabId, number>();

/** Der Scrollbereich der gezeigten Seite; auch Formulare tragen `data-scroll`. */
function scroller(): HTMLElement | undefined {
  return [...document.querySelectorAll<HTMLElement>('.screen > [data-scroll]')].at(-1);
}

function remember(): void {
  const top = scroller()?.scrollTop ?? 0;
  const page = currentPage();
  if (page) pageOffsets.set(page, top);
  else rootOffsets.set(nav.tab, top);
}

/** Nach dem Einbau der Seite; eine neue beginnt oben. */
function restore(): void {
  const page = currentPage();
  const top = page ? pageOffsets.get(page) : rootOffsets.get(nav.tab);
  const element = scroller();
  if (top && element) element.scrollTop = top;
}

/** Wechselt die Seite sofort und stellt sie dorthin, wo sie zuletzt stand. */
function change(apply: () => void): void {
  remember();
  flushSync(apply);
  restore();
}

/**
 * Führt den Seitenwechsel als Übergang aus (Bewegung in app.css). Ohne View Transitions – ältere
 * iOS-Stände, Tests mit jsdom – und bei reduzierter Bewegung wechselt die Seite sofort.
 */
function move(kind: 'push' | 'pop', apply: () => void): void {
  if (typeof document.startViewTransition !== 'function' || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    change(apply);
    return;
  }
  const root = document.documentElement;
  // Nur die alte Seite wird zur Ebene, und die Bewegung beider beginnt im selben Bild.
  root.dataset.leaving = '';
  const transition = document.startViewTransition(() => {
    delete root.dataset.leaving;
    change(apply);
  });
  transition.ready.then(
    () => (root.dataset.nav = kind),
    // Übersprungen, z. B. durch einen schnellen zweiten Wechsel: Die Seite steht dann ohne Bewegung da.
    () => undefined,
  );
  void transition.finished.finally(() => delete root.dataset.nav);
}

export function push(name: string, params?: Record<string, string>): void {
  const tab = nav.tab;
  move('push', () => nav.stacks[tab].push({ name, params }));
}

export function pop(): void {
  const tab = nav.tab;
  move('pop', () => nav.stacks[tab].pop());
}

/** Öffnet eine Unterseite in ihrem Tab, z. B. einen Treffer der Suche. */
export function open(tab: TabId, name: string, params?: Record<string, string>): void {
  move('push', () => {
    nav.tab = tab;
    nav.stacks[tab] = [{ name, params }];
  });
}

/** Wechselt den Tab; ein Tipp auf den aktiven Tab führt an den Anfang seiner Startseite. */
export function selectTab(tab: TabId): void {
  if (nav.tab !== tab) {
    change(() => (nav.tab = tab));
    return;
  }
  if (nav.stacks[tab].length === 0) scroller()?.scrollTo?.({ top: 0 });
  rootOffsets.delete(tab);
  nav.stacks[tab] = [];
}

/** Öffnet die Startseite eines Tabs, auch wenn dort noch eine Unterseite offen ist. */
export function openTab(tab: TabId): void {
  change(() => {
    nav.tab = tab;
    nav.stacks[tab] = [];
  });
}

export function resetNav(): void {
  nav.tab = 'overview';
  nav.stacks = emptyStacks();
  rootOffsets.clear();
}
