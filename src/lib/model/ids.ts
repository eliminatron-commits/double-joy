// Kennungen. Zufällige Kennungen für frei angelegte Datensätze; abgeleitete Kennungen überall dort,
// wo es einen Datensatz höchstens einmal geben darf – auch wenn beide Geräte gleichzeitig tippen.

export function newId(): string {
  return crypto.randomUUID();
}

/** Einzelstücke der Einstellungen, die abgeglichen werden. */
export const WEDDING_ID = 'setting:wedding';
export const RATE_ID = 'setting:rate';

/** Höchstens ein Sitzplatz je Gast. */
export function seatId(guestId: string): string {
  return `seat:${guestId}`;
}

/** Höchstens ein verknüpfter Budgetposten je Dienstleister. */
export function budgetIdForVendor(vendorId: string): string {
  return `budget:${vendorId}`;
}

/** Höchstens ein Posten je Kategorie aus dem Budget-Start: Übernehmen beide Geräte einen Plan, steht er nicht doppelt da. */
export function budgetIdForStart(categoryId: string): string {
  return `budget:start:${categoryId}`;
}

/** Jeder Vorlagen-Eintrag genau einmal, auch nach wiederholtem Anwenden oder nach dem Koppeln. */
export function templateTaskId(key: string): string {
  return `tpl:task:${key}`;
}

export function templateCategoryId(key: string): string {
  return `tpl:cat:${key}`;
}

export function templateEventId(key: string): string {
  return `tpl:event:${key}`;
}

export function templateListId(key: string): string {
  return `tpl:list:${key}`;
}

export function templateListItemId(list: string, key: string): string {
  return `tpl:item:${list}:${key}`;
}
