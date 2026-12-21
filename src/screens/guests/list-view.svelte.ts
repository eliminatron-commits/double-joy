// Filter und Gruppierung der Gästeliste. Sie liegen außerhalb des Bildschirms, damit sie nach dem
// Rückweg vom Tischplan oder den Geschenken noch gelten.

import { NO_GUEST_FILTER, type GuestFilter } from '../../lib/model/selectors';
import type { Grouping } from './guest-logic';

export const listView = $state({
  filter: { ...NO_GUEST_FILTER } as GuestFilter,
  /** Offen, solange niemand gewählt hat: Dann entscheidet, ob Haushalte gepflegt sind. */
  grouping: undefined as Grouping | undefined,
});
