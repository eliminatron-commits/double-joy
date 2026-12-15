// Navigation als Zustand: ein Tab und je Tab ein Stapel von Seiten. Keine URL-Änderungen.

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

export function push(name: string, params?: Record<string, string>): void {
  nav.stacks[nav.tab].push({ name, params });
}

export function pop(): void {
  nav.stacks[nav.tab].pop();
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
