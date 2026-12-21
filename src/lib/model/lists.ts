// Listen zum Abhaken. Ein Eintrag zählt nur, wenn seine Liste besteht.

import type { ListItemRecord, ListRecord } from './types';

function byOrder(a: ListRecord | ListItemRecord, b: ListRecord | ListItemRecord): number {
  return a.order - b.order || a.id.localeCompare(b.id);
}

export function sortLists(lists: readonly ListRecord[]): ListRecord[] {
  return [...lists].sort(byOrder);
}

export function itemsOf(
  listId: string,
  items: readonly ListItemRecord[],
  lists: readonly ListRecord[],
): ListItemRecord[] {
  if (!lists.some((list) => list.id === listId)) return [];
  return items.filter((item) => item.listId === listId).sort(byOrder);
}

export interface ListProgress {
  done: number;
  total: number;
}

export function listProgress(
  listId: string,
  items: readonly ListItemRecord[],
  lists: readonly ListRecord[],
): ListProgress {
  const own = itemsOf(listId, items, lists);
  return { done: own.filter((item) => item.done).length, total: own.length };
}

/** Platz für einen neuen Eintrag am Ende (Listen oder Einträge einer Liste). */
export function nextOrder(records: readonly { order: number }[]): number {
  return records.reduce((max, record) => Math.max(max, record.order), 0) + 1;
}
