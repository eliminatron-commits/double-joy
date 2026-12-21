// Legt eine Listenvorlage als Datensätze an.

import { store } from '../db/store.svelte';
import { templateListId, templateListItemId } from '../model/ids';
import { nextOrder } from '../model/lists';
import { LIST_TEMPLATES, type ListTemplateKey } from './list-templates';

/** Legt eine Liste mit ihren Einträgen an, hinter den vorhandenen Listen; gibt die Zahl neuer Datensätze zurück. */
export async function applyListTemplate(key: ListTemplateKey): Promise<number> {
  const listId = templateListId(key);
  const { items } = LIST_TEMPLATES.find((template) => template.key === key)!;
  return store.createIfAbsent([
    { id: listId, type: 'list', data: { name: '', tpl: key, order: nextOrder(store.list('list')) } },
    ...items.map((item, index) => ({
      id: templateListItemId(key, item),
      type: 'listItem' as const,
      data: { listId, title: '', tpl: item, done: false, order: index + 1 },
    })),
  ]);
}
