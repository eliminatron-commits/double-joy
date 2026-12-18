// Lesender und schreibender Zugriff auf die Einzelstücke (Hochzeitsdatum, manueller Kurs)
// und Beschriftungen, die von Daten und Sprache zugleich abhängen.

import { store } from './db/store.svelte';
import { t, type TextKey } from './i18n/index.svelte';
import { RATE_ID, WEDDING_ID } from './model/ids';
import { sortCategories } from './model/selectors';
import type { CategoryRecord, DataOf, Day, TaskRecord } from './model/types';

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

export async function createCategory(name: string, id?: string): Promise<CategoryRecord> {
  const order = Math.max(0, ...store.list('category').map((category) => category.order)) + 1;
  return store.create('category', { name: name.trim(), order }, id);
}
