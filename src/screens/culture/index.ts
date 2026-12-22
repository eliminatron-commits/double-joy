import type { ScreenModule } from '../registry';
import CulturePage from './CulturePage.svelte';

/** `params.view` ist `customs` oder `phrases`; `params.custom` klappt einen Brauch auf, `params.phrase` zeigt einen Satz groß. */
export const cultureModule: ScreenModule = {
  pages: {
    culture: CulturePage,
  },
};
