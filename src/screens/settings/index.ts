import type { ScreenModule } from '../registry';
import SettingsScreen from './SettingsScreen.svelte';

export const settingsModule: ScreenModule = {
  pages: {
    settings: SettingsScreen,
  },
};
