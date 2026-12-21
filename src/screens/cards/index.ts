import type { ScreenModule } from '../registry';
import CardsPage from './CardsPage.svelte';

/** `params.guest` wählt den Gast vor, an den die Einladung geht. */
export const cardsModule: ScreenModule = {
  pages: {
    cards: CardsPage,
  },
};
