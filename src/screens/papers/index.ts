import type { ScreenModule } from '../registry';
import PapersPage from './PapersPage.svelte';

/** `papers` öffnet mit `params.paper` gleich diese Unterlage. */
export const papersModule: ScreenModule = {
  pages: { papers: PapersPage },
};
