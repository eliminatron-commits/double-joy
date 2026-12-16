import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { store } from '../../src/lib/db/store.svelte';
import { formatMoney } from '../../src/lib/i18n/format';
import { budgetIdForVendor } from '../../src/lib/model/ids';
import { mailLink, mapLink, phoneLink, zaloLink } from '../../src/lib/model/selectors';
import type { DataOf } from '../../src/lib/model/types';
import { nav } from '../../src/lib/ui/nav.svelte';
import VendorComparePage from '../../src/screens/vendors/VendorComparePage.svelte';
import VendorPage from '../../src/screens/vendors/VendorPage.svelte';
import VendorsScreen from '../../src/screens/vendors/VendorsScreen.svelte';

// Formatierte Beträge enthalten geschützte Leerzeichen; die Testbibliothek normalisiert sie.
const money = (minor: number, currency: 'EUR' | 'VND') => formatMoney(minor, currency).replace(/\s+/g, ' ');
const norm = (text: string | null) => (text ?? '').replace(/\s+/g, ' ').trim();

let n = 0;
const RATE = 25000;

beforeEach(async () => {
  n += 1;
  await store.init({ dbName: `vendors-${n}` });
});

afterEach(() => {
  vi.restoreAllMocks();
});

function vendor(data: Partial<DataOf<'vendor'>> = {}): DataOf<'vendor'> {
  return { name: 'Saal Süd', phone: '', zalo: '', email: '', address: '', status: 'idea', notes: '', ...data };
}

function offer(vendorId: string, data: Partial<DataOf<'offer'>> = {}): DataOf<'offer'> {
  return { vendorId, title: 'Paket Eins', price: 100000, currency: 'EUR', values: [], note: '', ...data };
}

async function setRate(): Promise<void> {
  // Frischer Tageskurs: gilt ohne manuellen Kurs.
  await store.setMeta('rate', {
    rate: RATE,
    sourceDate: new Date().toISOString().slice(0, 10),
    fetchedAt: Date.now(),
    source: 'Test',
  });
}

function sheet(): HTMLElement {
  return screen.getByRole('dialog');
}

async function save(): Promise<void> {
  await fireEvent.click(within(sheet()).getByRole('button', { name: 'Speichern' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
}

describe('Dienstleister: Liste und Formular', () => {
  it('zeigt ohne Dienstleister den Leerzustand mit Hinzufügen-Knopf', () => {
    render(VendorsScreen);
    expect(screen.getByText('Noch keine Dienstleister')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Hinzufügen' })).toBeTruthy();
  });

  it('legt einen Dienstleister mit allen Kontaktfeldern an', async () => {
    const category = await store.create('category', { name: 'Location', order: 1 });
    render(VendorsScreen);
    await fireEvent.click(screen.getByRole('button', { name: 'Dienstleister hinzufügen' }));
    const form = within(sheet());
    const primary = form.getByRole('button', { name: 'Speichern' }) as HTMLButtonElement;
    expect(primary.disabled).toBe(true);

    await fireEvent.input(form.getByLabelText('Name'), { target: { value: '  Saal Süd  ' } });
    expect(primary.disabled).toBe(false);
    await fireEvent.change(form.getByLabelText('Kategorie'), { target: { value: category.id } });
    await fireEvent.change(form.getByLabelText('Status'), { target: { value: 'booked' } });
    await fireEvent.click(form.getByRole('radio', { name: '4 von 5 Sternen' }));
    await fireEvent.input(form.getByLabelText('Telefon'), { target: { value: '+49 000 0000001' } });
    await fireEvent.input(form.getByLabelText('Zalo'), { target: { value: '+84 000 0000002' } });
    await fireEvent.input(form.getByLabelText('E-Mail'), { target: { value: 'saal@example.org' } });
    await fireEvent.input(form.getByLabelText('Adresse'), { target: { value: 'Musterweg 1' } });
    await fireEvent.input(form.getByLabelText('Kartenlink'), { target: { value: 'https://maps.example.org/saal' } });
    await fireEvent.input(form.getByLabelText('Notizen'), { target: { value: 'Mẫu Ắng fragen' } });
    await save();

    const stored = store.list('vendor');
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      name: 'Saal Süd',
      categoryId: category.id,
      status: 'booked',
      rating: 4,
      phone: '+49 000 0000001',
      zalo: '+84 000 0000002',
      email: 'saal@example.org',
      address: 'Musterweg 1',
      mapUrl: 'https://maps.example.org/saal',
      notes: 'Mẫu Ắng fragen',
    });
  });

  it('ergänzt bei einem Kartenlink ohne Schema https://, damit der Link öffnet', async () => {
    render(VendorsScreen);
    await fireEvent.click(screen.getByRole('button', { name: 'Dienstleister hinzufügen' }));
    const form = within(sheet());
    await fireEvent.input(form.getByLabelText('Name'), { target: { value: 'Saal Süd' } });
    await fireEvent.input(form.getByLabelText('Kartenlink'), { target: { value: ' maps.example.org/saal ' } });
    await save();
    const stored = store.list('vendor')[0]!;
    expect(stored.mapUrl).toBe('https://maps.example.org/saal');
    expect(mapLink(stored)).toBe('https://maps.example.org/saal');
  });

  it('erlaubt, die Bewertung wieder zu entfernen', async () => {
    const created = await store.create('vendor', vendor({ rating: 3 }));
    render(VendorPage, { params: { id: created.id } });
    await fireEvent.click(screen.getByRole('button', { name: 'Bearbeiten' }));
    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Bewertung entfernen' }));
    await save();
    expect(store.get('vendor', created.id)?.rating).toBeUndefined();
  });

  it('gruppiert nach Kategorie, dann ohne Kategorie, mit Sternen, Status und gedämpft bei abgesagt', async () => {
    const first = await store.create('category', { name: 'Location', order: 1 });
    const second = await store.create('category', { name: 'Foto', order: 2 });
    await store.create('vendor', vendor({ name: 'Foto Eins', categoryId: second.id, status: 'booked', rating: 4 }));
    await store.create('vendor', vendor({ name: 'Saal Süd', categoryId: first.id }));
    await store.create('vendor', vendor({ name: 'Ohne Zuordnung', status: 'cancelled' }));
    render(VendorsScreen);

    const headings = screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent);
    expect(headings).toEqual(['Location', 'Foto', 'Ohne Kategorie']);
    expect(screen.getAllByRole('button', { name: 'Vergleichen' })).toHaveLength(3);

    const photoRow = screen.getByText('Foto Eins').closest('li')!;
    // Vier kräftige Sterne und ein blasser.
    const stars = within(photoRow).getByRole('img', { name: 'Bewertung 4 von 5' });
    expect(stars.querySelector('span:not(.rest)')?.textContent).toBe('★★★★');
    expect(stars.querySelector('.rest')?.textContent).toBe('★');
    expect(within(photoRow).getByText('Gebucht')).toBeTruthy();
    expect(screen.getByText('Ohne Zuordnung').classList.contains('muted')).toBe(true);
    expect(screen.getByText('Saal Süd').classList.contains('muted')).toBe(false);
  });

  it('sortiert in der Liste wie im Vergleich', async () => {
    const category = await store.create('category', { name: 'Location', order: 1 });
    for (const name of ['Saal 10', 'Saal 2', 'Saal 1', 'saal b', 'Saal A']) {
      await store.create('vendor', vendor({ name, categoryId: category.id }));
    }
    const names = (container: HTMLElement) =>
      [...container.querySelectorAll('li .title')].map((element) => element.textContent);
    const list = render(VendorsScreen);
    const listed = names(list.container);
    list.unmount();
    // Der Vergleich zeigt jeden Dienstleister mit Angebot in seiner Reihenfolge der Spalten.
    for (const entry of store.list('vendor')) await store.create('offer', offer(entry.id));
    const compare = render(VendorComparePage, { params: { categoryId: category.id } });
    const columns = [...compare.container.querySelectorAll('th .vendor')].map((element) => element.textContent);
    expect(columns).toEqual(listed);
  });

  it('öffnet den Vergleich mit der Kategorie und leer für „ohne Kategorie“', async () => {
    const category = await store.create('category', { name: 'Location', order: 1 });
    await store.create('vendor', vendor({ categoryId: category.id }));
    await store.create('vendor', vendor({ name: 'Ohne Zuordnung' }));
    render(VendorsScreen);
    const buttons = screen.getAllByRole('button', { name: 'Vergleichen' });
    await fireEvent.click(buttons[0]!);
    await fireEvent.click(buttons[1]!);
    expect(nav.stacks[nav.tab].map((page) => page.params)).toEqual([{ categoryId: category.id }, { categoryId: '' }]);
  });

  it('öffnet die Dienstleisterseite mit der Kennung', async () => {
    const created = await store.create('vendor', vendor());
    render(VendorsScreen);
    await fireEvent.click(screen.getByText('Saal Süd'));
    expect(nav.stacks[nav.tab].at(-1)).toEqual({ name: 'vendor', params: { id: created.id } });
  });
});

describe('Dienstleister: Seite', () => {
  it('zeigt Kontaktzeilen als Links mit den Adressen der Auswertungen und lässt Leeres weg', async () => {
    const data = vendor({
      phone: '+49 000 0000001',
      zalo: '+84 000 0000002',
      email: 'saal@example.org',
      address: 'Musterweg 1',
      mapUrl: 'https://maps.example.org/saal',
    });
    const created = await store.create('vendor', data);
    render(VendorPage, { params: { id: created.id } });

    const hrefOf = (text: string) => screen.getByText(text).closest('a')?.getAttribute('href');
    expect(hrefOf('+49 000 0000001')).toBe(phoneLink(data.phone));
    expect(hrefOf('+84 000 0000002')).toBe(zaloLink(data.zalo));
    expect(hrefOf('saal@example.org')).toBe(mailLink(data.email));
    expect(hrefOf('Musterweg 1')).toBe(mapLink(data));
    expect(screen.getByText('Musterweg 1').closest('a')?.getAttribute('rel')).toContain('noopener');
  });

  it('sucht ohne Kartenlink die Adresse auf der Karte und zeigt ohne Kontakt keine Kontaktliste', async () => {
    const data = vendor({ address: 'Musterweg 1' });
    const withAddress = await store.create('vendor', data);
    const { unmount } = render(VendorPage, { params: { id: withAddress.id } });
    expect(screen.getByText('Musterweg 1').closest('a')?.getAttribute('href')).toBe(mapLink(data));
    expect(screen.queryByText('Telefon')).toBeNull();
    unmount();

    const bare = await store.create('vendor', vendor({ name: 'Leer' }));
    render(VendorPage, { params: { id: bare.id } });
    expect(screen.queryByRole('heading', { name: 'Kontakt' })).toBeNull();
  });

  it('legt ein Angebot mit zwei Vergleichswerten an; leere Zeilen entfallen, Texte sind gekürzt', async () => {
    const created = await store.create('vendor', vendor());
    await store.create('offer', offer(created.id, { title: 'Alt', values: [{ label: 'Plätze', value: '80' }] }));
    render(VendorPage, { params: { id: created.id } });
    await fireEvent.click(screen.getByRole('button', { name: 'Angebot hinzufügen' }));
    const form = within(sheet());
    const primary = form.getByRole('button', { name: 'Speichern' }) as HTMLButtonElement;
    expect(primary.disabled).toBe(true);

    await fireEvent.input(form.getByLabelText('Titel'), { target: { value: '  Paket Zwei ' } });
    await fireEvent.input(form.getByLabelText('Preis'), { target: { value: '1.500' } });
    await fireEvent.blur(form.getByLabelText('Preis'));
    expect(primary.disabled).toBe(false);

    for (let i = 0; i < 3; i += 1) await fireEvent.click(form.getByRole('button', { name: 'Vergleichswert hinzufügen' }));
    const labels = form.getAllByLabelText('Bezeichnung');
    const values = form.getAllByLabelText('Wert');
    expect(labels).toHaveLength(3);
    await fireEvent.input(labels[0]!, { target: { value: ' Preis pro Tisch ' } });
    await fireEvent.input(values[0]!, { target: { value: ' 450 € ' } });
    await fireEvent.input(labels[1]!, { target: { value: '   ' } });
    await fireEvent.input(values[1]!, { target: { value: 'ohne Bezeichnung' } });
    await fireEvent.input(labels[2]!, { target: { value: 'Kapazität' } });
    await fireEvent.input(values[2]!, { target: { value: '120' } });
    // Ein Wert ohne Bezeichnung wird nicht stillschweigend verworfen, sondern angemahnt.
    expect(primary.disabled).toBe(true);
    expect(form.getByText('Bitte ausfüllen')).toBeTruthy();
    await fireEvent.input(values[1]!, { target: { value: '' } });
    expect(primary.disabled).toBe(false);
    // Die nun ganz leere Zeile entfällt beim Speichern.
    await save();

    const stored = store.list('offer').find((entry) => entry.title === 'Paket Zwei');
    expect(stored).toMatchObject({
      vendorId: created.id,
      price: 150000,
      currency: 'EUR',
      values: [
        { label: 'Preis pro Tisch', value: '450 €' },
        { label: 'Kapazität', value: '120' },
      ],
    });
    expect(screen.getByText('Preis pro Tisch: 450 € · Kapazität: 120')).toBeTruthy();
  });

  it('schlägt bekannte Bezeichnungen vor und entfernt eine Zeile', async () => {
    const created = await store.create('vendor', vendor());
    await store.create('offer', offer(created.id, { values: [{ label: 'Plätze', value: '80' }] }));
    render(VendorPage, { params: { id: created.id } });
    await fireEvent.click(screen.getByRole('button', { name: 'Angebot hinzufügen' }));
    const form = within(sheet());
    await fireEvent.click(form.getByRole('button', { name: 'Vergleichswert hinzufügen' }));
    const input = form.getByLabelText('Bezeichnung');
    const list = document.getElementById(input.getAttribute('list')!)!;
    expect([...list.querySelectorAll('option')].map((option) => option.value)).toEqual(['Plätze']);
    await fireEvent.click(form.getByRole('button', { name: 'Vergleichswert entfernen' }));
    expect(form.queryByLabelText('Bezeichnung')).toBeNull();
  });

  it('zeigt Angebotspreise in beiden Währungen, ohne Kurs nur in der eigenen', async () => {
    const created = await store.create('vendor', vendor());
    await store.create('offer', offer(created.id, { price: 200000, currency: 'EUR' }));
    const { unmount } = render(VendorPage, { params: { id: created.id } });
    expect(screen.getByText(money(200000, 'EUR'))).toBeTruthy();
    expect(screen.queryByText(money(2000 * RATE, 'VND'))).toBeNull();
    unmount();

    await setRate();
    render(VendorPage, { params: { id: created.id } });
    expect(screen.getByText(money(200000, 'EUR'))).toBeTruthy();
    expect(screen.getByText(money(2000 * RATE, 'VND'))).toBeTruthy();
  });

  it('bearbeitet und löscht ein Angebot und geht zurück, wenn der Dienstleister gelöscht wird', async () => {
    const created = await store.create('vendor', vendor());
    const stored = await store.create('offer', offer(created.id));
    nav.stacks[nav.tab].push({ name: 'vendor', params: { id: created.id } });
    render(VendorPage, { params: { id: created.id } });

    await fireEvent.click(screen.getByText('Paket Eins'));
    await fireEvent.input(within(sheet()).getByLabelText('Titel'), { target: { value: 'Paket Neu' } });
    await save();
    expect(store.get('offer', stored.id)?.title).toBe('Paket Neu');

    vi.spyOn(window, 'confirm').mockReturnValue(true);
    await fireEvent.click(screen.getByText('Paket Neu'));
    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Löschen' }));
    await waitFor(() => expect(store.list('offer')).toHaveLength(0));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await fireEvent.click(screen.getByRole('button', { name: 'Bearbeiten' }));
    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Löschen' }));
    await waitFor(() => expect(store.list('vendor')).toHaveLength(0));
    await waitFor(() => expect(nav.stacks[nav.tab]).toHaveLength(0));
  });
});

describe('Dienstleister: Vergleich', () => {
  it('zeigt Angebote beider Dienstleister mit EUR und VND und richtet gleiche Werte in einer Zeile aus', async () => {
    await setRate();
    const category = await store.create('category', { name: 'Location', order: 1 });
    const one = await store.create('vendor', vendor({ name: 'Saal Süd', categoryId: category.id }));
    const two = await store.create('vendor', vendor({ name: 'Saal Nord', categoryId: category.id }));
    const idle = await store.create('vendor', vendor({ name: 'Saal Ost', categoryId: category.id }));
    await store.create('vendor', vendor({ name: 'Andere Kategorie' }));
    await store.create(
      'offer',
      offer(one.id, { title: 'Paket A', price: 200000, currency: 'EUR', values: [{ label: 'Plätze', value: '80' }] }),
    );
    await store.create(
      'offer',
      offer(two.id, {
        title: 'Paket B',
        price: 100000000,
        currency: 'VND',
        values: [
          { label: 'plätze', value: '120' },
          { label: 'Preis pro Tisch', value: '450' },
        ],
      }),
    );
    render(VendorComparePage, { params: { categoryId: category.id } });

    expect(screen.getByRole('heading', { name: 'Vergleich: Location' })).toBeTruthy();
    const table = screen.getByRole('table');
    const rows = within(table).getAllByRole('row');
    const cells = (row: HTMLElement) => within(row).getAllByRole('cell').map((cell) => norm(cell.textContent));

    // Spalten nach Dienstleister: Saal Nord vor Saal Süd.
    const header = within(rows[0]!).getAllByRole('columnheader').map((cell) => cell.textContent);
    expect(header[0]).toContain('Saal Nord');
    expect(header[0]).toContain('Paket B');
    expect(header[1]).toContain('Saal Süd');

    const byLabel = new Map(rows.slice(1).map((row) => [within(row).getByRole('rowheader').textContent, cells(row)]));
    expect(byLabel.get('Preis (EUR)')).toEqual([money(Math.round((100000000 * 100) / RATE), 'EUR'), money(200000, 'EUR')]);
    expect(byLabel.get('Preis (VND)')).toEqual([money(100000000, 'VND'), money(2000 * RATE, 'VND')]);
    // „Plätze“ und „plätze“ teilen eine Zeile (benannt nach dem ersten Auftreten); wo nichts steht, steht ein Strich.
    expect(byLabel.get('plätze')).toEqual(['120', '80']);
    expect(byLabel.get('Preis pro Tisch')).toEqual(['450', '–']);
    expect(rows).toHaveLength(1 + 4);

    expect(screen.getByRole('heading', { name: 'Ohne Angebot' })).toBeTruthy();
    expect(screen.getByText(idle.name)).toBeTruthy();
    expect(screen.queryByText('Andere Kategorie')).toBeNull();
  });

  it('zeigt ohne Kurs eine Preiszeile in der eigenen Währung und den Hinweis „Kurs fehlt“', async () => {
    const one = await store.create('vendor', vendor());
    await store.create('offer', offer(one.id, { price: 200000, currency: 'EUR' }));
    render(VendorComparePage, { params: { categoryId: '' } });
    expect(screen.getByRole('heading', { name: 'Vergleich: Ohne Kategorie' })).toBeTruthy();
    const rowheaders = within(screen.getByRole('table')).getAllByRole('rowheader').map((cell) => cell.textContent);
    expect(rowheaders).toEqual(['Preis']);
    expect(screen.getByText(money(200000, 'EUR'))).toBeTruthy();
    expect(screen.getByText('Kurs fehlt')).toBeTruthy();
  });

  it('zeigt ohne Angebote den Leerzustand', async () => {
    await store.create('vendor', vendor());
    render(VendorComparePage, { params: { categoryId: '' } });
    expect(screen.getByText('Noch keine Angebote in dieser Kategorie')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getByText('Saal Süd')).toBeTruthy();
  });
});

describe('Dienstleister: gleichzeitige Änderungen', () => {
  it('behält den Status, den das andere Gerät gesetzt hat, wenn hier nur das Telefon geändert wird', async () => {
    const created = await store.create('vendor', vendor({ name: 'Saal Süd' }));
    nav.stacks.vendors = [{ name: 'vendor', params: { id: created.id } }];
    render(VendorPage, { params: { id: created.id } });
    await fireEvent.click(screen.getByRole('button', { name: 'Bearbeiten' }));
    await store.applyRemote([{ ...created, status: 'booked', updatedAt: created.updatedAt + 1 }]);
    await fireEvent.input(within(sheet()).getByLabelText('Telefon'), { target: { value: '+84 000 0000009' } });
    await save();
    expect(store.get('vendor', created.id)).toMatchObject({ status: 'booked', phone: '+84 000 0000009' });
  });

  it('legt bei doppeltem Tippen auf „Speichern“ nur einen Dienstleister an', async () => {
    render(VendorsScreen);
    await fireEvent.click(screen.getByRole('button', { name: 'Dienstleister hinzufügen' }));
    await fireEvent.input(within(sheet()).getByLabelText('Name'), { target: { value: 'Saal Süd' } });
    const button = within(sheet()).getByRole('button', { name: 'Speichern' });
    button.click();
    button.click();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(store.list('vendor')).toHaveLength(1);
  });
});

describe('Dienstleister: Budgetposten', () => {
  it('zeigt bei nicht gebuchten Dienstleistern keinen Budgetbereich', async () => {
    const created = await store.create('vendor', vendor({ status: 'offer' }));
    // Auch ein bestehender verknüpfter Posten wird nur bei gebuchten Dienstleistern gezeigt.
    await store.create(
      'budgetItem',
      { title: 'Saal Süd', plan: 0, currency: 'EUR', note: '', vendorId: created.id },
      budgetIdForVendor(created.id),
    );
    render(VendorPage, { params: { id: created.id } });
    expect(screen.queryByRole('button', { name: 'Budgetposten anlegen' })).toBeNull();
    expect(screen.queryByText(/Budgetposten:/)).toBeNull();
  });

  it('legt über die Angebotswahl genau einen verknüpften Posten an', async () => {
    const category = await store.create('category', { name: 'Location', order: 1 });
    const created = await store.create('vendor', vendor({ status: 'booked', categoryId: category.id }));
    await store.create('offer', offer(created.id, { title: 'Paket A', price: 5000000, currency: 'VND' }));
    await store.create('offer', offer(created.id, { title: 'Paket B', price: 200000, currency: 'EUR' }));
    render(VendorPage, { params: { id: created.id } });

    await fireEvent.click(screen.getByRole('button', { name: 'Budgetposten anlegen' }));
    expect(store.list('budgetItem')).toHaveLength(0);
    const picker = within(sheet());
    expect(picker.getByText('Ohne Betrag')).toBeTruthy();
    await fireEvent.click(picker.getByText('Paket B'));

    await waitFor(() => expect(store.list('budgetItem')).toHaveLength(1));
    expect(store.list('budgetItem')[0]).toMatchObject({
      id: budgetIdForVendor(created.id),
      title: 'Saal Süd',
      categoryId: category.id,
      plan: 200000,
      currency: 'EUR',
      note: '',
      vendorId: created.id,
    });
    await waitFor(() => expect(screen.getByText('Budgetposten: Saal Süd')).toBeTruthy());
    expect(screen.queryByRole('button', { name: 'Budgetposten anlegen' })).toBeNull();
    expect(store.list('budgetItem')).toHaveLength(1);
  });

  it('legt ohne Angebote direkt an und mit „Ohne Betrag“ einen Posten mit Plan 0', async () => {
    const created = await store.create('vendor', vendor({ status: 'booked' }));
    render(VendorPage, { params: { id: created.id } });
    await fireEvent.click(screen.getByRole('button', { name: 'Budgetposten anlegen' }));
    await waitFor(() => expect(store.list('budgetItem')).toHaveLength(1));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(store.list('budgetItem')[0]).toMatchObject({ id: budgetIdForVendor(created.id), plan: 0, vendorId: created.id });
  });

  it('wählt „Ohne Betrag“ trotz vorhandener Angebote', async () => {
    const created = await store.create('vendor', vendor({ status: 'booked' }));
    await store.create('offer', offer(created.id));
    render(VendorPage, { params: { id: created.id } });
    await fireEvent.click(screen.getByRole('button', { name: 'Budgetposten anlegen' }));
    await fireEvent.click(within(sheet()).getByText('Ohne Betrag'));
    await waitFor(() => expect(store.list('budgetItem')).toHaveLength(1));
    expect(store.list('budgetItem')[0]?.plan).toBe(0);
  });

  it('legt bei doppeltem Tippen ohne Angebote nur einen Posten an', async () => {
    const created = await store.create('vendor', vendor({ status: 'booked' }));
    render(VendorPage, { params: { id: created.id } });
    const button = screen.getByRole('button', { name: 'Budgetposten anlegen' });
    // Beide Tipper kommen an, bevor die Oberfläche den Knopf entfernen kann.
    await Promise.all([fireEvent.click(button), fireEvent.click(button)]);
    await waitFor(() => expect(screen.getByText('Budgetposten: Saal Süd')).toBeTruthy());
    expect(store.list('budgetItem').map((item) => item.id)).toEqual([budgetIdForVendor(created.id)]);
  });

  it('legt bei doppeltem Tippen auf ein Angebot nur einen Posten an', async () => {
    const created = await store.create('vendor', vendor({ status: 'booked' }));
    await store.create('offer', offer(created.id, { title: 'Paket B', price: 200000 }));
    render(VendorPage, { params: { id: created.id } });
    await fireEvent.click(screen.getByRole('button', { name: 'Budgetposten anlegen' }));
    const row = within(sheet()).getByText('Paket B');
    await Promise.all([fireEvent.click(row), fireEvent.click(row)]);
    await waitFor(() => expect(screen.getByText('Budgetposten: Saal Süd')).toBeTruthy());
    expect(store.list('budgetItem').map((item) => item.id)).toEqual([budgetIdForVendor(created.id)]);
  });

  it('überschreibt keinen Posten, der inzwischen vom anderen Telefon angelegt wurde', async () => {
    const created = await store.create('vendor', vendor({ status: 'booked' }));
    await store.create('offer', offer(created.id, { title: 'Paket B', price: 200000 }));
    render(VendorPage, { params: { id: created.id } });
    await fireEvent.click(screen.getByRole('button', { name: 'Budgetposten anlegen' }));
    // Der andere Abgleich bringt den Posten, während die Auswahl noch offen ist.
    await store.create(
      'budgetItem',
      { title: 'Saal Süd', plan: 777, currency: 'VND', note: 'andere Seite', vendorId: created.id },
      budgetIdForVendor(created.id),
    );
    await fireEvent.click(within(sheet()).getByText('Paket B'));
    const items = store.list('budgetItem');
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ plan: 777, currency: 'VND', note: 'andere Seite' });
  });

  it('übernimmt keine gelöschte Kategorie in den Posten', async () => {
    const category = await store.create('category', { name: 'Location', order: 1 });
    const created = await store.create('vendor', vendor({ status: 'booked', categoryId: category.id }));
    await store.remove(category.id);
    render(VendorPage, { params: { id: created.id } });
    await fireEvent.click(screen.getByRole('button', { name: 'Budgetposten anlegen' }));
    await waitFor(() => expect(store.list('budgetItem')).toHaveLength(1));
    expect(store.list('budgetItem')[0]?.categoryId).toBeUndefined();
  });

  it('zeigt die Zahlungen des verknüpften Postens mit Summe in beiden Währungen', async () => {
    await setRate();
    const created = await store.create('vendor', vendor({ status: 'booked' }));
    const item = await store.create(
      'budgetItem',
      { title: 'Saal Süd', plan: 0, currency: 'EUR', note: '', vendorId: created.id },
      budgetIdForVendor(created.id),
    );
    await store.create('payment', {
      budgetItemId: item.id,
      amount: 50000,
      currency: 'EUR',
      date: '2026-03-01',
      kind: 'deposit',
      paidBy: 'a',
    });
    await store.create('payment', {
      budgetItemId: item.id,
      amount: 25000000,
      currency: 'VND',
      date: '2026-05-01',
      kind: 'rest',
      paidBy: 'b',
    });
    // Zahlung eines fremden Postens zählt hier nicht.
    await store.create('payment', {
      budgetItemId: 'budget:fremd',
      amount: 1,
      currency: 'EUR',
      date: '2026-05-01',
      kind: 'rest',
      paidBy: 'b',
    });
    render(VendorPage, { params: { id: created.id } });

    expect(screen.getByText('Budgetposten: Saal Süd')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Budgetposten anlegen' })).toBeNull();
    const rows = within(screen.getByRole('heading', { name: 'Zahlungen' }).closest('section')!).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(norm(rows[0]!.textContent)).toContain(money(50000, 'EUR'));
    expect(norm(rows[0]!.textContent)).toContain('Anzahlung');
    expect(norm(rows[1]!.textContent)).toContain(money(25000000, 'VND'));
    expect(norm(rows[1]!.textContent)).toContain('Rest');
    // 500 € + 25.000.000 ₫ bei Kurs 25.000 = 1.500 €
    expect(screen.getByText(money(150000, 'EUR'))).toBeTruthy();
    expect(screen.getByText(money(500 * RATE + 25000000, 'VND'))).toBeTruthy();
  });
});
