import { refreshPlan, weddingDate } from '../data.svelte';
import { store } from '../db/store.svelte';
import { templateCategoryId, templateTaskId } from '../model/ids';
import { TEMPLATE_CATEGORIES, TEMPLATE_TASKS, templateOrderBase } from './template';

/**
 * Legt Vorlagen-Kategorien und -Aufgaben an und gibt ihre Zahl zurück. Feste Kennungen und
 * `createIfAbsent` sorgen dafür, dass wiederholtes Anwenden nichts doppelt anlegt und Gelöschtes
 * nicht zurückholt. Titel und Name bleiben leer: Jedes Gerät zeigt den Text in seiner Sprache.
 */
export async function applyTemplate(): Promise<number> {
  const base = templateOrderBase(store.list('category'));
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
      categoryId: task.category ? templateCategoryId(task.category) : undefined,
      done: false,
      note: '',
    },
  }));
  const created = await store.createIfAbsent([...categories, ...tasks]);
  // Steht das Datum schon länger, beginnt der Plan trotzdem erst jetzt.
  if (created > 0 && weddingDate()) await refreshPlan();
  await store.setMeta('onboarded', true);
  return created;
}

/** „Ohne Vorlage beginnen“: Die Entscheidung ist gefallen, es wird nichts angelegt. */
export async function declineTemplate(): Promise<void> {
  await store.setMeta('onboarded', true);
}
