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

/**
 * Führt den Seitenwechsel als Übergang aus (Bewegung in app.css). Ohne View Transitions – ältere
 * iOS-Stände, Tests mit jsdom – und bei reduzierter Bewegung wechselt die Seite sofort.
 */
function move(kind: 'push' | 'pop', change: () => void): void {
  if (typeof document.startViewTransition !== 'function' || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    change();
    return;
  }
  const root = document.documentElement;
  // Nur die alte Seite wird zur Ebene, und die Bewegung beider beginnt im selben Bild.
  root.dataset.leaving = '';
  const transition = document.startViewTransition(() => {
    delete root.dataset.leaving;
    flushSync(change);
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

/** Wechselt den Tab; ein Tipp auf den aktiven Tab führt zu dessen Startseite zurück. */
export function selectTab(tab: TabId): void {
  if (nav.tab === tab) nav.stacks[tab] = [];
  else nav.tab = tab;
}

export function resetNav(): void {
  nav.tab = 'overview';
  nav.stacks = emptyStacks();
}
