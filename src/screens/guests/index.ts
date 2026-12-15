import type { ScreenModule } from '../registry';
import GuestsScreen from './GuestsScreen.svelte';

export const guestsModule: ScreenModule = {
  root: GuestsScreen,
  pages: {},
};
