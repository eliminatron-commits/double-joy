// Seiten-Registratur: Jedes Modul bringt seine Startseite und seine Unterseiten mit.

import type { Component } from 'svelte';
import type { TabId } from '../lib/ui/nav.svelte';
import { budgetModule } from './budget';
import { calendarModule } from './calendar';
import { cardsModule } from './cards';
import { cultureModule } from './culture';
import { guestsModule } from './guests';
import { listsModule } from './lists';
import { overviewModule } from './overview';
import { papersModule } from './papers';
import { programModule } from './program';
import { searchModule } from './search';
import { settingsModule } from './settings';
import { tasksModule } from './tasks';
import { vendorsModule } from './vendors';

/**
 * Eine Unterseite erhält die Parameter, mit denen sie geöffnet wurde (`params`); Seiten ohne
 * Parameter deklarieren keine Props.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type PageComponent = Component<any>;

export interface ScreenModule {
  /** Startseite eines Tabs (nur bei Tab-Modulen). */
  root?: Component;
  /** Unterseiten nach Namen; Namen sind app-weit eindeutig. */
  pages: Record<string, PageComponent>;
}

const tabModules: Record<TabId, ScreenModule> = {
  overview: overviewModule,
  tasks: tasksModule,
  budget: budgetModule,
  vendors: vendorsModule,
  guests: guestsModule,
};

export function rootOf(tab: TabId): Component {
  return tabModules[tab].root!;
}

const pages: Record<string, PageComponent> = Object.assign(
  {},
  ...Object.values(tabModules).map((module) => module.pages),
  ...[settingsModule, programModule, calendarModule, listsModule, papersModule, cultureModule, cardsModule, searchModule].map(
    (module) => module.pages,
  ),
);

export function pageNamed(name: string): PageComponent | undefined {
  return pages[name];
}
