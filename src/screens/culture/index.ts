import type { ScreenModule } from '../registry';
import CulturePage from './CulturePage.svelte';

/** `params.view` ist `customs` oder `phrases`; `params.custom` klappt einen Brauch auf. */
export const cultureModule: ScreenModule = {
  pages: {
    culture: CulturePage,
  },
};
