import { store } from '../db/store.svelte';
import { templateCategoryId, templateTaskId } from '../model/ids';
import { TEMPLATE_CATEGORIES, TEMPLATE_TASKS } from './template';

/**
 * Legt Vorlagen-Kategorien und -Aufgaben an und gibt ihre Zahl zurück. Feste Kennungen und
 * `createIfAbsent` sorgen dafür, dass wiederholtes Anwenden nichts doppelt anlegt und Gelöschtes
 * nicht zurückholt. Titel und Name bleiben leer: Jedes Gerät zeigt den Text in seiner Sprache.
 */
export async function applyTemplate(): Promise<number> {
  // Eigene Kategorien, die es schon gibt, behalten ihre Reihenfolge; die Vorlage reiht sich dahinter ein.
  const base = Math.max(0, ...store.list('category').map((category) => category.order));
  const categories = TEMPLATE_CATEGORIES.map((category) => ({
    id: templateCategoryId(category.key),
    type: 'category' as const,
    data: { name: '', tpl: category.key, order: base + category.order },
  }));
  const tasks = TEMPLATE_TASKS.map((task) => ({
    id: templateTaskId(task.key),
    type: 'task' as const,
    data: {
      title: '',
      tpl: task.key,
      due: task.offsetDays === undefined ? undefined : { offsetDays: task.offsetDays },
      assignee: 'both',
      categoryId: task.category ? templateCategoryId(task.category) : undefined,
      done: false,
      note: '',
    },
  }));
  const created = await store.createIfAbsent([...categories, ...tasks]);
  await store.setMeta('onboarded', true);
  return created;
}

/** „Ohne Vorlage beginnen“: Die Entscheidung ist gefallen, es wird nichts angelegt. */
export async function declineTemplate(): Promise<void> {
  await store.setMeta('onboarded', true);
}
