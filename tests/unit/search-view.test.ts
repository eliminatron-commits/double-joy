import { describe, expect, it } from 'vitest';
import type { SearchData, SearchLabels } from '../../src/lib/model/search';
import type { BudgetItemRecord, CategoryRecord, GuestRecord, ListItemRecord, ListRecord, OfferRecord, TaskRecord, VendorRecord } from '../../src/lib/model/types';
import { excerpt, recentEntries, splitMatch } from '../../src/screens/search/view';

const EMPTY: SearchData = {
  tasks: [],
  guests: [],
  gifts: [],
  vendors: [],
  offers: [],
  items: [],
  events: [],
  lists: [],
  listItems: [],
  tables: [],
  categories: [],
  papers: [],
  customs: [],
  phrases: [],
};

const labels: SearchLabels = {
  taskTitle: (task) => task.title || `Vorlage ${task.tpl}`,
  eventTitle: (event) => event.title,
  listName: (list) => list.name || `Vorlage ${list.tpl}`,
  listItemTitle: (item) => item.title,
  categoryName: (category) => category?.name ?? 'Ohne Kategorie',
};

const task = (id: string, updatedAt: number, data: Partial<TaskRecord> = {}): TaskRecord => ({
  id,
  type: 'task',
  updatedAt,
  deleted: false,
  title: `Aufgabe ${id}`,
  done: false,
  note: '',
  ...data,
});
const guest = (id: string, updatedAt: number): GuestRecord => ({
  id,
  type: 'guest',
  updatedAt,
  deleted: false,
  name: `Gast ${id}`,
  side: 'both',
  household: '',
  status: 'open',
  companions: 0,
  note: '',
  fromGermany: false,
});
const list: ListRecord = { id: 'l1', type: 'list', updatedAt: 1, deleted: false, name: '', tpl: 'suitcase', order: 1 };
const listItem = (id: string, listId: string, updatedAt: number): ListItemRecord => ({
  id,
  type: 'listItem',
  updatedAt,
  deleted: false,
  listId,
  title: `Eintrag ${id}`,
  done: false,
  order: 1,
});
const vendor: VendorRecord = {
  id: 'v1',
  type: 'vendor',
  updatedAt: 5,
  deleted: false,
  name: 'Studio Eins',
  phone: '',
  zalo: '',
  email: '',
  address: '',
  status: 'idea',
  notes: '',
};
const offer = (id: string, vendorId: string, updatedAt: number): OfferRecord => ({
  id,
  type: 'offer',
  updatedAt,
  deleted: false,
  vendorId,
  title: `Angebot ${id}`,
  price: 1,
  currency: 'EUR',
  values: [],
  note: '',
});

describe('Zuletzt geändert', () => {
  it('mischt die Arten, neueste zuerst, und hält die Höchstzahl ein', () => {
    const data = { ...EMPTY, tasks: [task('t1', 10), task('t2', 40)], guests: [guest('g1', 30), guest('g2', 20)] };
    expect(recentEntries(data, labels, 3).map((entry) => entry.id)).toEqual(['t2', 'g1', 'g2']);
    expect(recentEntries(data, labels, 3)[1]).toEqual({ kind: 'guest', id: 'g1', title: 'Gast g1' });
    expect(recentEntries(EMPTY, labels, 3)).toEqual([]);
  });

  it('lässt unberührte Vorlagen-Einträge weg, geänderte erscheinen mit ihrem Text', () => {
    const data = { ...EMPTY, tasks: [task('t1', 1, { title: '', tpl: 'rings' }), task('t2', 9, { title: '', tpl: 'cake' })] };
    expect(recentEntries(data, labels, 6).map((entry) => entry.title)).toEqual(['Vorlage cake']);
  });

  it('nennt einen Budgetposten ohne Titel mit dem Namen seiner Kategorie', () => {
    const category: CategoryRecord = { id: 'c1', type: 'category', updatedAt: 1, deleted: false, name: 'Saal', order: 1 };
    const item = (id: string, updatedAt: number, data: Partial<BudgetItemRecord>): BudgetItemRecord => ({
      id, type: 'budgetItem', updatedAt, deleted: false, title: '', plan: 1, currency: 'EUR', note: '', ...data,
    });
    const items = [item('b1', 9, { categoryId: 'c1' }), item('b2', 8, { categoryId: 'weg' }), item('b3', 7, { categoryId: 'c1', title: 'Miete' })];
    const found = recentEntries({ ...EMPTY, categories: [category], items }, labels, 6);
    expect(found.map((entry) => entry.title)).toEqual(['Saal', 'Ohne Kategorie', 'Miete']);
  });

  it('nennt Angebote und Listeneinträge mit ihrem Elterndatensatz und nur, solange er besteht', () => {
    const data = {
      ...EMPTY,
      vendors: [vendor],
      offers: [offer('o1', 'v1', 8), offer('o2', 'weg', 9)],
      lists: [list],
      listItems: [listItem('i1', 'l1', 7), listItem('i2', 'weg', 10)],
    };
    expect(recentEntries(data, labels, 6)).toEqual([
      { kind: 'offer', id: 'o1', title: 'Angebot o1', parentId: 'v1', parentTitle: 'Studio Eins' },
      { kind: 'listItem', id: 'i1', title: 'Eintrag i1', parentId: 'l1', parentTitle: 'Vorlage suitcase' },
      { kind: 'vendor', id: 'v1', title: 'Studio Eins' },
    ]);
  });
});

describe('Fundstelle', () => {
  it('teilt den Text ohne Verlust, auch ohne Tonzeichen gesucht', () => {
    expect(splitMatch('Mẫu Nguyễn Ắng', 'nguyen')).toEqual({ before: 'Mẫu ', match: 'Nguyễn', after: ' Ắng' });
    expect(splitMatch('Gast Eins', 'zwei')).toEqual({ before: 'Gast Eins', match: '', after: '' });
  });

  it('kürzt lange Notizen auf ganze Wörter um die Fundstelle', () => {
    const note = `${'vorher '.repeat(20)}der Saal\nhat eine Bühne ${'nachher '.repeat(20)}`;
    const short = excerpt(note, 'buhne');
    expect(short).toMatch(/^… (?:vorher )*der Saal hat eine Bühne (?:nachher )+…$/);
    expect(short.length).toBeLessThan(120);
    expect(splitMatch(short, 'buhne').match).toBe('Bühne');
  });

  it('lässt kurze Texte ganz und kürzt auch Text ohne Leerzeichen', () => {
    expect(excerpt('  Haus   Eins ', 'eins')).toBe('Haus Eins');
    const short = excerpt(`${'a'.repeat(200)}b${'c'.repeat(200)}`, 'b');
    expect(short.length).toBeLessThan(120);
    expect(short).toContain('b');
  });
});
