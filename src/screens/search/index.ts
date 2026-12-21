import type { ScreenModule } from '../registry';
import SearchPage from './SearchPage.svelte';

export const searchModule: ScreenModule = {
  pages: {
    search: SearchPage,
  },
};
