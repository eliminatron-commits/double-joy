// Lesender und schreibender Zugriff auf die Einzelstücke (Hochzeitsdatum, manueller Kurs)
// und Beschriftungen, die von Daten und Sprache zugleich abhängen.

import { store } from './db/store.svelte';
import { i18n, INTL_LOCALE, t, type TextKey } from './i18n/index.svelte';
import type { AgendaInput } from './model/agenda';
import { headcount, withEffectivePlans, type Headcount } from './model/headcount';
import { RATE_ID, WEDDING_ID } from './model/ids';
import { sortCategories, titleCategory } from './model/selectors';
import { withOpenShares } from './model/shares';
import type {
  BudgetItemRecord,
  CategoryRecord,
  DataOf,
  Day,
  EventRecord,
  ListItemRecord,
  ListRecord,
  TaskRecord,
  WeddingRecord,
} from './model/types';
import { currentRate } from './rates/rates.svelte';

/** Alle Angaben zur Hochzeit (Datum, Namen, Ort) oder undefined, solange nichts eingetragen ist. */
export function wedding(): WeddingRecord | undefined {
  return store.get('wedding', WEDDING_ID);
}

/** Ändert Angaben zur Hochzeit; `undefined` leert ein Feld. */
export async function updateWedding(data: Partial<DataOf<'wedding'>>): Promise<void> {
  await put('wedding', WEDDING_ID, data as DataOf<'wedding'>);
}

/** „Eins & Zwei“, ein einzelner Name oder undefined, solange keiner eingetragen ist. */
export function coupleNames(): string | undefined {
  const names = [wedding()?.nameA, wedding()?.nameB].map((name) => name?.trim()).filter(Boolean);
  return names.length > 0 ? names.join(' & ') : undefined;
}

/** Personenzahlen aus der Gästeliste, für Beträge „je Person“ und „je Tisch“. */
export function head(): Headcount {
  return headcount(store.list('guest'));
}

/**
 * Budgetposten mit ausgerechnetem Planbetrag, der Anteil einer Kategorie ohne das schon Verplante – nur zum
 * Rechnen und Anzeigen, nicht für Formulare.
 */
export function plannedItems(): BudgetItemRecord[] {
  return withOpenShares(withEffectivePlans(store.list('budgetItem'), head()), store.list('payment'), currentRate());
}

/** Alles mit Datum, für Startseite und Kalender. */
export function agendaInput(includeDone = false): AgendaInput {
  return {
    tasks: store.list('task'),
    events: store.list('event'),
    items: plannedItems(),
    payments: store.list('payment'),
    guests: store.list('guest'),
    wedding: wedding(),
    rate: currentRate(),
    head: head(),
    includeDone,
    locale: INTL_LOCALE[i18n.locale],
  };
}

/** Das Hochzeitsdatum oder undefined, solange keines gesetzt ist. */
export function weddingDate(): Day | undefined {
  return store.get('wedding', WEDDING_ID)?.date;
}

/**
 * Einzelstücke entstehen mit der ersten Eingabe; danach wird nur das geänderte Feld geschrieben,
 * damit Felder erhalten bleiben, die erst eine neuere App-Version kennt.
 */
async function put<T extends 'wedding' | 'rate'>(type: T, id: string, data: DataOf<T>): Promise<void> {
  if (store.get(type, id)) await store.update(type, id, data);
  else await store.create(type, data, id);
}

export async function setWeddingDate(date: Day | undefined): Promise<void> {
  await put('wedding', WEDDING_ID, { date });
}

/** Der manuelle Kurs (VND je 1 EUR) oder undefined. */
export function manualRate(): number | undefined {
  return store.get('rate', RATE_ID)?.manual;
}

export async function setManualRate(manual: number | undefined): Promise<void> {
  await put('rate', RATE_ID, { manual });
}

export function categories(): CategoryRecord[] {
  return sortCategories(store.list('category'));
}

/**
 * Name einer Kategorie. Vorlagen-Einträge ohne eigenen Namen zeigen den Text der Sprachdatei,
 * also auf jedem Gerät in dessen Sprache.
 */
export function categoryName(category: CategoryRecord | undefined): string {
  if (!category) return t('common.noCategory');
  if (category.name.trim() !== '') return category.name;
  return category.tpl ? t(`template.categories.${category.tpl}` as TextKey) : t('common.noCategory');
}

export function categoryOptions(): { value: string; label: string }[] {
  return [
    { value: '', label: t('common.noCategory') },
    ...categories().map((category) => ({ value: category.id, label: categoryName(category) })),
  ];
}

/** Titel einer Aufgabe; Vorlagen-Aufgaben ohne eigenen Titel zeigen den Text der Sprachdatei. */
export function taskTitle(task: TaskRecord): string {
  if (task.title.trim() !== '') return task.title;
  return task.tpl ? t(`template.tasks.${task.tpl}` as TextKey) : '';
}

/**
 * Titel eines Budgetpostens. Ohne eigenen Titel ist er der Anteil seiner Kategorie und heißt wie sie, auf
 * jedem Gerät in dessen Sprache.
 */
export function itemTitle(item: BudgetItemRecord): string {
  return item.title.trim() !== '' ? item.title : categoryName(titleCategory(item, store.list('category')));
}

/** Titel eines Programmpunkts; Vorlagen-Einträge ohne eigenen Titel zeigen den Text der Sprachdatei. */
export function eventTitle(event: EventRecord): string {
  if (event.title.trim() !== '') return event.title;
  return event.tpl ? t(`program.events.${event.tpl}.title` as TextKey) : '';
}

export function listName(list: ListRecord): string {
  if (list.name.trim() !== '') return list.name;
  return list.tpl ? t(`lists.templates.${list.tpl}.name` as TextKey) : '';
}

export function listItemTitle(item: ListItemRecord, list: ListRecord | undefined): string {
  if (item.title.trim() !== '') return item.title;
  return item.tpl && list?.tpl ? t(`lists.templates.${list.tpl}.items.${item.tpl}` as TextKey) : '';
}

export async function createCategory(name: string, id?: string): Promise<CategoryRecord> {
  const order = Math.max(0, ...store.list('category').map((category) => category.order)) + 1;
  return store.create('category', { name: name.trim(), order }, id);
}
