// Darstellung der Suche: zuletzt geänderte Einträge, Hervorhebung und Ausschnitt um die Fundstelle.

import { budgetItemTitle, matchRange, SEARCH_KINDS, type SearchData, type SearchHit, type SearchLabels } from '../../lib/model/search';

/** Was eine Zeile braucht, um dazustehen und ihr Ziel zu öffnen. */
export type SearchTarget = Pick<SearchHit, 'kind' | 'id' | 'title' | 'parentId' | 'parentTitle' | 'detail'>;

/**
 * Die zuletzt geänderten Einträge, neueste zuerst. Unberührte Vorlagen-Einträge tragen den Zeitstempel 1
 * und zählen nicht; Angebote und Listeneinträge nur, solange ihr Elterndatensatz besteht.
 */
export function recentEntries(data: SearchData, labels: SearchLabels, count: number): SearchTarget[] {
  const found: { target: SearchTarget; updatedAt: number }[] = [];
  const add = (record: { id: string; updatedAt: number }, target: Omit<SearchTarget, 'id'>): void => {
    if (record.updatedAt > 1 && target.title.trim() !== '') {
      found.push({ target: { ...target, id: record.id }, updatedAt: record.updatedAt });
    }
  };

  for (const task of data.tasks) add(task, { kind: 'task', title: labels.taskTitle(task) });
  for (const guest of data.guests) add(guest, { kind: 'guest', title: guest.name });
  for (const vendor of data.vendors) add(vendor, { kind: 'vendor', title: vendor.name });
  for (const offer of data.offers) {
    const vendor = data.vendors.find((entry) => entry.id === offer.vendorId);
    if (vendor) add(offer, { kind: 'offer', title: offer.title, parentId: vendor.id, parentTitle: vendor.name });
  }
  for (const item of data.items) add(item, { kind: 'budgetItem', title: budgetItemTitle(item, data, labels) });
  for (const event of data.events) add(event, { kind: 'event', title: labels.eventTitle(event) });
  for (const list of data.lists) add(list, { kind: 'list', title: labels.listName(list) });
  for (const item of data.listItems) {
    const list = data.lists.find((entry) => entry.id === item.listId);
    if (list) {
      add(item, {
        kind: 'listItem',
        title: labels.listItemTitle(item),
        parentId: list.id,
        parentTitle: labels.listName(list),
      });
    }
  }
  for (const table of data.tables) add(table, { kind: 'table', title: table.name });
  for (const { id, title, updatedAt = 0 } of data.papers) add({ id, updatedAt }, { kind: 'paper', title });

  const rank = (target: SearchTarget): number => SEARCH_KINDS.indexOf(target.kind);
  return found
    .sort(
      (a, b) =>
        b.updatedAt - a.updatedAt || rank(a.target) - rank(b.target) || a.target.id.localeCompare(b.target.id),
    )
    .slice(0, count)
    .map(({ target }) => target);
}

/** Text vor, in und nach der Fundstelle. */
export function splitMatch(text: string, query: string): { before: string; match: string; after: string } {
  const range = matchRange(text, query);
  if (!range) return { before: text, match: '', after: '' };
  return { before: text.slice(0, range.start), match: text.slice(range.start, range.end), after: text.slice(range.end) };
}

const BEFORE = 30;
const AFTER = 60;

/** Kürzt ein langes Nebenfeld (Notizen) auf ganze Wörter um die Fundstelle. */
export function excerpt(text: string, query: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  const range = matchRange(flat, query) ?? { start: 0, end: 0 };
  let from = 0;
  if (range.start > BEFORE) {
    const space = flat.indexOf(' ', range.start - BEFORE);
    // Ohne Leerzeichen vor der Fundstelle (lange Adresse) beginnt der Ausschnitt mit ihr.
    from = space >= 0 && space < range.start ? space + 1 : range.start;
  }
  let to = flat.length;
  if (flat.length - range.end > AFTER) {
    const space = flat.lastIndexOf(' ', range.end + AFTER);
    to = space > range.end ? space : range.end + AFTER;
  }
  return `${from > 0 ? '… ' : ''}${flat.slice(from, to)}${to < flat.length ? ' …' : ''}`;
}
