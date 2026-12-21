import type { ScreenModule } from '../registry';
import ProgramPage from './ProgramPage.svelte';

export const programModule: ScreenModule = {
  pages: {
    program: ProgramPage,
  },
};
