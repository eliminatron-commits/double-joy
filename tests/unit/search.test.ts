import { describe, expect, it } from 'vitest';
import { de } from '../../src/lib/i18n/de';
import {
  matchRange,
  searchAll,
  SEARCH_KINDS,
  SEARCH_LIMIT,
  type SearchData,
  type SearchHit,
  type SearchKind,
  type SearchLabels,
} from '../../src/lib/model/search';
import type {
  BudgetItemRecord,
  CategoryRecord,
  EventRecord,
  GiftRecord,
  GuestRecord,
  ListItemRecord,
  ListRecord,
  OfferRecord,
  TableRecord,
  TaskRecord,
  VendorRecord,
} from '../../src/lib/model/types';

const base = { updatedAt: 1, deleted: false };

const guest = (id: string, name: string, data: Partial<GuestRecord> = {}): GuestRecord => ({
  ...base,
  id,
  type: 'guest',
  name,
  side: 'both',
  household: '',
  status: 'open',
  companions: 0,
  note: '',
  fromGermany: false,
  ...data,
});

const vendor = (id: string, name: string, data: Partial<VendorRecord> = {}): VendorRecord => ({
  ...base,
  id,
  type: 'vendor',
  name,
  phone: '',
  zalo: '',
  email: '',
  address: '',
  status: 'idea',
  notes: '',
  ...data,
});

const task = (id: string, title: string, data: Partial<TaskRecord> = {}): TaskRecord => ({
  ...base,
  id,
  type: 'task',
  title,
  done: false,
  note: '',
  ...data,
});

const category: CategoryRecord = { ...base, id: 'c1', type: 'category', name: 'Blumen', order: 1 };
const offer = (id: string, vendorId: string, title: string): OfferRecord => ({
  ...base,
  id,
  type: 'offer',
  vendorId,
  title,
  price: 1,
  currency: 'EUR',
  values: [],
  note: '',
});
const item = (id: string, title: string, data: Partial<BudgetItemRecord> = {}): BudgetItemRecord => ({
  ...base,
  id,
  type: 'budgetItem',
  title,
  plan: 1,
  currency: 'EUR',
  note: '',
  ...data,
});
const event = (id: string, title: string, data: Partial<EventRecord> = {}): EventRecord => ({
  ...base,
  id,
  type: 'event',
  title,
  on: { offsetDays: 0 },
  place: '',
  dress: '',
  note: '',
  ...data,
});
const list = (id: string, name: string): ListRecord => ({ ...base, id, type: 'list', name, order: 1 });
const gift = (id: string, guestId: string, note: string): GiftRecord => ({
  ...base, id, type: 'gift', guestId, amount: 5000, currency: 'EUR', note,
});
const listItem = (id: string, listId: string, title: string): ListItemRecord => ({
  ...base,
  id,
  type: 'listItem',
  listId,
  title,
  done: false,
  order: 1,
});
const table = (id: string, name: string): TableRecord => ({ ...base, id, type: 'table', name, seats: 10, order: 1 });

const data = (parts: Partial<SearchData>): SearchData => ({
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
  papers: [],
  categories: [],
  customs: [],
  phrases: [],
  ...parts,
});

const labels: SearchLabels = {
  taskTitle: (entry) => entry.title || `Vorlage ${entry.tpl}`,
  eventTitle: (entry) => entry.title,
  listName: (entry) => entry.name,
  listItemTitle: (entry) => entry.title,
  categoryName: (entry) => entry?.name ?? 'Ohne Kategorie',
  locale: 'de-DE',
};

const hitsOf = (parts: Partial<SearchData>, query: string, kind: SearchKind): SearchHit[] =>
  searchAll(data(parts), query, labels).groups.find((group) => group.kind === kind)?.hits ?? [];

describe('Suche: Vergleich', () => {
  it('ignoriert Groß/Klein und Tonzeichen, auch bei đ', () => {
    const guests = [guest('g1', 'Đỗ Mẫu Ắng')];
    for (const query of ['do mau ang', 'ĐỖ', 'Ang']) {
      expect(hitsOf({ guests }, query, 'guest').map((hit) => hit.id)).toEqual(['g1']);
    }
  });

  it('liefert für eine leere Suche nichts', () => {
    expect(searchAll(data({ guests: [guest('g1', 'Gast Eins')] }), '   ', labels)).toEqual({ groups: [], total: 0 });
  });

  it('verlangt jedes Wort, in beliebiger Reihenfolge und über Felder hinweg', () => {
    const guests = [guest('g1', 'Gast Eins', { household: 'Haus Nord' })];
    expect(hitsOf({ guests }, 'eins gast', 'guest')).toHaveLength(1);
    expect(hitsOf({ guests }, 'eins nord', 'guest')).toHaveLength(1);
    expect(hitsOf({ guests }, 'eins süd', 'guest')).toHaveLength(0);
  });

  it('nutzt für Vorlagen-Einträge den übergebenen Titel', () => {
    const hits = hitsOf({ tasks: [task('t1', '', { tpl: 'rings' })] }, 'vorlage rings', 'task');
    expect(hits.map((hit) => hit.title)).toEqual(['Vorlage rings']);
  });
});

describe('Suche: Rangfolge', () => {
  it('ordnet Titelanfang vor Wortanfang vor Enthalten vor Nebenfeld', () => {
    const guests = [
      guest('neben', 'Gast Aaa', { note: 'mag Lan' }),
      guest('mitte', 'Gast Bplan'),
      guest('wort', 'Gast Lan'),
      guest('anfang', 'Lan Zwei'),
    ];
    const hits = hitsOf({ guests }, 'lan', 'guest');
    expect(hits.map((hit) => [hit.id, hit.rank])).toEqual([
      ['anfang', 0],
      ['wort', 1],
      ['mitte', 2],
      ['neben', 3],
    ]);
  });

  it('erkennt Wortanfänge auch nach Klammer und Schrägstrich', () => {
    expect(hitsOf({ tasks: [task('t', 'Zeremonie (lễ ăn hỏi)')] }, 'le an', 'task')[0]?.rank).toBe(1);
  });

  it('stellt Wortanfänge aller Suchwörter vor Treffer mitten im Wort', () => {
    const guests = [guest('mitte', 'Mẫu Hoa Blanc'), guest('gemeint', 'Mẫu Thị Lan')];
    // Ausgelassener Mittelname und vertauschte Reihenfolge.
    for (const query of ['mau lan', 'lan mau']) {
      expect(hitsOf({ guests }, query, 'guest').map((hit) => [hit.id, hit.rank])).toEqual([
        ['gemeint', 1],
        ['mitte', 2],
      ]);
    }
  });

  it('sortiert bei gleichem Rang nach Titel', () => {
    const guests = [guest('b', 'Gast 10'), guest('a', 'Gast 2')];
    expect(hitsOf({ guests }, 'gast', 'guest').map((hit) => hit.title)).toEqual(['Gast 2', 'Gast 10']);
  });
});

describe('Suche: getippte Tonzeichen', () => {
  const tasks = [
    task('trang', 'Trang điểm thử'),
    task('trao', 'Trao thiệp'),
    task('tee', 'Lễ dâng trà'),
    task('notiz', 'Trang trí bàn', { note: 'Để hai ấm trà' }),
  ];
  const ids = (query: string): string[] => hitsOf({ tasks }, query, 'task').map((hit) => hit.id);

  it('stellen den genauen Treffer nach vorn und lassen trotzdem nichts weg', () => {
    expect(ids('trà')).toEqual(['tee', 'notiz', 'trang', 'trao']);
    expect(ids('TRÀ')).toEqual(ids('trà'));
    expect(ids('trà'.normalize('NFD'))).toEqual(ids('trà'));
    expect(ids('tra')).toEqual(['trang', 'notiz', 'trao', 'tee']);
  });

  it('halten den genauen Treffer auch dann, wenn die Gruppe gekürzt wird', () => {
    const many = Array.from({ length: SEARCH_LIMIT }, (_, i) => task(`t${i}`, `Trang ${i}`));
    expect(hitsOf({ tasks: [...many, ...tasks] }, 'trà', 'task').map((hit) => hit.id).slice(0, 2)).toEqual(['tee', 'notiz']);
  });

  it('nennen das Nebenfeld, in dem das Wort steht, auch wenn der Titel ohne Tonzeichen passt', () => {
    expect(hitsOf({ tasks }, 'trà', 'task').find((hit) => hit.id === 'notiz')).toMatchObject({ detail: 'Để hai ấm trà' });
    expect(hitsOf({ tasks }, 'tra', 'task').find((hit) => hit.id === 'notiz')?.detail).toBeUndefined();
  });

  it('gelten auch für Umlaute und schon während des Tippens', () => {
    const guests = [guest('sud', 'Suda Eins'), guest('sued', 'Gast Süd')];
    expect(hitsOf({ guests }, 'sü', 'guest').map((hit) => hit.id)).toEqual(['sued', 'sud']);
    expect(hitsOf({ guests }, 'su', 'guest').map((hit) => hit.id)).toEqual(['sud', 'sued']);
  });
});

describe('Suche: Nebenfelder', () => {
  it('nennt das Feld, in dem sie fündig wurde', () => {
    const guests = [guest('g', 'Gast Eins', { household: 'Haus Nord', note: 'kommt später' })];
    expect(hitsOf({ guests }, 'spater', 'guest')[0]).toMatchObject({ rank: 3, detail: 'kommt später' });
    expect(hitsOf({ guests }, 'nord', 'guest')[0]).toMatchObject({ rank: 3, detail: 'Haus Nord' });
    expect(hitsOf({ guests }, 'eins', 'guest')[0]?.detail).toBeUndefined();
  });

  it('findet die Ernährung im Wortlaut beider Sprachen', () => {
    const guests = [guest('g', 'Gast Eins', { diet: 'vegetarisch' })];
    const translating = { ...labels, dietText: () => 'ăn chay' };
    for (const query of ['ăn chay', 'vegetarisch']) {
      expect(searchAll(data({ guests }), query, translating).groups[0]?.hits[0], query).toMatchObject({ id: 'g', detail: query });
    }
  });

  it('findet Telefonnummern mit und ohne Trennzeichen', () => {
    const vendors = [vendor('v', 'Firma Eins', { phone: '000 111 222' })];
    for (const query of ['000111222', '111 222', '1112']) {
      expect(hitsOf({ vendors }, query, 'vendor')[0]).toMatchObject({ id: 'v', detail: '000 111 222' });
    }
  });

  it('findet Nummern mit beliebigen Trennzeichen und in jeder Vorwahlform', () => {
    const queries = [
      '000.111.222',
      '000-111-222',
      '(000) 111',
      '000/111/222',
      '+84 00 111 222',
      '+8400111222',
      '0084 00 111 222',
      '8400111222',
      '+84 (0) 00 111',
      // So kommt eine Nummer aus den Kontakten: mit Richtungszeichen und geschütztem Bindestrich.
      '\u202d+84 00\u2011111\u00a0222\u202c',
    ];
    for (const phone of ['000 111 222', '000111222', '+84 00 111 222', '0084 00 111 222', '+49 (0) 00 111 222']) {
      const guests = [guest('g', 'Gast Eins', { phone })];
      for (const query of queries) {
        expect(hitsOf({ guests }, query, 'guest')[0], `${phone} / ${query}`).toMatchObject({ rank: 3, detail: phone });
      }
    }
  });

  it('gleicht eine Vorwahl nur am Anfang der Nummer an', () => {
    const guests = [guest('g', 'Gast Eins', { phone: '000 111 222' })];
    for (const query of ['+84 111 222', '0222', '849', '+84 9', '000.333']) {
      expect(hitsOf({ guests }, query, 'guest'), query).toHaveLength(0);
    }
  });

  it('nennt bei einer Nummernsuche die Nummer, auch wenn die Notiz Teile davon enthält', () => {
    const guests = [guest('g', 'Gast Eins', { note: 'Zimmer 000', phone: '000 111 222' })];
    expect(hitsOf({ guests }, '000 111', 'guest')[0]?.detail).toBe('000 111 222');
  });

  it('findet Adresse, Kategorie, Ort und Notiz', () => {
    const parts = {
      categories: [category],
      vendors: [vendor('v', 'Firma Eins', { categoryId: 'c1', address: 'Beispielweg' })],
      items: [item('i', 'Strauß', { categoryId: 'c1' })],
      tasks: [task('t', 'Anrufen', { categoryId: 'c1' })],
      events: [event('e', 'Feier', { place: 'Beispielsaal', note: 'Kerzen' })],
    };
    expect(searchAll(data(parts), 'blumen', labels).groups.map((group) => group.kind)).toEqual([
      'task',
      'vendor',
      'budgetItem',
    ]);
    expect(hitsOf(parts, 'beispielweg', 'vendor')).toHaveLength(1);
    expect(hitsOf(parts, 'beispielsaal', 'event')).toHaveLength(1);
    expect(hitsOf(parts, 'kerzen', 'event')).toHaveLength(1);
  });
});

describe('Suche: Budgetposten ohne Titel', () => {
  const items = [item('i', '', { categoryId: 'c1', note: 'Abschlag im Mai' }), item('j', '', { categoryId: 'weg', note: 'Abschlag im Juni' })];
  const parts = { categories: [category], items };

  it('heißen wie ihre Kategorie und werden darüber wie über einen Titel gefunden', () => {
    expect(hitsOf(parts, category.name, 'budgetItem')).toMatchObject([{ id: 'i', title: category.name, rank: 0 }]);
  });

  it('stehen auch ohne bestehende Kategorie nie namenlos da', () => {
    expect(hitsOf(parts, 'juni', 'budgetItem')).toMatchObject([{ id: 'j', title: 'Ohne Kategorie', detail: 'Abschlag im Juni' }]);
  });
});

describe('Suche: Gruppen', () => {
  it('durchsucht alle Arten in fester Reihenfolge', () => {
    const results = searchAll(
      data({
        tasks: [task('t', 'Muster')],
        guests: [guest('g', 'Muster')],
        gifts: [gift('ge', 'g', 'Muster')],
        vendors: [vendor('v', 'Muster')],
        offers: [offer('o', 'v', 'Muster')],
        items: [item('i', 'Muster')],
        events: [event('e', 'Muster')],
        lists: [list('l', 'Muster')],
        listItems: [listItem('li', 'l', 'Muster')],
        tables: [table('ta', 'Muster')],
        papers: [{ id: 'pa', title: 'Muster', texts: [] }],
        customs: [{ id: 'c', title: 'Muster', texts: [] }],
        phrases: [{ id: 'p', title: 'Muster', texts: [] }],
      }),
      'muster',
      labels,
    );
    expect(results.groups.map((group) => group.kind)).toEqual([...SEARCH_KINDS]);
    expect(results.total).toBe(SEARCH_KINDS.length);
  });

  it('findet ein Geschenk über seine Notiz und nennt den Gast, aber nur, solange es ihn gibt', () => {
    const parts = {
      guests: [guest('g', 'Gast Eins')],
      gifts: [gift('a', 'g', 'Goldkette von der Tante'), gift('b', 'weg', 'Goldkette')],
    };
    expect(hitsOf(parts, 'goldkette', 'gift')).toEqual([
      { kind: 'gift', id: 'a', title: 'Gast Eins', rank: 3, parentId: 'g', detail: 'Goldkette von der Tante' },
    ]);
    // Wer nach dem Gast sucht, bekommt den Gast und nicht jeden Umschlag dazu.
    expect(hitsOf(parts, 'gast eins', 'gift')).toEqual([]);
  });

  it('stellt ein Geschenk mit genau diesen Tonzeichen vor eines, das nur ohne sie passt', () => {
    const parts = {
      guests: [guest('g', 'Gast Eins')],
      gifts: [gift('ohne', 'g', 'Vang do'), gift('mit', 'g', 'Vàng đỏ')],
    };
    expect(hitsOf(parts, 'vàng', 'gift').map((hit) => hit.id)).toEqual(['mit', 'ohne']);
    expect(hitsOf(parts, 'vang', 'gift')).toHaveLength(2);
  });

  it('zählt Angebote und Listeneinträge nur mit Elterndatensatz und nennt ihn', () => {
    const parts = {
      vendors: [vendor('v', 'Firma Eins')],
      offers: [offer('o1', 'v', 'Paket'), offer('o2', 'weg', 'Paket')],
      lists: [list('l', 'Koffer')],
      listItems: [listItem('a', 'l', 'Paket'), listItem('b', 'weg', 'Paket')],
    };
    expect(hitsOf(parts, 'paket', 'offer')).toEqual([
      { kind: 'offer', id: 'o1', title: 'Paket', rank: 0, parentId: 'v', parentTitle: 'Firma Eins' },
    ]);
    expect(hitsOf(parts, 'paket', 'listItem')).toEqual([
      { kind: 'listItem', id: 'a', title: 'Paket', rank: 0, parentId: 'l', parentTitle: 'Koffer' },
    ]);
  });

  it('findet einen Satz über seine Bedeutung und einen Brauch über seine Erklärung', () => {
    const parts = {
      customs: [{ id: 'c', title: 'Muster-Brauch', texts: ['Kurzfassung', 'Die Eltern reichen rote Umschläge.', undefined] }],
      phrases: [{ id: 'p', title: 'Cảm ơn nhiều', texts: ['Vielen Dank'] }],
    };
    expect(hitsOf(parts, 'umschlage', 'custom')).toEqual([
      { kind: 'custom', id: 'c', title: 'Muster-Brauch', rank: 3, detail: 'Die Eltern reichen rote Umschläge.' },
    ]);
    expect(hitsOf(parts, 'dank', 'phrase')).toEqual([
      { kind: 'phrase', id: 'p', title: 'Cảm ơn nhiều', rank: 3, detail: 'Vielen Dank' },
    ]);
    expect(hitsOf(parts, 'cam on', 'phrase')[0]).toMatchObject({ rank: 0 });
  });

  it('begrenzt je Art und nennt die Gesamtzahl', () => {
    const guests = Array.from({ length: SEARCH_LIMIT + 3 }, (_, i) => guest(`g${i}`, `Gast ${i + 1}`));
    const results = searchAll(data({ guests }), 'gast', labels);
    expect(results.groups[0]!.hits).toHaveLength(SEARCH_LIMIT);
    expect(results.groups[0]!.total).toBe(SEARCH_LIMIT + 3);
    expect(results.total).toBe(SEARCH_LIMIT + 3);
  });

  it('hat für jede Art eine Überschrift', () => {
    expect(Object.keys(de.search.groups)).toEqual([...SEARCH_KINDS]);
  });
});

describe('matchRange', () => {
  const marked = (text: string, query: string): string | undefined => {
    const range = matchRange(text, query);
    return range && text.slice(range.start, range.end);
  };

  it('trifft Text mit Tonzeichen in beiden Schreibweisen', () => {
    for (const form of ['NFC', 'NFD'] as const) {
      const text = 'Bà Nguyễn Thị Ắng'.normalize(form);
      expect(marked(text, 'nguyen')).toBe('Nguyễn'.normalize(form));
      expect(marked(text, 'ang')).toBe('Ắng'.normalize(form));
      expect(marked(text, 'thi  ang')).toBe('Thị Ắng'.normalize(form));
    }
  });

  it('verschiebt sich nicht, wenn ein Zeichen beim Vergleich länger wird', () => {
    expect(marked('Blumenstraße 💐 Süd', 'sud')).toBe('Süd');
    expect(marked('Straße', 'strass')).toBe('Straß');
    expect(marked('Straße', 's')).toBe('S');
    expect(marked('Straße', 'se')).toBe('ße');
  });

  it('bevorzugt den Wortanfang', () => {
    expect(matchRange('Plan für Lan', 'lan')).toEqual({ start: 9, end: 12 });
  });

  it('bevorzugt das Wort mit denselben Tonzeichen', () => {
    expect(marked('Trang trí bàn trà', 'trà')).toBe('trà');
    expect(marked('Trang trí bàn trà', 'tra')).toBe('Tra');
    expect(marked('Trang trí bàn trà'.normalize('NFD'), 'trà')).toBe('trà'.normalize('NFD'));
    expect(marked('Trang trí', 'trà')).toBe('Tra');
  });

  it('markiert sonst das erste vorkommende Wort der Suche', () => {
    expect(marked('Gast Eins', 'nord eins')).toBe('Eins');
  });

  it('markiert eine Nummer samt Trennzeichen, auch bei anderer Schreibweise', () => {
    expect(marked('000 111 222', '000111222')).toBe('000 111 222');
    expect(marked('000111222', '000 111 222')).toBe('000111222');
    expect(marked('000 111 222', '(000) 111')).toBe('000 111');
    expect(marked('+84 00 111 222', '000.111.222')).toBe('00 111 222');
    expect(marked('000 111 222', '+84 00 111')).toBe('00 111');
    expect(marked('Büro 💐: 000-111-222', '111222')).toBe('111-222');
  });

  it('verbindet für die Markierung keine Zahlen über Wörter hinweg', () => {
    expect(marked('Raum 00, Tisch 01', '0001')).toBeUndefined();
  });

  it('liefert nichts ohne Treffer oder Suche', () => {
    expect(matchRange('Gast', 'xyz')).toBeUndefined();
    expect(matchRange('Gast', ' ')).toBeUndefined();
    expect(matchRange('', 'a')).toBeUndefined();
  });
});
