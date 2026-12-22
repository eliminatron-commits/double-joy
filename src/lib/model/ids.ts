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

const BUDGET_START = 'budget:start:';

/** Höchstens ein Posten je Kategorie aus dem Budget-Start: Übernehmen beide Geräte einen Plan, steht er nicht doppelt da. */
export function budgetIdForStart(categoryId: string): string {
  return `${BUDGET_START}${categoryId}`;
}

/** Die Kategorie eines Postens aus dem Budget-Start, abgelesen an seiner Kennung; undefined bei allen anderen. */
export function startCategoryId(budgetItemId: string): string | undefined {
  return budgetItemId.startsWith(BUDGET_START) ? budgetItemId.slice(BUDGET_START.length) : undefined;
}

/** Jeder Vorlagen-Eintrag genau einmal, auch nach wiederholtem Anwenden oder nach dem Koppeln. */
export function templateTaskId(key: string): string {
  return `tpl:task:${key}`;
}

const TEMPLATE_CATEGORY = 'tpl:cat:';

export function templateCategoryId(key: string): string {
  return `${TEMPLATE_CATEGORY}${key}`;
}

/** Der Vorlagen-Schlüssel einer Kategorie, abgelesen an ihrer Kennung; er übersteht auch ihre Löschung. */
export function templateCategoryKey(categoryId: string | undefined): string | undefined {
  return categoryId?.startsWith(TEMPLATE_CATEGORY) ? categoryId.slice(TEMPLATE_CATEGORY.length) : undefined;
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
