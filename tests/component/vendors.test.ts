import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { tick } from 'svelte';
import { store } from '../../src/lib/db/store.svelte';
import { clock } from '../../src/lib/clock.svelte';
import { formatDay, formatMoney } from '../../src/lib/i18n/format';
import { applyLocale, t, tn } from '../../src/lib/i18n/index.svelte';
import { addDays } from '../../src/lib/model/dates';
import { headcount } from '../../src/lib/model/headcount';
import { openPayments } from '../../src/lib/model/instalments';
import { budgetIdForVendor, ESTIMATE_ID, WEDDING_ID } from '../../src/lib/model/ids';
import { mailLink, mapLink, phoneLink, zaloLink } from '../../src/lib/model/selectors';
import { contextOf } from '../../src/screens/search/context';
import type { DataOf } from '../../src/lib/model/types';
import { nav } from '../../src/lib/ui/nav.svelte';
import { dismissToast, toast } from '../../src/lib/ui/toast.svelte';
import VendorComparePage from '../../src/screens/vendors/VendorComparePage.svelte';
import VendorPage from '../../src/screens/vendors/VendorPage.svelte';
import VendorsScreen from '../../src/screens/vendors/VendorsScreen.svelte';
import VendorSheet from '../../src/screens/vendors/VendorSheet.svelte';

process.env.TZ = 'Europe/Berlin';
const TODAY = '2026-12-22';

// Formatierte Beträge enthalten geschützte Leerzeichen; die Testbibliothek normalisiert sie.
const money = (minor: number, currency: 'EUR' | 'VND') => formatMoney(minor, currency).replace(/\s+/g, ' ');
const norm = (text: string | null) => (text ?? '').replace(/\s+/g, ' ').trim();

let n = 0;
const RATE = 25000;

beforeEach(async () => {
  // Zahlungen zählen erst ab ihrem Tag: Ohne feste Uhr hinge „bezahlt“ vom Datum des Laufs ab.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${TODAY}T09:00:00`) });
  clock.today = TODAY;
  n += 1;
  await store.init({ dbName: `vendors-${n}` });
});

afterEach(() => {
  vi.useRealTimers();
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

/** Der Hinweis am unteren Rand gehört zur App-Hülle; hier zählt, was er sagt und auslöst. */
function tapToast(label: string): void {
  expect(toast.current?.actionLabel).toBe(label);
  toast.current!.action!();
}

const lastPage = () => nav.stacks[nav.tab].at(-1);
const station = (name: string) => screen.getByRole('button', { name });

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

  it('führt im Leerzustand über einen offenen Bereich zum ersten Eintrag', async () => {
    const music = await store.create('category', { name: '', tpl: 'music', order: 1 });
    await store.create('category', { name: '', tpl: 'other', order: 2 });
    render(VendorsScreen);
    const areas = within(screen.getByRole('group', { name: 'Noch offen' })).getAllByRole('button');
    expect(areas.map((button) => norm(button.textContent))).toEqual(['Musik und Unterhaltung']);
    await fireEvent.click(areas[0]!);
    await fireEvent.input(within(sheet()).getByLabelText('Name'), { target: { value: 'Kapelle Eins' } });
    await save();
    expect(store.list('vendor')[0]).toMatchObject({ name: 'Kapelle Eins', categoryId: music.id, status: 'idea' });
  });

  it('gruppiert nach Kategorie, dann ohne Kategorie, mit Status, Sternen und Stand des Bereichs', async () => {
    const first = await store.create('category', { name: 'Location', order: 1 });
    const second = await store.create('category', { name: 'Foto', order: 2 });
    await store.create('vendor', vendor({ name: 'Foto Eins', categoryId: second.id, status: 'booked', rating: 4 }));
    await store.create('vendor', vendor({ name: 'Saal Süd', categoryId: first.id }));
    await store.create('vendor', vendor({ name: 'Ohne Zuordnung', status: 'offer' }));
    render(VendorsScreen);

    const headings = screen.getAllByRole('heading', { level: 2 });
    expect(headings.map((heading) => heading.textContent)).toEqual(['Location', 'Foto', 'Ohne Kategorie']);
    const states = headings.map((heading) => norm(heading.nextElementSibling!.textContent));
    expect(states).toEqual(['noch niemand angefragt', 'gebucht', '1 Angebot']);

    const photoRow = screen.getByText('Foto Eins').closest('li')!;
    // Vier volle Sterne und ein Umriss.
    const stars = within(photoRow).getByRole('img', { name: 'Bewertung 4 von 5' });
    expect(stars.querySelectorAll('span')).toHaveLength(5);
    expect(stars.querySelectorAll('.rest')).toHaveLength(1);
    expect(within(photoRow).getByText('Gebucht')).toBeTruthy();
  });

  it('zeigt Abgesagte erst auf Wunsch, gedämpft und am Ende', async () => {
    const category = await store.create('category', { name: 'Location', order: 1 });
    await store.create('vendor', vendor({ name: 'Saal Süd' }));
    const gone = await store.create('vendor', vendor({ name: 'Saal Weg', status: 'cancelled', categoryId: category.id }));
    render(VendorsScreen);
    expect(screen.queryByText('Saal Weg')).toBeNull();
    const toggle = screen.getByRole('button', { name: '1 abgesagten Dienstleister anzeigen' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    await fireEvent.click(toggle);
    const name = screen.getByText('Saal Weg');
    expect(name.classList.contains('muted')).toBe(true);
    expect(within(name.closest('li')!).getByText('Location')).toBeTruthy();
    await fireEvent.click(name);
    expect(lastPage()).toEqual({ name: 'vendor', params: { id: gone.id } });
    await fireEvent.click(screen.getByRole('button', { name: 'Abgesagte ausblenden' }));
    expect(screen.queryByText('Saal Weg')).toBeNull();
  });

  it('nennt gebuchte Bereiche im Kopf und bietet die übrigen als „Noch offen“ an', async () => {
    const venue = await store.create('category', { name: '', tpl: 'venue', order: 1 });
    await store.create('category', { name: '', tpl: 'music', order: 2 });
    await store.create('category', { name: '', tpl: 'travel', order: 3 });
    await store.create('vendor', vendor({ status: 'booked', categoryId: venue.id }));
    render(VendorsScreen);
    expect(norm(screen.getByText('von 2 Bereichen gebucht').parentElement!.textContent)).toBe('1 von 2 Bereichen gebucht');
    const open = within(screen.getByRole('group', { name: 'Noch offen' }));
    expect(open.getAllByRole('button').map((button) => norm(button.textContent))).toEqual(['Musik und Unterhaltung']);
  });

  it('filtert über die Stationen; erneutes Tippen hebt den Filter auf', async () => {
    await store.create('vendor', vendor({ name: 'Eins', status: 'idea' }));
    await store.create('vendor', vendor({ name: 'Zwei', status: 'idea' }));
    const three = await store.create('vendor', vendor({ name: 'Drei', status: 'booked' }));
    await store.create('vendor', vendor({ name: 'Vier', status: 'cancelled' }));
    render(VendorsScreen);
    expect((station('Angefragt: 0') as HTMLButtonElement).disabled).toBe(true);
    expect(station('Idee: 2').getAttribute('aria-pressed')).toBe('false');

    await fireEvent.click(station('Gebucht: 1'));
    expect(station('Gebucht: 1').getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByText('Eins')).toBeNull();
    expect(screen.getByText('Drei')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /abgesagt/ })).toBeNull();
    await fireEvent.click(station('Gebucht: 1'));
    expect(screen.getByText('Eins')).toBeTruthy();

    // Leert das andere Telefon die gewählte Station, steht wieder die ganze Liste da.
    await fireEvent.click(station('Gebucht: 1'));
    await store.update('vendor', three.id, { status: 'requested' });
    await waitFor(() => expect(screen.getByText('Eins')).toBeTruthy());
  });

  it('zeigt das günstigste Angebot über die Währungen hinweg, ohne Kurs nur Vergleichbares', async () => {
    const created = await store.create('vendor', vendor());
    await store.create('offer', offer(created.id, { price: 200000, currency: 'EUR' }));
    await store.create('offer', offer(created.id, { price: 25000000, currency: 'VND' }));
    const { unmount } = render(VendorsScreen);
    const row = () => screen.getByText('Saal Süd').closest('li')!;
    expect(within(row()).getByText('2 Angebote')).toBeTruthy();
    unmount();

    await setRate();
    render(VendorsScreen);
    expect(within(row()).getByText(`ab ${money(100000, 'EUR')}`)).toBeTruthy();
    expect(within(row()).getByText(money(25000000, 'VND'))).toBeTruthy();
  });

  it('sortiert in der Liste wie im Vergleich', async () => {
    const category = await store.create('category', { name: 'Location', order: 1 });
    for (const name of ['Saal 10', 'Saal 2', 'Saal 1', 'saal b', 'Saal A']) {
      await store.create('vendor', vendor({ name, categoryId: category.id }));
    }
    const list = render(VendorsScreen);
    const listed = [...list.container.querySelectorAll('li .name')].map((element) => element.textContent);
    expect(listed).toHaveLength(5);
    list.unmount();
    // Der Vergleich zeigt jeden Dienstleister mit Angebot in seiner Reihenfolge der Spalten.
    for (const entry of store.list('vendor')) await store.create('offer', offer(entry.id));
    const compare = render(VendorComparePage, { params: { categoryId: category.id } });
    const columns = [...compare.container.querySelectorAll('th .vendor')].map((element) => element.textContent);
    expect(columns).toEqual(listed);
  });

  it('stellt nach oben, wer am weitesten ist, und nimmt neben dem Gebuchten die übrigen Preise zurück', async () => {
    const category = await store.create('category', { name: 'Location', order: 1 });
    const other = await store.create('category', { name: 'Foto', order: 2 });
    for (const [name, status, priced] of [
      ['Saal A', 'idea', false],
      ['Saal B', 'offer', true],
      ['Saal C', 'booked', true],
      ['Saal D', 'requested', false],
      // Gespeichert „Idee“, mit Angebot: steht wie jemand mit „Angebot“.
      ['Saal E', 'idea', true],
    ] as const) {
      const entry = await store.create('vendor', vendor({ name, status, categoryId: category.id }));
      if (priced) await store.create('offer', offer(entry.id));
    }
    const photo = await store.create('vendor', vendor({ name: 'Foto Eins', status: 'offer', categoryId: other.id }));
    await store.create('offer', offer(photo.id));
    render(VendorsScreen);
    const row = (name: string) => screen.getByText(name).closest('li')!;
    expect([...document.querySelectorAll('li .name')].map((element) => element.textContent)).toEqual([
      'Saal C',
      'Saal B',
      'Saal E',
      'Saal D',
      'Saal A',
      'Foto Eins',
    ]);
    const quiet = (name: string) => row(name).querySelector('.price')!.classList.contains('quiet');
    expect(['Saal B', 'Saal C', 'Saal E', 'Foto Eins'].map(quiet)).toEqual([true, false, true, false]);
  });

  it('zeigt mit einem Angebot in Zeile, Stationen, Filter, Bereich und Suche „Angebot“', async () => {
    const category = await store.create('category', { name: 'Location', order: 1 });
    const priced = await store.create('vendor', vendor({ name: 'Saal Eins', status: 'requested', categoryId: category.id }));
    await store.create('vendor', vendor({ name: 'Saal Zwei', status: 'requested', categoryId: category.id }));
    await store.create('offer', offer(priced.id));
    render(VendorsScreen);
    const row = screen.getByText('Saal Eins').closest('li')!;
    expect(within(row).getByText('Angebot')).toBeTruthy();
    expect(norm(screen.getByRole('heading', { name: 'Location' }).nextElementSibling!.textContent)).toBe('1 Angebot');
    expect(station('Angefragt: 1')).toBeTruthy();
    await fireEvent.click(station('Angebot: 1'));
    expect(screen.getByText('Saal Eins')).toBeTruthy();
    expect(screen.queryByText('Saal Zwei')).toBeNull();
    expect(contextOf({ kind: 'vendor', id: priced.id } as Parameters<typeof contextOf>[0])).toContain('Angebot');
    expect(store.get('vendor', priced.id)?.status).toBe('requested');
  });

  it('bietet den Vergleich ab zwei Dienstleistern mit Angebot an, auch „ohne Kategorie“', async () => {
    const category = await store.create('category', { name: 'Location', order: 1 });
    const one = await store.create('vendor', vendor({ name: 'Eins', categoryId: category.id }));
    const two = await store.create('vendor', vendor({ name: 'Zwei', categoryId: category.id }));
    const three = await store.create('vendor', vendor({ name: 'Drei' }));
    const four = await store.create('vendor', vendor({ name: 'Vier' }));
    await store.create('offer', offer(one.id));
    await store.create('offer', offer(one.id));
    render(VendorsScreen);
    expect(screen.queryByRole('button', { name: 'Angebote vergleichen' })).toBeNull();
    for (const entry of [two, three, four]) await store.create('offer', offer(entry.id));
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Angebote vergleichen' })).toHaveLength(2));
    const buttons = screen.getAllByRole('button', { name: 'Angebote vergleichen' });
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
  it('zeigt Kontaktknöpfe mit den Adressen der Auswertungen und die Angaben zum Nachlesen', async () => {
    const data = vendor({
      phone: '+49 000 0000001',
      zalo: '+84 000 0000002',
      email: 'saal@example.org',
      address: 'Musterweg 1',
      mapUrl: 'https://maps.example.org/saal',
    });
    const created = await store.create('vendor', data);
    render(VendorPage, { params: { id: created.id } });

    const hrefOf = (name: string) => screen.getByRole('link', { name }).getAttribute('href');
    expect(hrefOf('Anrufen')).toBe(phoneLink(data.phone));
    expect(hrefOf('Zalo')).toBe(zaloLink(data.zalo));
    expect(hrefOf('E-Mail')).toBe(mailLink(data.email));
    expect(hrefOf('Karte')).toBe(mapLink(data));
    for (const link of screen.getAllByRole('link')) {
      expect(link.getAttribute('target')).toBe('_blank');
      expect(link.getAttribute('rel')).toContain('noopener');
    }
    for (const value of [data.phone, data.zalo, data.email, data.address]) expect(screen.getByText(value)).toBeTruthy();
  });

  it('sucht ohne Kartenlink die Adresse auf der Karte und lässt Leeres weg', async () => {
    const data = vendor({ address: 'Musterweg 1' });
    const withAddress = await store.create('vendor', data);
    const { unmount } = render(VendorPage, { params: { id: withAddress.id } });
    expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([mapLink(data)]);
    expect(screen.queryByText('Telefon')).toBeNull();
    unmount();

    const bare = await store.create('vendor', vendor({ name: 'Leer' }));
    render(VendorPage, { params: { id: bare.id } });
    expect(screen.queryByRole('heading', { name: 'Kontakt' })).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('ändert den Status durch Antippen der Schritte; abgesagt wird über einen leisen Knopf darunter', async () => {
    const created = await store.create('vendor', vendor());
    render(VendorPage, { params: { id: created.id } });
    const steps = within(screen.getByRole('radiogroup', { name: 'Status' }));
    const checked = () => steps.getAllByRole('radio').filter((step) => step.getAttribute('aria-checked') === 'true');
    expect(checked().map((step) => norm(step.textContent))).toEqual(['Idee']);
    await fireEvent.click(steps.getByRole('radio', { name: 'Angebot' }));
    await waitFor(() => expect(checked().map((step) => norm(step.textContent))).toEqual(['Angebot']));
    expect(store.get('vendor', created.id)?.status).toBe('offer');
    // Solange nicht abgesagt ist, steht das Wort „Abgesagt“ nirgends: Es läse sich als Stand.
    expect(steps.getAllByRole('radio')).toHaveLength(4);
    expect(screen.queryByText('Abgesagt')).toBeNull();
    await fireEvent.click(screen.getByRole('button', { name: 'Als abgesagt markieren' }));
    await waitFor(() => expect(screen.getByText('Abgesagt').tagName).toBe('P'));
    expect(checked()).toEqual([]);
    expect(screen.queryByRole('button', { name: 'Als abgesagt markieren' })).toBeNull();
    expect(store.get('vendor', created.id)?.status).toBe('cancelled');
    expect(toast.current).toBeUndefined();
    // Zurück geht es über ein Siegel.
    await fireEvent.click(steps.getByRole('radio', { name: 'Idee' }));
    await waitFor(() => expect(screen.queryByText('Abgesagt')).toBeNull());
  });

  it('bietet „Als gebucht eintragen“ an, sobald es etwas zu buchen gibt', async () => {
    const created = await store.create('vendor', vendor({ status: 'requested' }));
    render(VendorPage, { params: { id: created.id } });
    const book = () => screen.queryByRole('button', { name: 'Als gebucht eintragen' });
    expect(book()).toBeNull();
    for (const status of ['idea', 'cancelled', 'booked'] as const) {
      await store.update('vendor', created.id, { status });
      expect(book()).toBeNull();
    }
    // Ein Angebot genügt, auch wenn der Status noch zurückliegt.
    await store.update('vendor', created.id, { status: 'idea' });
    await store.create('offer', offer(created.id));
    await waitFor(() => expect(book()).toBeTruthy());
    await fireEvent.click(book()!);
    await waitFor(() => expect(toast.current?.text).toBe('Gebucht'));
    expect(store.get('vendor', created.id)?.status).toBe('booked');
    expect(book()).toBeNull();
  });

  it('nennt, wer im selben Bereich schon gebucht ist', async () => {
    const category = await store.create('category', { name: 'Location', order: 1 });
    const booked = await store.create('vendor', vendor({ name: 'Saal Süd', status: 'booked', categoryId: category.id }));
    const other = await store.create('vendor', vendor({ name: 'Saal am See', status: 'offer', categoryId: category.id }));
    const loose = await store.create('vendor', vendor({ name: 'Ohne Bereich', status: 'offer' }));
    for (const id of [booked.id, loose.id]) {
      const page = render(VendorPage, { params: { id } });
      expect(screen.queryByText(/Schon gebucht/)).toBeNull();
      page.unmount();
    }
    render(VendorPage, { params: { id: other.id } });
    expect(screen.getByText('Schon gebucht: Saal Süd')).toBeTruthy();
  });

  const addOffer = async (): Promise<void> => {
    await fireEvent.click(screen.getByRole('button', { name: 'Angebot hinzufügen' }));
    await fireEvent.input(within(sheet()).getByLabelText('Titel'), { target: { value: 'Paket Eins' } });
    await fireEvent.input(within(sheet()).getByLabelText('Preis'), { target: { value: '100' } });
    await save();
  };
  const steps = () => within(screen.getByRole('radiogroup', { name: 'Status' }));
  const checkedStep = () =>
    steps()
      .getAllByRole('radio')
      .filter((step) => step.getAttribute('aria-checked') === 'true')
      .map((step) => norm(step.textContent));

  it('zeigt mit dem ersten Angebot statt „Idee“ und „Angefragt“ „Angebot“, ohne den Dienstleister zu schreiben', async () => {
    const shown = {
      idea: 'Angebot',
      requested: 'Angebot',
      offer: 'Angebot',
      booked: 'Gebucht',
      cancelled: undefined,
    } as const;
    for (const [status, after] of Object.entries(shown) as [keyof typeof shown, string | undefined][]) {
      const created = await store.create('vendor', vendor({ status }));
      const page = render(VendorPage, { params: { id: created.id } });
      await addOffer();
      expect(checkedStep(), status).toEqual(after ? [after] : []);
      // Unverändert samt Zeitstempel: Ein Schreiben ersetzte beim Abgleich den ganzen Datensatz.
      expect(store.get('vendor', created.id), status).toEqual(created);
      page.unmount();
    }
  });

  it('lässt nach einem neuen Angebot „Gebucht“ und die Nummer vom anderen Telefon gelten', async () => {
    const created = await store.create('vendor', vendor({ status: 'requested' }));
    render(VendorPage, { params: { id: created.id } });
    await addOffer();
    // Die Änderung des anderen Telefons ist älter als das Angebot, kommt aber erst jetzt an.
    await store.applyRemote([{ ...created, status: 'booked', phone: '+84 000 0000009', updatedAt: created.updatedAt + 1 }]);
    expect(store.get('vendor', created.id)).toMatchObject({ status: 'booked', phone: '+84 000 0000009' });
    await waitFor(() => expect(checkedStep()).toEqual(['Gebucht']));
  });

  it('gilt nach dem Löschen des Angebots wieder als „Idee“', async () => {
    const category = await store.create('category', { name: 'Location', order: 1 });
    const created = await store.create('vendor', vendor({ categoryId: category.id }));
    const page = render(VendorPage, { params: { id: created.id } });
    await addOffer();
    await fireEvent.click(screen.getByText('Paket Eins'));
    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Löschen' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(checkedStep()).toEqual(['Idee']));
    expect(screen.queryByRole('button', { name: 'Als gebucht eintragen' })).toBeNull();
    page.unmount();
    render(VendorsScreen);
    expect(norm(screen.getByRole('heading', { name: 'Location' }).nextElementSibling!.textContent)).toBe(
      'noch niemand angefragt',
    );
  });

  it('sperrt mit einem Angebot die früheren Stationen, sagt beim Tipp warum und schreibt dabei nichts', async () => {
    dismissToast();
    const created = await store.create('vendor', vendor({ status: 'requested' }));
    render(VendorPage, { params: { id: created.id } });
    const step = (name: string) => steps().getByRole('radio', { name });
    const locked = (...names: string[]) => names.map((name) => step(name).getAttribute('aria-disabled') === 'true');
    expect(locked('Idee', 'Angefragt')).toEqual([false, false]);
    await store.create('offer', offer(created.id));
    await waitFor(() => expect(locked('Idee', 'Angefragt')).toEqual([true, true]));
    expect(locked('Angebot', 'Gebucht')).toEqual([false, false]);
    // Der Grund steht nicht dauerhaft da, erst ein Tipp auf eine gesperrte Station nennt ihn.
    expect(screen.queryByText(t('vendors.path.offered'))).toBeNull();
    expect(toast.current).toBeUndefined();
    for (const name of ['Idee', 'Angefragt']) {
      dismissToast();
      await fireEvent.click(step(name));
      expect(toast.current?.text, name).toBe(t('vendors.path.offered'));
      expect(store.get('vendor', created.id), name).toEqual(created);
    }
    await fireEvent.click(step('Angebot'));
    expect(store.get('vendor', created.id)).toEqual(created);
    // Von „Abgesagt“ führt „Angebot“ zurück.
    await fireEvent.click(screen.getByRole('button', { name: 'Als abgesagt markieren' }));
    await waitFor(() => expect(checkedStep()).toEqual([]));
    await fireEvent.click(step('Angebot'));
    await waitFor(() => expect(checkedStep()).toEqual(['Angebot']));
  });

  it('nennt auch im Formular „Angebot“ und speichert die bloß abgeleitete Stufe nicht mit', async () => {
    const created = await store.create('vendor', vendor({ status: 'requested' }));
    await store.create('offer', offer(created.id));
    render(VendorSheet, { vendorId: created.id, onclose: () => undefined });
    const select = within(sheet()).getByLabelText('Status') as HTMLSelectElement;
    expect(select.value).toBe('offer');
    expect([...select.options].map((option) => option.value)).toEqual(['offer', 'booked', 'cancelled']);
    await fireEvent.input(within(sheet()).getByLabelText('Telefon'), { target: { value: '+84 000 0000009' } });
    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(store.get('vendor', created.id)?.phone).toBe('+84 000 0000009'));
    expect(store.get('vendor', created.id)?.status).toBe('requested');
  });

  it('ändert den Status nicht, wenn ein bestehendes Angebot bearbeitet wird', async () => {
    const created = await store.create('vendor', vendor({ status: 'requested' }));
    await store.create('offer', offer(created.id));
    render(VendorPage, { params: { id: created.id } });
    await fireEvent.click(screen.getByText('Paket Eins'));
    await fireEvent.input(within(sheet()).getByLabelText('Titel'), { target: { value: 'Paket Neu' } });
    await save();
    expect(store.get('vendor', created.id)?.status).toBe('requested');
  });

  it('trägt einen Termin mit dem Namen als Ort ein und zeigt nur kommende Termine an diesem Ort', async () => {
    const created = await store.create('vendor', vendor({ name: 'Saal Süd' }));
    const event = { place: 'Saal Süd', dress: '', note: '' };
    const past = addDays(clock.today, -1);
    const later = addDays(clock.today, 20);
    await store.create('event', { ...event, title: 'Vorbei', on: { date: past }, appointment: true });
    await store.create('event', { ...event, title: 'Trauung', on: { date: later } });
    await store.create('event', { ...event, title: 'Woanders', place: 'Saal Nord', on: { date: later }, appointment: true });
    // Groß/Klein, Tonzeichen und Leerraum am Rand trennen den Ort nicht vom Namen.
    await store.create('event', { ...event, title: 'Probeessen', place: ' saal sud ', on: { date: later }, start: '18:00', appointment: true });
    render(VendorPage, { params: { id: created.id } });
    const section = () => within(screen.getByRole('heading', { name: 'Termine' }).closest('section')!);
    const rows = () => section().queryAllByRole('listitem').map((row) => norm(row.textContent));
    expect(rows()).toEqual([`Probeessen ${formatDay(later)}\u00a0· 18:00`].map(norm));

    await fireEvent.click(section().getByRole('button', { name: 'Termin eintragen' }));
    const form = within(sheet());
    expect((form.getByLabelText('Ort') as HTMLInputElement).value).toBe('Saal Süd');
    await fireEvent.input(form.getByLabelText('Titel'), { target: { value: 'Besichtigung' } });
    const soon = addDays(clock.today, 3);
    await fireEvent.input(form.getByLabelText('Datum'), { target: { value: soon } });
    await save();
    expect(store.list('event').find((entry) => entry.title === 'Besichtigung')).toMatchObject({
      appointment: true,
      place: 'Saal Süd',
      on: { date: soon },
    });
    expect(rows()).toHaveLength(2);
    expect(rows()[0]).toContain('Besichtigung');

    await fireEvent.click(section().getByText('Probeessen'));
    expect(within(sheet()).getByRole('heading', { name: 'Termin bearbeiten' })).toBeTruthy();
  });

  const appointmentRows = () =>
    within(screen.getByRole('heading', { name: 'Termine' }).closest('section')!)
      .queryAllByRole('listitem')
      .map((row) => norm(row.textContent));
  const fillAppointment = async (title: string, inDays: number): Promise<void> => {
    await fireEvent.input(within(sheet()).getByLabelText('Titel'), { target: { value: title } });
    await fireEvent.input(within(sheet()).getByLabelText('Datum'), { target: { value: addDays(clock.today, inDays) } });
  };

  it('behält Termine, die hier angelegt wurden, auch mit anderem Treffpunkt und über „Speichern und weitere“', async () => {
    const created = await store.create('vendor', vendor({ name: 'Studio Eins' }));
    const namesake = await store.create('vendor', vendor({ name: 'Studio Eins' }));
    const page = render(VendorPage, { params: { id: created.id } });
    await fireEvent.click(screen.getByRole('button', { name: 'Termin eintragen' }));
    await fillAppointment('Vorgespräch', 3);
    await fireEvent.input(within(sheet()).getByLabelText('Ort'), { target: { value: 'Café Zwei' } });
    await fireEvent.click(within(sheet()).getByRole('button', { name: /Speichern und/ }));
    await waitFor(() => expect((within(sheet()).getByLabelText('Titel') as HTMLInputElement).value).toBe(''));
    // Das Blatt bleibt für diesen Dienstleister offen, also steht sein Name wieder als Ort da.
    expect((within(sheet()).getByLabelText('Ort') as HTMLInputElement).value).toBe('Studio Eins');
    await fillAppointment('Anprobe', 5);
    await save();
    expect(appointmentRows()).toHaveLength(2);
    expect(appointmentRows()[0]).toContain('Vorgespräch');
    expect(appointmentRows()[1]).toContain('Anprobe');
    expect(store.list('event').map((entry) => [entry.vendorId, entry.place]).sort()).toEqual(
      [
        [created.id, 'Café Zwei'],
        [created.id, 'Studio Eins'],
      ].sort(),
    );
    page.unmount();
    // Der gleichnamige Eintrag bekommt sie trotz gleichem Ort nicht.
    render(VendorPage, { params: { id: namesake.id } });
    expect(appointmentRows()).toEqual([]);
    // Wird der doppelte Eintrag gelöscht, zählt wieder der Ort: Der Termin ginge sonst für die Seite verloren.
    await store.remove(created.id);
    await waitFor(() => expect(appointmentRows()).toHaveLength(1));
    expect(appointmentRows()[0]).toContain('Anprobe');
  });

  const event = (title: string, place: string) => ({
    title,
    place,
    on: { date: addDays(clock.today, 10) },
    dress: '',
    note: '',
  });
  const rename = async (name: string): Promise<void> => {
    await fireEvent.click(screen.getByRole('button', { name: 'Bearbeiten' }));
    await fireEvent.input(within(sheet()).getByLabelText('Name'), { target: { value: name } });
    await save();
  };

  it('zieht beim Umbenennen den Ort an Terminen und Programmpunkten nach', async () => {
    const created = await store.create('vendor', vendor({ name: 'Saal Süd' }));
    const meeting = await store.create('event', { ...event('Probeessen', ' saal sud '), appointment: true });
    const feast = await store.create('event', event('Feier', 'Saal Süd'));
    const elsewhere = await store.create('event', event('Trauung', 'Saal Nord'));
    render(VendorPage, { params: { id: created.id } });
    await rename('Saal Süd Hội An');
    await waitFor(() => expect(store.get('event', feast.id)?.place).toBe('Saal Süd Hội An'));
    expect(store.get('event', meeting.id)?.place).toBe('Saal Süd Hội An');
    expect(store.get('event', elsewhere.id)).toEqual(elsewhere);
    expect(appointmentRows()).toHaveLength(1);
  });

  it('schreibt beim bloß anders geschriebenen Namen keine Orte', async () => {
    const created = await store.create('vendor', vendor({ name: 'Saal Sud' }));
    const feast = await store.create('event', event('Feier', 'Saal Sud'));
    render(VendorPage, { params: { id: created.id } });
    await rename('SAAL Süd');
    expect(store.get('vendor', created.id)?.name).toBe('SAAL Süd');
    expect(store.get('event', feast.id)).toEqual(feast);
  });

  it('lässt die Orte, wenn ein anderer Dienstleister den alten Namen weiter trägt', async () => {
    const created = await store.create('vendor', vendor({ name: 'Hotel Muster' }));
    await store.create('vendor', vendor({ name: 'Hotel Muster' }));
    const feast = await store.create('event', event('Feier', 'Hotel Muster'));
    render(VendorPage, { params: { id: created.id } });
    await rename('Hotel Beispiel');
    expect(store.get('vendor', created.id)?.name).toBe('Hotel Beispiel');
    expect(store.get('event', feast.id)).toEqual(feast);
  });

  it('benennt das günstigste von mehreren Angeboten', async () => {
    const created = await store.create('vendor', vendor());
    await store.create('offer', offer(created.id, { title: 'Paket A', price: 200000 }));
    const { unmount } = render(VendorPage, { params: { id: created.id } });
    expect(screen.queryByText('Günstigster Preis')).toBeNull();
    unmount();
    await store.create('offer', offer(created.id, { title: 'Paket B', price: 150000 }));
    render(VendorPage, { params: { id: created.id } });
    expect(screen.getByText('Günstigster Preis').closest('li')!.textContent).toContain('Paket B');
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
    const facts = [...screen.getByText('Paket Zwei').closest('li')!.querySelectorAll('.fact')];
    expect(facts.map((fact) => [...fact.children].map((part) => norm(part.textContent)))).toEqual([
      ['Preis pro Tisch', '450 €'],
      ['Kapazität', '120'],
    ]);
  });

  const guestsOf = (persons: number) =>
    store.create('guest', {
      name: 'Gast Eins',
      side: 'both',
      household: '',
      status: 'open',
      companions: persons - 1,
      note: '',
      fromGermany: false,
    });

  /** Öffnet das Formular eines neuen Angebots, mit Titel und Preis in Đồng. */
  async function newOfferInDong(price: string): Promise<void> {
    await fireEvent.click(screen.getByRole('button', { name: 'Angebot hinzufügen' }));
    await fireEvent.input(within(sheet()).getByLabelText('Titel'), { target: { value: 'Paket Saal' } });
    await fireEvent.input(within(sheet()).getByLabelText('Preis'), { target: { value: price } });
    await fireEvent.click(within(sheet()).getByRole('radio', { name: 'VND' }));
  }
  const type = (label: string, value: string) =>
    fireEvent.input(within(sheet()).getByLabelText(label), { target: { value } });
  const basis = (name: 'gesamt' | 'je Person' | 'je Tisch') =>
    fireEvent.click(within(sheet()).getByRole('radio', { name }));
  const more = () => fireEvent.click(within(sheet()).getByRole('button', { name: 'Mindestzahl, Service und Steuer' }));
  const saveButton = () => within(sheet()).getByRole('button', { name: 'Speichern' }) as HTMLButtonElement;
  const preview = () => norm(sheet().querySelector('.pricing .result')?.textContent ?? null);
  const previewLines = () => [...sheet().querySelectorAll('.pricing dl > div')].map((row) => norm(row.textContent));

  it('rechnet im Formular den Endpreis für die eigene Gästezahl vor und speichert die Preisform', async () => {
    await guestsOf(52);
    const created = await store.create('vendor', vendor());
    render(VendorPage, { params: { id: created.id } });
    await newOfferInDong('4500000');
    // Ein Gesamtpreis ohne Zuschläge ist schon der Endpreis: Es gibt nichts vorzurechnen.
    expect(sheet().querySelector('.pricing .result')).toBeNull();

    // 52 Personen sind 6 Tische zu zehn Plätzen.
    await basis('je Tisch');
    await waitFor(() => expect(preview()).toContain(`6 Tische × ${money(4_500_000, 'VND')} = ${money(27_000_000, 'VND')}`));

    await more();
    await type('Einmalig dazu (VND)', '2000000');
    await type('Service in %', '5');
    await type('Steuer in %', '10');
    // (27.000.000 + 2.000.000) × 1,05 = 30.450.000, darauf 10 % Steuer = 33.495.000.
    await waitFor(() =>
      expect(previewLines()).toEqual([
        `einmalig dazu+ ${money(2_000_000, 'VND')}`,
        `5 % Service+ ${money(1_450_000, 'VND')}`,
        `10 % Steuer+ ${money(3_045_000, 'VND')}`,
        `Endpreis${money(33_495_000, 'VND')}`,
      ]),
    );
    expect(preview()).not.toContain('Die Mindestzahl gilt');

    // Acht Tische werden mindestens berechnet: (36.000.000 + 2.000.000) × 1,155 = 43.890.000.
    await type('Mindestens berechnete Tische', '8');
    await waitFor(() => expect(previewLines().at(-1)).toBe(`Endpreis${money(43_890_000, 'VND')}`));
    expect(preview()).toContain(`8 Tische × ${money(4_500_000, 'VND')} = ${money(36_000_000, 'VND')}`);
    expect(preview()).toContain('Die Mindestzahl gilt: Ihr rechnet mit weniger.');

    await save();
    expect(store.list('offer')[0]).toMatchObject({
      price: 4_500_000,
      currency: 'VND',
      per: 'table',
      min: 8,
      extra: 2_000_000,
      service: 5,
      tax: 10,
    });
    // Die Seite zeigt groß den Endpreis und darunter den genannten Preis.
    const card = norm(screen.getByText('Paket Saal').closest('li')!.textContent);
    expect(card).toContain(money(43_890_000, 'VND'));
    expect(card).toContain(
      `${money(4_500_000, 'VND')} je Tisch + ${money(2_000_000, 'VND')} + 5 % Service + 10 % Steuer`,
    );
  });

  it('rechnet je Person mit den Gästen und zeigt ohne Betrag nichts', async () => {
    await guestsOf(52);
    const created = await store.create('vendor', vendor());
    render(VendorPage, { params: { id: created.id } });
    await newOfferInDong('900000');
    await basis('je Person');
    await waitFor(() => expect(preview()).toContain(`52 Personen × ${money(900_000, 'VND')} = ${money(46_800_000, 'VND')}`));
    await more();
    expect(within(sheet()).getByLabelText('Mindestens berechnete Personen')).toBeTruthy();
    expect(within(sheet()).queryByLabelText('Mindestens berechnete Tische')).toBeNull();
    await type('Preis', '');
    await waitFor(() => expect(sheet().querySelector('.pricing .result')).toBeNull());
    expect(saveButton().disabled).toBe(true);
  });

  it('sperrt das Speichern, solange eine Prozentzahl, Anzahl oder ein Betrag unlesbar ist', async () => {
    await guestsOf(52);
    const created = await store.create('vendor', vendor());
    render(VendorPage, { params: { id: created.id } });
    await newOfferInDong('4500000');
    await basis('je Tisch');
    await more();
    expect(saveButton().disabled).toBe(false);
    const invalid = 'Bitte eine Zahl von 0 bis 100 eingeben';

    for (const [label, bad] of [
      ['Service in %', 'fünf'],
      ['Service in %', '101'],
      ['Steuer in %', '-8'],
      ['Steuer in %', '8,555'],
    ] as const) {
      await type(label, bad);
      await waitFor(() => expect(saveButton().disabled, bad).toBe(true));
      expect(within(sheet()).getAllByText(invalid), bad).toHaveLength(1);
      await type(label, '');
      await waitFor(() => expect(saveButton().disabled, bad).toBe(false));
      expect(within(sheet()).queryByText(invalid)).toBeNull();
    }
    await type('Mindestens berechnete Tische', 'viele');
    await waitFor(() => expect(saveButton().disabled).toBe(true));
    expect(within(sheet()).getByText('Bitte eine ganze Zahl eingeben')).toBeTruthy();
    // Gilt der Preis gesamt, gibt es die Mindestzahl nicht mehr, und ihr Fehler sperrt nichts.
    await basis('gesamt');
    await waitFor(() => expect(saveButton().disabled).toBe(false));
    await type('Einmalig dazu (VND)', 'abc');
    await waitFor(() => expect(saveButton().disabled).toBe(true));
    await type('Einmalig dazu (VND)', '');
    // Komma, Punkt und Prozentzeichen sind lesbar.
    await type('Service in %', '5,5');
    await type('Steuer in %', '8 %');
    await waitFor(() => expect(saveButton().disabled).toBe(false));
    await save();
    const stored = store.list('offer')[0]!;
    expect(stored).toMatchObject({ service: 5.5, tax: 8 });
    expect([stored.per, stored.min, stored.extra]).toEqual([undefined, undefined, undefined]);
  });

  it('fragt ohne Gäste nach der Gästezahl und rechnet, sobald sie geschätzt ist', async () => {
    const created = await store.create('vendor', vendor());
    render(VendorPage, { params: { id: created.id } });
    await newOfferInDong('4500000');
    await basis('je Tisch');
    await waitFor(() => expect(preview()).toContain('sobald sie eure ungefähre Gästezahl kennt'));
    expect(preview()).not.toContain('×');

    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Gästezahl schätzen' }));
    const estimate = within(screen.getByRole('dialog', { name: t('guests.estimate.title') }));
    await fireEvent.input(estimate.getByLabelText(t('guests.estimate.number')), { target: { value: '120' } });
    await fireEvent.click(estimate.getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: t('guests.estimate.title') })).toBeNull());
    // 120 geschätzte Gäste sind 12 Tische.
    await waitFor(() => expect(preview()).toContain(`12 Tische × ${money(4_500_000, 'VND')} = ${money(54_000_000, 'VND')}`));
    await save();
    expect(store.list('offer')[0]).toMatchObject({ per: 'table', price: 4_500_000 });
  });

  it('füllt beim Bearbeiten die Preisform wieder ein und entfernt, was geleert wird', async () => {
    await guestsOf(52);
    const created = await store.create('vendor', vendor());
    const stored = await store.create(
      'offer',
      offer(created.id, {
        price: 4_500_000,
        currency: 'VND',
        per: 'table',
        min: 8,
        extra: 2_000_000,
        service: 5,
        tax: 10,
      }),
    );
    render(VendorPage, { params: { id: created.id } });
    await fireEvent.click(screen.getByText('Paket Eins'));
    const value = (label: string) => (within(sheet()).getByLabelText(label) as HTMLInputElement).value;
    expect(within(sheet()).getByRole('radio', { name: 'je Tisch' }).getAttribute('aria-checked')).toBe('true');
    expect(
      ['Mindestens berechnete Tische', 'Einmalig dazu (VND)', 'Service in %', 'Steuer in %'].map(value),
    ).toEqual(['8', '2.000.000', '5', '10']);
    // Speichern ohne Änderung schreibt nichts.
    await save();
    expect(store.get('offer', stored.id)).toEqual(stored);

    await fireEvent.click(screen.getByText('Paket Eins'));
    await type('Service in %', '');
    await type('Einmalig dazu (VND)', '');
    await basis('gesamt');
    await save();
    const after = store.get('offer', stored.id)!;
    expect(after.tax).toBe(10);
    expect([after.per, after.min, after.extra, after.service]).toEqual([undefined, undefined, undefined, undefined]);
    // 4.500.000 und 10 % Steuer.
    expect(norm(screen.getByText('Paket Eins').closest('li')!.textContent)).toContain(money(4_950_000, 'VND'));
  });

  it('zeigt ohne Gästezahl den genannten Preis mit dem Hinweis und nennt keinen günstigsten', async () => {
    const created = await store.create('vendor', vendor());
    await store.create('offer', offer(created.id, { title: 'Paket A', price: 4_500_000, currency: 'VND', per: 'table' }));
    await store.create('offer', offer(created.id, { title: 'Paket B', price: 30_000_000, currency: 'VND' }));
    const page = render(VendorPage, { params: { id: created.id } });
    const card = norm(screen.getByText('Paket A').closest('li')!.textContent);
    expect(card).toContain(`${money(4_500_000, 'VND')} je Tisch`);
    expect(card).toContain('Endpreis erst mit Gästezahl');
    expect(screen.queryByText('Günstigster Preis')).toBeNull();
    page.unmount();
    // In der Liste lässt sich kein „ab …“ nennen.
    render(VendorsScreen);
    const row = screen.getByText('Saal Süd').closest('li')!;
    expect(within(row).getByText('2 Angebote')).toBeTruthy();
    expect(norm(row.textContent)).not.toContain('ab ');
  });

  it('richtet Liste und Seite nach dem Endpreis: Der kleinere genannte Preis ist nicht der günstigste', async () => {
    await setRate();
    await guestsOf(80);
    const created = await store.create('vendor', vendor());
    // Genannt sind 4,5 Millionen je Tisch; für 8 Tische mit 5 % und 10 % sind es 41.580.000.
    await store.create(
      'offer',
      offer(created.id, { title: 'Paket A', price: 4_500_000, currency: 'VND', per: 'table', service: 5, tax: 10 }),
    );
    await store.create('offer', offer(created.id, { title: 'Paket B', price: 30_000_000, currency: 'VND' }));
    const list = render(VendorsScreen);
    const row = screen.getByText('Saal Süd').closest('li')!;
    // 30.000.000 ₫ bei Kurs 25.000 sind 1.200 €.
    expect(within(row).getByText(`ab ${money(120_000, 'EUR')}`)).toBeTruthy();
    expect(within(row).getByText(money(30_000_000, 'VND'))).toBeTruthy();
    list.unmount();

    render(VendorPage, { params: { id: created.id } });
    expect(screen.getByText('Günstigster Preis').closest('li')!.textContent).toContain('Paket B');
    const card = norm(screen.getByText('Paket A').closest('li')!.textContent);
    // 41.580.000 ₫ sind 1.663,20 €.
    expect(card).toContain(money(166_320, 'EUR'));
    expect(card).toContain(money(41_580_000, 'VND'));
    expect(card).toContain(`${money(4_500_000, 'VND')} je Tisch + 5 % Service + 10 % Steuer`);
  });

  it.each([
    // 80 Gäste sind 8 Tische, berechnet werden mindestens 30: 30 × 4.500.000 = 135.000.000.
    {
      pricing: { per: 'table', min: 30 },
      price: 4_500_000,
      text: () => `${money(4_500_000, 'VND')} je Tisch, mindestens 30 Tische`,
      total: 135_000_000,
    },
    // 100 Personen mindestens: 100 × 500.000 = 50.000.000, mit 5 % Service 52.500.000.
    {
      pricing: { per: 'person', min: 100, service: 5 },
      price: 500_000,
      text: () => `${money(500_000, 'VND')} je Person + 5 % Service, mindestens 100 Personen`,
      total: 52_500_000,
    },
  ] as const)('nennt die Mindestzahl im Preistext der Angebote und im Vergleich ($total)', async (choice) => {
    await guestsOf(80);
    const created = await store.create('vendor', vendor());
    await store.create('offer', offer(created.id, { price: choice.price, currency: 'VND', ...choice.pricing }));
    const list = render(VendorPage, { params: { id: created.id } });
    const card = norm(screen.getByText('Paket Eins').closest('li')!.textContent);
    expect(card).toContain(norm(choice.text()));
    expect(card).toContain(money(choice.total, 'VND'));
    list.unmount();

    render(VendorComparePage, { params: { categoryId: '' } });
    const cell = norm(screen.getByRole('rowheader', { name: 'Endpreis' }).closest('tr')!.textContent);
    expect(cell).toContain(norm(choice.text()));
    expect(cell).toContain(money(choice.total, 'VND'));
  });

  it('rechnet ohne Gästezahl mit der Mindestzahl und nennt in der Liste den Endpreis statt „je Tisch“', async () => {
    const created = await store.create('vendor', vendor());
    await store.create('offer', offer(created.id, { price: 4_500_000, currency: 'VND', per: 'table', min: 30 }));
    const list = render(VendorsScreen);
    const row = norm(screen.getByText('Saal Süd').closest('li')!.textContent);
    expect(row).toContain(money(135_000_000, 'VND'));
    expect(row).not.toContain('je Tisch');
    list.unmount();

    render(VendorPage, { params: { id: created.id } });
    const card = norm(screen.getByText('Paket Eins').closest('li')!.textContent);
    expect(card).toContain(`${money(4_500_000, 'VND')} je Tisch, mindestens 30 Tische`);
    expect(card).not.toContain('Endpreis erst mit Gästezahl');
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

  it('legt aus einem Vorschlag eine Zeile an; benutzte Bezeichnungen der Kategorie stehen vorn', async () => {
    const category = await store.create('category', { name: '', tpl: 'venue', order: 1 });
    const other = await store.create('vendor', vendor({ name: 'Saal Nord', categoryId: category.id }));
    // „Sức chứa“ ist der vietnamesische Vorschlag für „Plätze“: vom anderen Telefon angelegt.
    await store.create('offer', offer(other.id, { values: [{ label: 'Sức chứa', value: '80' }] }));
    const created = await store.create('vendor', vendor({ categoryId: category.id }));
    render(VendorPage, { params: { id: created.id } });
    await fireEvent.click(screen.getByRole('button', { name: 'Angebot hinzufügen' }));
    const form = within(sheet());
    const chips = () =>
      within(form.getByRole('group', { name: 'Vorschläge für Vergleichswerte' }))
        .getAllByRole('button')
        .map((button) => norm(button.textContent));
    expect(chips()[0]).toBe('Sức chứa');
    expect(chips()).toContain('Stunden');
    expect(chips()).not.toContain('Plätze');
    // Preis je Tisch und Mindestzahl stehen in eigenen Feldern.
    expect(chips()).not.toContain('Preis je Tisch');
    expect(chips()).not.toContain('Mindestzahl Gäste');

    await fireEvent.click(form.getByRole('button', { name: 'Stunden' }));
    expect((form.getByLabelText('Bezeichnung') as HTMLInputElement).value).toBe('Stunden');
    await waitFor(() => expect(document.activeElement).toBe(form.getByLabelText('Wert')));
    expect(chips()).not.toContain('Stunden');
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

  it('bearbeitet und löscht ohne Rückfrage; „Rückgängig“ holt Dienstleister samt Angeboten zurück', async () => {
    const created = await store.create('vendor', vendor());
    const stored = await store.create('offer', offer(created.id));
    nav.stacks[nav.tab].push({ name: 'vendor', params: { id: created.id } });
    render(VendorPage, { params: { id: created.id } });

    await fireEvent.click(screen.getByText('Paket Eins'));
    await fireEvent.input(within(sheet()).getByLabelText('Titel'), { target: { value: 'Paket Neu' } });
    await save();
    expect(store.get('offer', stored.id)?.title).toBe('Paket Neu');

    const confirm = vi.spyOn(window, 'confirm');
    await fireEvent.click(screen.getByText('Paket Neu'));
    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Löschen' }));
    await waitFor(() => expect(store.list('offer')).toHaveLength(0));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    tapToast('Rückgängig');
    await waitFor(() => expect(screen.getByText('Paket Neu')).toBeTruthy());
    expect(store.get('offer', stored.id)).toMatchObject({ title: 'Paket Neu', vendorId: created.id });

    await fireEvent.click(screen.getByRole('button', { name: 'Bearbeiten' }));
    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Löschen' }));
    await waitFor(() => expect(store.list('vendor')).toHaveLength(0));
    await waitFor(() => expect(nav.stacks[nav.tab]).toHaveLength(0));
    expect(confirm).not.toHaveBeenCalled();
    // Kein Kaskadieren: Das Angebot besteht weiter und erscheint mit dem Dienstleister wieder.
    expect(store.get('offer', stored.id)).toBeTruthy();
    await waitFor(() => expect(toast.current?.text).toBe('Gelöscht'));
    cleanup();
    tapToast('Rückgängig');
    await waitFor(() => expect(store.get('vendor', created.id)?.name).toBe('Saal Süd'));
    render(VendorPage, { params: { id: created.id } });
    expect(screen.getByText('Paket Neu')).toBeTruthy();
  });
});

describe('Dienstleister: Wortlaut auf Vietnamesisch', () => {
  it('sagt „von“ nicht mit „trên“ vor einer Zahl und nennt leere Bereiche nicht „frei“', () => {
    try {
      applyLocale('vi');
      // „trên 8“ liest sich als „über 8“, „Còn trống“ als „noch buchbar“.
      expect(tn('vendors.path.areas', 8)).toBe('trong số 8 hạng mục đã đặt');
      for (const key of ['vendors.budget.paidOf', 'budget.paidOf'] as const) {
        expect(t(key, { paid: '1', plan: '2' })).toBe('Đã trả 1 / 2');
      }
      expect(t('vendors.open')).toBe('Chưa có nhà cung cấp');
      // Im Budget heißt die Kategorie wie in den Formularen.
      expect(t('budget.categories')).toBe(t('common.category'));
    } finally {
      applyLocale('de');
    }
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

    const byLabel = new Map(rows.slice(1, -1).map((row) => [within(row).getByRole('rowheader').textContent, cells(row)]));
    const [north, south] = byLabel.get('Endpreis')!;
    expect(north).toBe(`${money(Math.round((100000000 * 100) / RATE), 'EUR')} ${money(100000000, 'VND')}`);
    expect(south).toBe(`${money(200000, 'EUR')} ${money(2000 * RATE, 'VND')} Günstigster Preis`);
    // „Plätze“ und „plätze“ teilen eine Zeile (benannt nach dem ersten Auftreten); wo nichts steht, steht ein Strich.
    expect(byLabel.get('plätze')).toEqual(['120', '80']);
    expect(byLabel.get('Preis pro Tisch')).toEqual(['450', '–']);
    // Kopf, Endpreis und zwei Werte, unten die Knöpfe zum Buchen.
    expect(rows).toHaveLength(1 + 3 + 1);
    expect(cells(rows.at(-1)!)).toEqual(['', 'Diesen buchen', 'Diesen buchen']);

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
    expect(rowheaders).toEqual(['Endpreis']);
    expect(screen.getByText(money(200000, 'EUR'))).toBeTruthy();
    expect(screen.getByText('Kurs fehlt')).toBeTruthy();
  });

  it('bucht aus einer Spalte und bietet deren Preis für den Budgetposten an', async () => {
    const one = await store.create('vendor', vendor({ name: 'Saal Süd', status: 'offer' }));
    const two = await store.create('vendor', vendor({ name: 'Saal Nord', status: 'offer' }));
    await store.create('offer', offer(one.id, { title: 'Paket A', price: 200000 }));
    await store.create('offer', offer(one.id, { title: 'Paket B', price: 300000 }));
    await store.create('offer', offer(two.id, { title: 'Paket C', price: 250000 }));
    render(VendorComparePage, { params: { categoryId: '' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Diesen buchen: Saal Süd, Paket B' }));
    await waitFor(() => expect(toast.current?.text).toBe('Gebucht'));
    expect(store.get('vendor', one.id)?.status).toBe('booked');
    expect(store.get('vendor', two.id)?.status).toBe('offer');
    expect(within(screen.getByRole('table')).getAllByText('Gebucht')).toHaveLength(2);
    // Der Posten entsteht erst auf Wunsch.
    expect(store.list('budgetItem')).toHaveLength(0);
    tapToast('Budgetposten anlegen');
    await waitFor(() => expect(toast.current?.text).toBe('Budgetposten angelegt'));
    expect(store.list('budgetItem')).toHaveLength(1);
    expect(store.list('budgetItem')[0]).toMatchObject({ id: budgetIdForVendor(one.id), plan: 300000, vendorId: one.id });
    tapToast('Zum Posten');
    expect(lastPage()).toEqual({ name: 'budgetItem', params: { id: budgetIdForVendor(one.id) } });
  });

  it('vergleicht nach dem Endpreis, nennt die Gästezahl dahinter und bucht mit derselben Preisform', async () => {
    const one = await store.create('vendor', vendor({ name: 'Saal Süd', status: 'offer' }));
    const two = await store.create('vendor', vendor({ name: 'Saal Nord', status: 'offer' }));
    const pricing = { per: 'table', service: 5, tax: 10 } as const;
    await store.create('offer', offer(one.id, { title: 'Paket A', price: 4_500_000, currency: 'VND', ...pricing }));
    await store.create('offer', offer(two.id, { title: 'Paket B', price: 40_000_000, currency: 'VND' }));
    await store.create('estimate', { total: 80 }, ESTIMATE_ID);
    render(VendorComparePage, { params: { categoryId: '' } });
    const priceRow = () =>
      within(within(screen.getByRole('table')).getByRole('rowheader', { name: 'Endpreis' }).closest('tr')!)
        .getAllByRole('cell')
        .map((cell) => norm(cell.textContent));
    // Spalten: Saal Nord (40.000.000) vor Saal Süd (8 Tische: 41.580.000).
    expect(priceRow()[0]).toBe(`${money(40_000_000, 'VND')} Günstigster Preis`);
    expect(priceRow()[1]).toContain(money(41_580_000, 'VND'));
    expect(priceRow()[1]).toContain(`${money(4_500_000, 'VND')} je Tisch + 5 % Service + 10 % Steuer`);
    expect(priceRow()[1]).not.toContain('Günstigster Preis');
    expect(screen.getByText('Gerechnet mit 80 Gästen (8 Tische).')).toBeTruthy();

    // Mit 70 Gästen sind es 7 Tische: 36.382.500, nun das günstigste.
    await store.update('estimate', ESTIMATE_ID, { total: 70 });
    await waitFor(() => expect(priceRow()[1]).toContain(`${money(36_382_500, 'VND')}`));
    expect(priceRow()[1]).toContain('Günstigster Preis');
    expect(priceRow()[0]).not.toContain('Günstigster Preis');

    await fireEvent.click(screen.getByRole('button', { name: 'Diesen buchen: Saal Süd, Paket A' }));
    await waitFor(() => expect(toast.current?.text).toBe('Gebucht'));
    tapToast('Budgetposten anlegen');
    await waitFor(() => expect(store.list('budgetItem')).toHaveLength(1));
    expect(store.list('budgetItem')[0]).toMatchObject({ plan: 4_500_000, currency: 'VND', ...pricing });
  });

  it('fragt im Vergleich ohne Gästezahl danach und nennt keinen günstigsten', async () => {
    const one = await store.create('vendor', vendor({ name: 'Saal Süd' }));
    const two = await store.create('vendor', vendor({ name: 'Saal Nord' }));
    await store.create('offer', offer(one.id, { price: 4_500_000, currency: 'VND', per: 'table' }));
    await store.create('offer', offer(two.id, { price: 40_000_000, currency: 'VND' }));
    render(VendorComparePage, { params: { categoryId: '' } });
    const table = within(screen.getByRole('table'));
    expect(table.getByText('Endpreis erst mit Gästezahl')).toBeTruthy();
    expect(screen.queryByText('Günstigster Preis')).toBeNull();
    expect(screen.queryByText('Am günstigsten ist')).toBeNull();
    expect(screen.queryByText(/Gerechnet mit/)).toBeNull();
    await fireEvent.click(screen.getByRole('button', { name: 'Gästezahl schätzen' }));
    expect(screen.getByRole('dialog', { name: t('guests.estimate.title') })).toBeTruthy();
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
  const linkedRow = () => within(screen.getByRole('region', { name: 'Budget' })).getByRole('button', { name: /Saal Süd/ });

  it('fragt beim Buchen über den Hinweis nach dem Preis und legt von allein nichts an', async () => {
    const created = await store.create('vendor', vendor({ status: 'offer' }));
    await store.create('offer', offer(created.id, { title: 'Paket B', price: 200000 }));
    nav.stacks[nav.tab].push({ name: 'vendor', params: { id: created.id } });
    render(VendorPage, { params: { id: created.id } });
    await fireEvent.click(screen.getByRole('radio', { name: 'Gebucht' }));
    await waitFor(() => expect(toast.current?.text).toBe('Gebucht'));
    expect(store.list('budgetItem')).toHaveLength(0);
    tapToast('Budgetposten anlegen');
    await fireEvent.click(await within(await screen.findByRole('dialog')).findByText('Paket B'));
    await waitFor(() => expect(linkedRow()).toBeTruthy());
    expect(store.list('budgetItem')).toMatchObject([{ id: budgetIdForVendor(created.id), plan: 200000 }]);
    expect(nav.stacks[nav.tab]).toHaveLength(1);
    await fireEvent.click(linkedRow());
    expect(lastPage()).toEqual({ name: 'budgetItem', params: { id: budgetIdForVendor(created.id) } });
  });

  it('führt vom Hinweis zum Posten, wenn es ihn schon gibt, und ändert ihn nicht', async () => {
    const created = await store.create('vendor', vendor());
    await store.create('offer', offer(created.id, { price: 200000 }));
    const item = await store.create(
      'budgetItem',
      { title: 'Eigener Titel', plan: 777, currency: 'VND', note: '', vendorId: created.id },
      budgetIdForVendor(created.id),
    );
    render(VendorSheet, { vendorId: created.id, onclose: () => undefined });
    await fireEvent.change(within(sheet()).getByLabelText('Status'), { target: { value: 'booked' } });
    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(toast.current?.text).toBe('Gebucht'));
    tapToast('Zum Posten');
    expect(lastPage()).toEqual({ name: 'budgetItem', params: { id: item.id } });
    expect(store.list('budgetItem')).toEqual([item]);
  });

  it('öffnet die Preiswahl auch dann, wenn die Seite inzwischen verlassen ist', async () => {
    const created = await store.create('vendor', vendor());
    await store.create('offer', offer(created.id));
    render(VendorSheet, { vendorId: created.id, onclose: () => undefined });
    await fireEvent.change(within(sheet()).getByLabelText('Status'), { target: { value: 'booked' } });
    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(toast.current?.text).toBe('Gebucht'));
    cleanup();
    tapToast('Budgetposten anlegen');
    expect(lastPage()).toEqual({ name: 'vendor', params: { id: created.id } });
    render(VendorPage, { params: { id: created.id } });
    expect(screen.getByRole('dialog', { name: 'Budgetposten anlegen' })).toBeTruthy();
  });

  it('zeigt Bezahltes und Rest eines Postens je Person mit dem ausgerechneten Plan', async () => {
    await store.create('guest', {
      name: 'Gast Eins',
      side: 'both',
      household: '',
      status: 'yes',
      companions: 3,
      note: '',
      fromGermany: false,
    });
    const created = await store.create('vendor', vendor({ status: 'booked' }));
    const item = await store.create(
      'budgetItem',
      { title: 'Saal Süd', plan: 5000, per: 'person', currency: 'EUR', note: '', vendorId: created.id },
      budgetIdForVendor(created.id),
    );
    await store.create('payment', {
      budgetItemId: item.id,
      amount: 5000,
      currency: 'EUR',
      date: '2026-03-01',
      kind: 'deposit',
    });
    render(VendorPage, { params: { id: created.id } });
    const text = norm(linkedRow().textContent);
    // 4 Personen × 50 € = 200 €
    expect(text).toContain(`${money(5000, 'EUR')} von ${money(20000, 'EUR')} bezahlt`);
    expect(text).toContain(`Offen ${money(15000, 'EUR')}`);
  });

  it('übernimmt beim Buchen die Preisform in den Posten; sein Betrag folgt der Gästezahl', async () => {
    await setRate();
    const guest = await store.create('guest', {
      name: 'Gast Eins',
      side: 'both',
      household: '',
      status: 'yes',
      companions: 51,
      note: '',
      fromGermany: false,
    });
    const created = await store.create('vendor', vendor({ status: 'booked' }));
    const pricing = { per: 'table', min: 5, extra: 2_000_000, service: 5, tax: 10 } as const;
    await store.create('offer', offer(created.id, { title: 'Paket B', price: 4_500_000, currency: 'VND', ...pricing }));
    render(VendorPage, { params: { id: created.id } });
    await fireEvent.click(screen.getByRole('button', { name: 'Budgetposten anlegen' }));
    // Zur Wahl steht der Endpreis, dahinter der genannte: 6 Tische, (27 + 2) Millionen × 1,155.
    const choice = norm(within(sheet()).getByText('Paket B').closest('li')!.textContent);
    expect(choice).toContain(
      `${money(33_495_000, 'VND')} · ${money(4_500_000, 'VND')} je Tisch + ${money(2_000_000, 'VND')} + 5 % Service + 10 % Steuer`,
    );
    await fireEvent.click(within(sheet()).getByText('Paket B'));

    await waitFor(() => expect(store.list('budgetItem')).toHaveLength(1));
    const stored = store.list('budgetItem')[0]!;
    expect(stored).toMatchObject({ id: budgetIdForVendor(created.id), plan: 4_500_000, currency: 'VND', ...pricing });
    const row = () => norm(linkedRow().textContent);
    // Bei Kurs 25.000 sind 33.495.000 ₫ genau 1.339,80 €.
    await waitFor(() => expect(row()).toContain(`von ${money(133_980, 'EUR')}`));

    // 72 Personen: 8 Tische, (36 + 2) Millionen × 1,155 = 43.890.000 ₫.
    await store.update('guest', guest.id, { companions: 71 });
    await waitFor(() => expect(row()).toContain(`von ${money(175_560, 'EUR')}`));
    // 10 Personen wären 1 Tisch, berechnet werden 5: (22,5 + 2) Millionen × 1,155 = 28.297.500 ₫.
    await store.update('guest', guest.id, { companions: 9 });
    await waitFor(() => expect(row()).toContain(`von ${money(113_190, 'EUR')}`));
    // Gespeichert bleibt die Preisform, nicht der ausgerechnete Betrag.
    expect(store.list('budgetItem')[0]).toEqual(stored);
  });

  it('zählt eine Zahlung mit künftigem Datum erst ab diesem Tag und zeigt sie bis dahin als geplant', async () => {
    const created = await store.create('vendor', vendor({ status: 'booked' }));
    const later = addDays(TODAY, 10);
    const due = addDays(TODAY, 30);
    const item = await store.create(
      'budgetItem',
      { title: 'Saal Süd', plan: 100_000, currency: 'EUR', dueDate: due, note: '', vendorId: created.id },
      budgetIdForVendor(created.id),
    );
    const pay = (amount: number, date: string) =>
      store.create('payment', { budgetItemId: item.id, amount, currency: 'EUR', date, kind: 'deposit' });
    await pay(30_000, TODAY);
    await pay(20_000, later);
    render(VendorPage, { params: { id: created.id } });

    const row = () => norm(linkedRow().textContent);
    expect(row()).toContain(`${money(30_000, 'EUR')} von ${money(100_000, 'EUR')} bezahlt`);
    expect(row()).toContain(`Offen ${money(70_000, 'EUR')}`);
    const payments = () =>
      within(screen.getByRole('heading', { name: 'Zahlungen' }).closest('section')!)
        .getAllByRole('listitem')
        .map((entry) => norm(entry.textContent));
    expect(payments()).toHaveLength(2);
    expect(payments().filter((text) => text.includes('geplant'))).toEqual([
      expect.stringContaining(money(20_000, 'EUR')),
    ]);
    expect(screen.getByText(`geplante Zahlung: Fällig am ${formatDay(later)}`)).toBeTruthy();

    // Ist der Tag da, zählt sie, und es bleibt der Rest mit seiner Frist.
    clock.today = later;
    await waitFor(() => expect(row()).toContain(`${money(50_000, 'EUR')} von ${money(100_000, 'EUR')} bezahlt`));
    expect(payments().join(' ')).not.toContain('geplant');
    expect(screen.getByText(`Fällig am ${formatDay(due)}`)).toBeTruthy();
  });

  it('nennt bei Raten die nächste offene mit ihrer Nummer', async () => {
    const created = await store.create('vendor', vendor({ status: 'booked' }));
    const first = addDays(TODAY, 5);
    const second = addDays(TODAY, 40);
    const item = await store.create(
      'budgetItem',
      {
        title: 'Saal Süd',
        plan: 100_000,
        currency: 'EUR',
        note: '',
        vendorId: created.id,
        instalments: [
          { id: 'a', percent: 30, due: { date: first } },
          { id: 'b', due: { date: second } },
        ],
      },
      budgetIdForVendor(created.id),
    );
    render(VendorPage, { params: { id: created.id } });
    expect(screen.getByText(`1. Rate von 2: Fällig am ${formatDay(first)}`)).toBeTruthy();
    // 30 % sind bezahlt: Offen ist nur noch der Rest.
    await store.create('payment', { budgetItemId: item.id, amount: 30_000, currency: 'EUR', date: TODAY, kind: 'deposit' });
    await waitFor(() => expect(screen.getByText(`2. Rate von 2: Fällig am ${formatDay(second)}`)).toBeTruthy());
    expect(screen.queryByText(/1\. Rate von 2/)).toBeNull();
  });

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
    expect(screen.queryByRole('region', { name: 'Budget' })).toBeNull();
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
    await waitFor(() => expect(linkedRow()).toBeTruthy());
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
    await waitFor(() => expect(linkedRow()).toBeTruthy());
    expect(store.list('budgetItem').map((item) => item.id)).toEqual([budgetIdForVendor(created.id)]);
  });

  it('legt bei doppeltem Tippen auf ein Angebot nur einen Posten an', async () => {
    const created = await store.create('vendor', vendor({ status: 'booked' }));
    await store.create('offer', offer(created.id, { title: 'Paket B', price: 200000 }));
    render(VendorPage, { params: { id: created.id } });
    await fireEvent.click(screen.getByRole('button', { name: 'Budgetposten anlegen' }));
    const row = within(sheet()).getByText('Paket B');
    await Promise.all([fireEvent.click(row), fireEvent.click(row)]);
    await waitFor(() => expect(linkedRow()).toBeTruthy());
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

  it('lässt Zahlungen direkt beim Dienstleister eintragen und ändern; der Rest bleibt mit Fälligkeit sichtbar', async () => {
    const created = await store.create('vendor', vendor({ status: 'booked' }));
    // Je Person: Der gespeicherte Betrag (50 €) ist nicht der Plan (200 €).
    await store.create('guest', {
      name: 'Gast Eins',
      side: 'both',
      household: '',
      status: 'yes',
      companions: 3,
      note: '',
      fromGermany: false,
    });
    const item = await store.create(
      'budgetItem',
      { title: 'Saal Süd', plan: 5000, per: 'person', currency: 'EUR', note: '', vendorId: created.id },
      budgetIdForVendor(created.id),
    );
    render(VendorPage, { params: { id: created.id } });

    await fireEvent.click(screen.getByRole('button', { name: 'Zahlung hinzufügen' }));
    await fireEvent.input(within(sheet()).getByLabelText('Betrag'), { target: { value: '60' } });
    const due = addDays(clock.today, 14);
    await fireEvent.input(within(sheet()).getByLabelText('Rest fällig am (optional)'), { target: { value: due } });
    await save();

    const open = openPayments(store.list('budgetItem'), store.list('payment'), headcount(store.list('guest')), undefined);
    expect(open).toMatchObject([{ item: { id: item.id, plan: 5000 }, dueDate: due, rest: 14000 }]);
    expect(screen.getByText(`Fällig am ${formatDay(due)}`)).toBeTruthy();

    const row = within(screen.getByRole('heading', { name: 'Zahlungen' }).closest('section')!).getByRole('button');
    await fireEvent.click(row);
    expect((within(sheet()).getByLabelText('Betrag') as HTMLInputElement).value).toBe('60,00');
    await fireEvent.input(within(sheet()).getByLabelText('Betrag'), { target: { value: '200' } });
    await save();
    expect(store.list('payment')).toMatchObject([{ amount: 20000 }]);
    // Alles bezahlt: Die Fälligkeit hat nichts mehr zu sagen.
    expect(screen.queryByText(/Fällig am/)).toBeNull();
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
    });
    await store.create('payment', {
      budgetItemId: item.id,
      amount: 25000000,
      currency: 'VND',
      date: '2026-05-01',
      kind: 'rest',
    });
    // Zahlung eines fremden Postens zählt hier nicht.
    await store.create('payment', {
      budgetItemId: 'budget:fremd',
      amount: 1,
      currency: 'EUR',
      date: '2026-05-01',
      kind: 'rest',
    });
    render(VendorPage, { params: { id: created.id } });

    expect(linkedRow()).toBeTruthy();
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
