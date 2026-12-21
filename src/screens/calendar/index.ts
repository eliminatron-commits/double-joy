import type { ScreenModule } from '../registry';
import CalendarPage from './CalendarPage.svelte';

/** `params.day` wählt beim Öffnen einen Tag vor. */
export const calendarModule: ScreenModule = {
  pages: {
    calendar: CalendarPage,
  },
};
