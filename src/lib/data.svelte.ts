// Lesender und schreibender Zugriff auf die Einzelstücke (Hochzeitsdatum, manueller Kurs, Profile)
// und Beschriftungen, die von Daten und Sprache zugleich abhängen.

import { store } from './db/store.svelte';
import { t, type TextKey } from './i18n/index.svelte';
import { profileId, RATE_ID, WEDDING_ID } from './model/ids';
import { sortCategories } from './model/selectors';
import type {
  Assignee,
  CategoryRecord,
  Day,
  ProfileKey,
  TaskRecord,
} from './model/types';

/** Das Hochzeitsdatum oder undefined, solange keines gesetzt ist. */
export function weddingDate(): Day | undefined {
  return store.get('wedding', WEDDING_ID)?.date;
}

export async function setWeddingDate(date: Day | undefined): Promise<void> {
  await store.create('wedding', { date }, WEDDING_ID);
}

/** Der manuelle Kurs (VND je 1 EUR) oder undefined. */
export function manualRate(): number | undefined {
  return store.get('rate', RATE_ID)?.manual;
}

export async function setManualRate(manual: number | undefined): Promise<void> {
  await store.create('rate', { manual }, RATE_ID);
}

/** Anzeigename eines Profils; ohne eigenen Namen „Profil A“ bzw. „Profil B“. */
export function profileName(key: ProfileKey): string {
  const name = store.get('profile', profileId(key))?.name.trim();
  return name ? name : t(`common.profiles.${key}`);
}

export async function setProfileName(key: ProfileKey, name: string): Promise<void> {
  await store.create('profile', { name: name.trim() }, profileId(key));
}

/** Beschriftung für „zuständig“ und „bezahlt von“. */
export function assigneeLabel(assignee: Assignee): string {
  return assignee === 'both' ? t('common.profiles.both') : profileName(assignee);
}

export function assigneeOptions(): { value: Assignee; label: string }[] {
  return (['a', 'b', 'both'] as const).map((value) => ({ value, label: assigneeLabel(value) }));
}

/** Das Profil dieses Geräts; ein nicht gekoppeltes Gerät ist Profil A. */
export function myProfile(): ProfileKey {
  return store.meta.myProfile ?? 'a';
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

export async function createCategory(name: string): Promise<CategoryRecord> {
  const order = Math.max(0, ...store.list('category').map((category) => category.order)) + 1;
  return store.create('category', { name: name.trim(), order });
}
