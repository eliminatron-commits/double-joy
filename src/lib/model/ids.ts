// Kennungen. Zufällige Kennungen für frei angelegte Datensätze; abgeleitete Kennungen überall dort,
// wo es einen Datensatz höchstens einmal geben darf – auch wenn beide Geräte gleichzeitig tippen.

import type { ProfileKey } from './types';

export function newId(): string {
  return crypto.randomUUID();
}

/** Einzelstücke der Einstellungen, die abgeglichen werden. */
export const WEDDING_ID = 'setting:wedding';
export const RATE_ID = 'setting:rate';

export function profileId(key: ProfileKey): string {
  return `profile:${key}`;
}

/** Höchstens ein Sitzplatz je Gast. */
export function seatId(guestId: string): string {
  return `seat:${guestId}`;
}

/** Höchstens ein verknüpfter Budgetposten je Dienstleister. */
export function budgetIdForVendor(vendorId: string): string {
  return `budget:${vendorId}`;
}

/** Jeder Vorlagen-Eintrag genau einmal, auch nach wiederholtem Anwenden oder nach dem Koppeln. */
export function templateTaskId(key: string): string {
  return `tpl:task:${key}`;
}

export function templateCategoryId(key: string): string {
  return `tpl:cat:${key}`;
}
