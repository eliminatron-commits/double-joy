import type { ScreenModule } from '../registry';
import ListsPage from './ListsPage.svelte';
import ListPage from './ListPage.svelte';

/** `list` braucht `params.id`. */
export const listsModule: ScreenModule = {
  pages: {
    lists: ListsPage,
    list: ListPage,
  },
};
