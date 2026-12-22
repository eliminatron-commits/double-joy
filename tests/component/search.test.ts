import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { beforeEach, describe, expect, it } from 'vitest';
import { store } from '../../src/lib/db/store.svelte';
import { applyLocale, t } from '../../src/lib/i18n/index.svelte';
import { SEARCH_LIMIT } from '../../src/lib/model/search';
import type { DataOf } from '../../src/lib/model/types';
import { PHRASES } from '../../src/lib/template/culture';
import { applyListTemplate } from '../../src/lib/template/lists';
import { currentPage, nav, pop, push } from '../../src/lib/ui/nav.svelte';
import SearchPage from '../../src/screens/search/SearchPage.svelte';

let n = 0;

beforeEach(async () => {
  n += 1;
  await store.init({ dbName: `search-${n}` });
});

const guest = (data: Partial<DataOf<'guest'>>): DataOf<'guest'> => ({
  name: 'Gast Eins',
  side: 'both',
  household: '',
  status: 'open',
  companions: 0,
  note: '',
  fromGermany: false,
  ...data,
});

const field = () => screen.getByRole('searchbox') as HTMLInputElement;
const search = (value: string) => fireEvent.input(field(), { target: { value } });
const headings = () => screen.queryAllByRole('heading', { level: 2 }).map((heading) => heading.textContent);
const rows = () => screen.queryAllByRole('listitem');
const tap = (text: string) => fireEvent.click(within(rows().find((row) => row.textContent!.includes(text))!).getByRole('button'));

const phrase = (key: string) => PHRASES.find((entry) => entry.key === key)!;

/** Von jeder Art ein Datensatz mit „Muster“ im Titel. */
async function fill() {
  const vendor = await store.create('vendor', {
    name: 'Muster Studio',
    phone: '',
    zalo: '',
    email: '',
    address: '',
    status: 'booked',
    notes: '',
  });
  const list = await store.create('list', { name: 'Muster Liste', order: 1 });
  return {
    vendor,
    list,
    task: await store.create('task', { title: 'Muster Aufgabe', done: false, note: '' }),
    guest: await store.create('guest', guest({ name: 'Muster Gast', status: 'yes', household: 'Haus Eins' })),
    offer: await store.create('offer', { vendorId: vendor.id, title: 'Muster Angebot', price: 5000, currency: 'EUR', values: [], note: '' }),
    item: await store.create('budgetItem', { title: 'Muster Posten', plan: 120_000, currency: 'EUR', note: '' }),
    event: await store.create('event', { title: 'Muster Punkt', on: { date: '2028-03-04' }, start: '09:05', place: '', dress: '', note: '' }),
    listItem: await store.create('listItem', { listId: list.id, title: 'Muster Eintrag', done: true, order: 1 }),
    table: await store.create('table', { name: 'Muster Tisch', seats: 10, order: 1 }),
  };
}

describe('Suche: vor der Eingabe', () => {
  it('setzt den Fokus ins Feld und zeigt höchstens sechs zuletzt geänderte Einträge', async () => {
    await applyListTemplate('suitcase');
    for (let i = 1; i <= 8; i += 1) await store.create('guest', guest({ name: `Gast Nummer ${i}` }));
    render(SearchPage);
    expect(document.activeElement).toBe(field());
    expect(screen.getByText(t('search.hint'))).toBeTruthy();
    expect(headings()).toEqual(['Zuletzt geändert']);
    expect(rows()).toHaveLength(6);
    expect(rows().every((row) => row.textContent!.includes('Gast Nummer'))).toBe(true);
  });

  it('zählt bei einer leeren Liste nichts', async () => {
    await store.create('list', { name: 'Muster Liste', order: 1 });
    render(SearchPage);
    expect(rows()[0]!.textContent).toContain(t('lists.itemsEmptyTitle'));
    expect(rows()[0]!.textContent).not.toContain('0');
  });

  it('zeigt ohne Daten nur den Hinweis', () => {
    render(SearchPage);
    expect(headings()).toEqual([]);
    expect(rows()).toHaveLength(0);
  });
});

describe('Suche: Ergebnisse', () => {
  it('gruppiert nach Art, hebt die Fundstelle hervor und nennt eine Detailzeile', async () => {
    await fill();
    render(SearchPage);
    await search('muster');
    expect(headings()).toEqual([
      'Aufgaben',
      'Gäste',
      'Dienstleister',
      'Angebote',
      'Budgetposten',
      'Programm und Termine',
      'Listen',
      'Listeneinträge',
      'Tische',
    ]);
    expect([...document.querySelectorAll('mark')].map((mark) => mark.textContent)).toEqual(Array(9).fill('Muster'));
    const texts = rows().map((row) => row.textContent!.replace(/\s+/g, ' '));
    for (const detail of [
      'Ohne Frist',
      'Zugesagt · Haus Eins',
      'Gebucht',
      'Muster Studio · 50,00 €',
      '1.200,00 €',
      '04.03.2028 · 09:05',
      '1 von 1',
      'Erledigt · Muster Liste',
      '10 Plätze',
    ]) {
      expect(texts.some((text) => text.includes(detail)), detail).toBe(true);
    }
    expect(screen.getByRole('status').textContent).toBe('9 Treffer');
  });

  it('findet ohne Tonzeichen und zeigt bei Notizen den Ausschnitt', async () => {
    await store.create('guest', guest({ name: 'Mẫu Nguyễn Ắng' }));
    await store.create('guest', guest({ name: 'Gast Zwei', note: `${'Lang '.repeat(60)}mag Nguyên-Kaffee ${'sehr '.repeat(60)}` }));
    render(SearchPage);
    await search('nguyen');
    expect([...document.querySelectorAll('mark')].map((mark) => mark.textContent)).toEqual(['Nguyễn', 'Nguyên']);
    expect(rows()[1]!.textContent!.length).toBeLessThan(200);
  });

  it('nennt eine Kategorie nur einmal, wenn sie zugleich die Fundstelle ist', async () => {
    const category = await store.create('category', { name: 'Muster Blumen', order: 1 });
    await store.create('vendor', {
      name: 'Studio Eins', phone: '', zalo: '', email: '', address: '', status: 'idea', notes: '', categoryId: category.id,
    });
    render(SearchPage);
    await search('muster blumen');
    const row = rows().find((entry) => entry.textContent!.includes('Studio Eins'))!;
    expect(row.textContent!.split('Muster Blumen')).toHaveLength(2);
    expect(row.textContent).toContain('Idee');
  });

  it('sagt, wenn eine Gruppe gekürzt ist', async () => {
    for (let i = 0; i < SEARCH_LIMIT + 3; i += 1) await store.create('guest', guest({ name: `Gast ${i}` }));
    render(SearchPage);
    await search('gast');
    // Auch Bräuche und Sätze nennen Gäste; gezählt wird die Gruppe der Gäste.
    const group = screen.getByRole('heading', { name: 'Gäste' }).closest('section')!;
    expect(within(group).getAllByRole('listitem')).toHaveLength(SEARCH_LIMIT);
    expect(within(group).getByText(`Die ersten ${SEARCH_LIMIT} von ${SEARCH_LIMIT + 3}`)).toBeTruthy();
  });

  it('gibt ohne Treffer den Tipp mit den Tonzeichen, in beiden Sprachen', async () => {
    render(SearchPage);
    await search('gibtesnicht');
    expect(headings()).toEqual(['Keine Treffer für „gibtesnicht“']);
    expect(screen.getByText(/Ohne Tonzeichen geht es auch/)).toBeTruthy();
    applyLocale('vi');
    await waitFor(() => expect(headings()).toEqual(['Không tìm thấy “gibtesnicht”']));
  });
});

describe('Suche: Treffer öffnen', () => {
  it.each([
    ['Muster Aufgabe', 'Titel'],
    ['Muster Gast', 'Name'],
    ['Muster Punkt', 'Titel'],
  ])('%s öffnet das Formular', async (title, label) => {
    await fill();
    render(SearchPage);
    await search('muster');
    await tap(title);
    expect((within(screen.getByRole('dialog')).getByLabelText(label) as HTMLInputElement).value).toBe(title);
  });

  it('führt zu Posten, Dienstleister, Angebot, Liste, Eintrag und Tisch', async () => {
    const { vendor, item, list, listItem, table } = await fill();
    const expected = [
      ['Muster Posten', 'budget', 'budgetItem', { id: item.id }],
      ['Muster Studio', 'vendors', 'vendor', { id: vendor.id }],
      ['Muster Angebot', 'vendors', 'vendor', { id: vendor.id }],
      ['Muster Liste', 'overview', 'list', { id: list.id }],
      ['Muster Eintrag', 'overview', 'list', { id: list.id, item: listItem.id }],
      ['Muster Tisch', 'guests', 'seating', { table: table.id }],
    ] as const;
    for (const [title, tab, name, params] of expected) {
      nav.tab = 'overview';
      const page = render(SearchPage);
      await search(title);
      // Der eigene Titel steht vorn; Treffer in anderen Gruppen nennen ihn nur als Elternteil.
      await fireEvent.click(rows().find((row) => row.querySelector('.title')!.textContent === title)!.querySelector('button')!);
      expect(nav.tab, title).toBe(tab);
      expect(currentPage()?.name, title).toBe(name);
      expect(currentPage()?.params, title).toEqual(params);
      page.unmount();
    }
  });

  it('öffnet den Umschlag, den Brauch und den Satz', async () => {
    const { guest: giver } = await fill();
    await store.create('gift', { guestId: giver.id, amount: 5000, currency: 'EUR', note: 'Goldkette' });
    const page = render(SearchPage);
    await search('goldkette');
    await tap('Goldkette');
    expect((within(screen.getByRole('dialog')).getByLabelText('Notiz') as HTMLTextAreaElement).value).toBe('Goldkette');
    page.unmount();

    render(SearchPage);
    await search('vielen dank');
    await tap(phrase('thanks').vi);
    expect(currentPage()).toMatchObject({ name: 'culture', params: { view: 'phrases', phrase: 'thanks' } });
    await search('polterabend');
    await tap(t('culture.customs.polterabend.title'));
    expect(currentPage()).toMatchObject({ name: 'culture', params: { view: 'customs', custom: 'polterabend' } });
  });

  it('nennt unter einem Satz genau einmal, was er heißt', async () => {
    render(SearchPage);
    const { vi, de } = phrase('thanks');
    for (const query of [vi, de]) {
      await search(query);
      const text = rows().find((row) => row.textContent!.includes(vi))!.textContent!;
      expect(text.split(de)).toHaveLength(2);
    }
  });

  it('merkt sich die Eingabe für die Rückkehr von einem Treffer', async () => {
    await fill();
    push('search');
    const first = render(SearchPage, { params: currentPage()!.params });
    await search('muster liste');
    await tap('Muster Liste');
    first.unmount();
    pop();
    render(SearchPage, { params: currentPage()!.params });
    expect(field().value).toBe('muster liste');
    expect(rows().length).toBeGreaterThan(0);
  });
});
