import type { ScreenModule } from '../registry';
import CategoriesPage from './CategoriesPage.svelte';
import SettingsScreen from './SettingsScreen.svelte';

export const settingsModule: ScreenModule = {
  pages: {
    settings: SettingsScreen,
    categories: CategoriesPage,
  },
};
