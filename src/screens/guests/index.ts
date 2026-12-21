import type { ScreenModule } from '../registry';
import GiftsPage from './GiftsPage.svelte';
import GuestsScreen from './GuestsScreen.svelte';
import SeatingPage from './seating/SeatingPage.svelte';
import TravelPage from './TravelPage.svelte';

export const guestsModule: ScreenModule = {
  root: GuestsScreen,
  pages: {
    seating: SeatingPage,
    gifts: GiftsPage,
    travel: TravelPage,
  },
};
