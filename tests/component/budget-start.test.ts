import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clock } from '../../src/lib/clock.svelte';
import { itemTitle, updateWedding, wedding } from '../../src/lib/data.svelte';
import { store } from '../../src/lib/db/store.svelte';
import { formatMoney } from '../../src/lib/i18n/format';
import { applyLocale } from '../../src/lib/i18n/index.svelte';
import { budgetIdForStart, templateCategoryId } from '../../src/lib/model/ids';
import type { BudgetItemRecord, DataOf, OfferRecord } from '../../src/lib/model/types';
import { TEMPLATE_CATEGORIES } from '../../src/lib/template/template';
import { toast } from '../../src/lib/ui/toast.svelte';
import BudgetItemPage from '../../src/screens/budget/BudgetItemPage.svelte';
import BudgetScreen from '../../src/screens/budget/BudgetScreen.svelte';
import { removeBudgetItem } from '../../src/screens/budget/open-part';
import { budgetView } from '../../src/screens/budget/view.svelte';
import AgendaList from '../../src/screens/calendar/AgendaList.svelte';
import { createBudgetItem } from '../../src/screens/vendors/booking.svelte';
import VendorPage from '../../src/screens/vendors/VendorPage.svelte';

let n = 0;
const flat = (text: string | null) => (text ?? '').replace(/\s+/g, ' ').trim();
const money = (minor: number, currency: 'EUR' | 'VND') => flat(formatMoney(minor, currency));
const items = () => store.list('budgetItem');
const total = () => items().reduce((sum, item) => sum + item.plan, 0);

beforeEach(async () => {
  n += 1;
  await store.init({ dbName: `budget-start-${n}` });
  budgetView.currency = 'EUR';
  budgetView.open = [];
  Object.assign(budgetView.starter, { amount: null, currency: 'EUR', off: [] });
  toast.current = undefined;
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  vi.unstubAllGlobals();
  applyLocale('de');
});

const category = (tpl: string, order = 1) =>
  store.create('category', { name: '', tpl, order }, templateCategoryId(tpl));
const guest = (companions: number) =>
  store.create('guest', { name: 'Gast Eins', side: 'both', household: '', status: 'yes', companions, note: '', fromGermany: false });
const setRate = (rate: number) =>
  store.setMeta('rate', { rate, sourceDate: new Date().toISOString().slice(0, 10), fetchedAt: Date.now(), source: 'Test' });

describe('Budget-Start', () => {
  const amountField = () => screen.getByLabelText('Gesamtbudget') as HTMLInputElement;
  const adopt = () => screen.getByRole('button', { name: 'Als Plan übernehmen' }) as HTMLButtonElement;
  // Beträge enthalten geschützte Leerzeichen; Rollenabfragen fassen sie nicht zusammen.
  const chips = (label: string) => screen.queryAllByRole('button', { name: (name) => flat(name) === label });
  const chip = (label: string) => chips(label)[0]!;
  const toggle = (name: string) => screen.getByRole('switch', { name });
  const row = (name: string) => toggle(name).closest('li')!;
  const center = () => flat(document.querySelector('.tray .center')!.textContent);

  it('zeigt ohne Betrag schon das volle Tablett und alle Anteile, aber noch nichts zum Übernehmen', () => {
    render(BudgetScreen);
    expect(screen.getByRole('heading', { name: 'Was darf eure Hochzeit kosten?' })).toBeTruthy();
    expect(document.querySelectorAll('.slice')).toHaveLength(TEMPLATE_CATEGORIES.length);
    expect(center()).toBe('Euer Rahmen');
    expect(screen.getAllByRole('switch')).toHaveLength(TEMPLATE_CATEGORIES.length);
    expect(flat(row('Essen und Getränke').textContent)).toContain('35 %');
    expect(row('Essen und Getränke').textContent).not.toContain('€');
    expect(adopt().disabled).toBe(true);
    // Der Vorschlag allein legt nichts an.
    expect(store.list('category')).toEqual([]);
  });

  it('teilt den getippten Betrag auf und nennt ihn in der Mitte des Tabletts', async () => {
    render(BudgetScreen);
    await fireEvent.input(amountField(), { target: { value: '20.000' } });
    expect(center()).toBe('20.000 €');
    expect(flat(row('Essen und Getränke').textContent)).toContain('7.000 €');
    expect(flat(row('Einladungen und Druck').textContent)).toContain('400 €');
    expect(adopt().disabled).toBe(false);
    await fireEvent.input(amountField(), { target: { value: '0' } });
    expect(center()).toBe('Euer Rahmen');
    expect(adopt().disabled).toBe(true);
  });

  it('füllt das Feld über die Schnellwahl, in jeder Währung mit üblichen Summen', async () => {
    render(BudgetScreen);
    await fireEvent.click(chip('10.000 €'));
    expect(amountField().value).toBe('10.000,00');
    expect(chip('10.000 €').getAttribute('aria-pressed')).toBe('true');
    await fireEvent.click(screen.getByRole('radio', { name: 'VND' }));
    await fireEvent.click(chip('500.000.000 ₫'));
    expect(amountField().value).toBe('500.000.000');
    expect(center()).toBe('500.000.000 ₫');
    expect(chips('10.000 €')).toEqual([]);
  });

  it('nennt die Kosten je Person, sobald Gäste eingetragen sind', async () => {
    render(BudgetScreen);
    await fireEvent.click(chip('10.000 €'));
    expect(screen.queryByText(/je Person/)).toBeNull();
    await guest(49);
    await waitFor(() => expect(screen.getByText('200,00 € je Person bei 50 Personen')).toBeTruthy());
  });

  it('verteilt beim Ausschalten neu; ohne Kategorie lässt sich nichts übernehmen', async () => {
    render(BudgetScreen);
    await fireEvent.click(chip('10.000 €'));
    await fireEvent.click(toggle('Saal und Location'));
    expect(flat(row('Saal und Location').textContent)).toContain('ausgelassen');
    expect(row('Saal und Location').textContent).not.toContain('€');
    expect(flat(row('Essen und Getränke').textContent)).toContain('40 %');
    expect(document.querySelectorAll('.slice')).toHaveLength(TEMPLATE_CATEGORIES.length - 1);
    for (const entry of screen.getAllByRole('switch')) {
      if ((entry as HTMLInputElement).checked) await fireEvent.click(entry);
    }
    expect(adopt().disabled).toBe(true);
    await fireEvent.click(toggle('Sonstiges'));
    expect(flat(row('Sonstiges').textContent)).toContain('10.000 €');
    expect(adopt().disabled).toBe(false);
  });

  it('legt je eingeschalteter Kategorie einen Posten ohne Titel an, samt fehlender Kategorien', async () => {
    render(BudgetScreen);
    await fireEvent.click(chip('10.000 €'));
    await fireEvent.click(toggle('Saal und Location'));
    const button = adopt();
    // Doppeltes Tippen legt nichts doppelt an.
    await Promise.all([fireEvent.click(button), fireEvent.click(button)]);
    await waitFor(() => expect(toast.current?.text).toBe('9 Posten angelegt'));

    expect(items()).toHaveLength(9);
    expect(total()).toBe(10_000_00);
    for (const item of items()) expect(item).toMatchObject({ title: '', currency: 'EUR', note: '' });
    expect(store.list('category').map((entry) => entry.id).sort()).toEqual(items().map((item) => item.categoryId).sort());
    expect(store.get('category', templateCategoryId('venue'))).toBeUndefined();
    // Wie beim Laden der Vorlage: Jede echte Änderung am anderen Gerät gewinnt.
    expect(store.list('category')[0]).toMatchObject({ name: '', updatedAt: 1 });
    // Der Einstieg weicht dem fertigen Budget.
    expect(screen.queryByRole('heading', { name: 'Was darf eure Hochzeit kosten?' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Essen und Getränke', level: 3 })).toBeTruthy();
  });

  it('nimmt mit „Rückgängig“ genau diese Posten zurück und zeigt die Eingaben wieder', async () => {
    render(BudgetScreen);
    await fireEvent.click(chip('20.000 €'));
    await fireEvent.click(adopt());
    await waitFor(() => expect(toast.current?.actionLabel).toBe('Rückgängig'));
    const later = await store.create('budgetItem', { title: 'Torte', plan: 100, currency: 'EUR', note: '' });
    toast.current!.action!();
    await waitFor(() => expect(items().map((item) => item.id)).toEqual([later.id]));
    await store.remove(later.id);
    await waitFor(() => expect(amountField().value).toBe('20.000,00'));
  });

  it('steht nicht doppelt da, wenn beide iPhones einen Plan übernehmen', async () => {
    render(BudgetScreen);
    await fireEvent.click(chip('10.000 €'));
    await fireEvent.click(adopt());
    await waitFor(() => expect(items()).toHaveLength(10));
    // Das andere Gerät hat kurz danach 20.000 € übernommen; seine Posten kommen über den Abgleich an.
    const theirs = items().map((item) => ({ ...item, plan: item.plan * 2, updatedAt: item.updatedAt + 60_000 }));
    await store.applyRemote(theirs);
    expect(items()).toHaveLength(10);
    expect(total()).toBe(20_000_00);
  });

  it('behält Betrag, Währung und Auswahl beim Wechsel zu den Gästen und nach „Rückgängig“ in der anderen Währung', async () => {
    await setRate(25_000);
    const first = render(BudgetScreen);
    await fireEvent.click(chip('20.000 €'));
    await fireEvent.click(toggle('Saal und Location'));
    first.unmount();
    render(BudgetScreen);
    expect(center()).toBe('20.000 €');
    expect((toggle('Saal und Location') as HTMLInputElement).checked).toBe(false);

    await fireEvent.click(adopt());
    await waitFor(() => expect(toast.current?.text).toBe('9 Posten angelegt'));
    await fireEvent.click(screen.getByRole('button', { name: /VND/ }));
    expect(budgetView.currency).toBe('VND');
    toast.current!.action!();
    await waitFor(() => expect(center()).toBe('20.000 €'));
    // Der ausgelassene Saal lässt sich jetzt doch noch einschalten.
    await fireEvent.click(toggle('Saal und Location'));
    await fireEvent.click(adopt());
    await waitFor(() => expect(items()).toHaveLength(10));
    expect(total()).toBe(20_000_00);
  });

  it('nutzt vorhandene Kategorien der Vorlage mit ihrem Namen und rührt sie nicht an', async () => {
    for (const { key, order } of TEMPLATE_CATEGORIES) await category(key, order);
    const music = templateCategoryId('music');
    await store.update('category', music, { name: 'Unsere Band' });
    await store.create('category', { name: 'Eigene Kategorie', order: 30 });
    const before = store.list('category');
    render(BudgetScreen);
    expect(screen.getAllByRole('switch')).toHaveLength(TEMPLATE_CATEGORIES.length);
    expect(screen.queryByRole('switch', { name: 'Eigene Kategorie' })).toBeNull();
    expect(toggle('Unsere Band')).toBeTruthy();
    await fireEvent.click(chip('10.000 €'));
    await fireEvent.click(adopt());
    await waitFor(() => expect(items()).toHaveLength(TEMPLATE_CATEGORIES.length));
    expect(total()).toBe(10_000_00);
    expect(store.list('category')).toEqual(before);
  });

  it('bietet gelöschte Kategorien nicht wieder an', async () => {
    const venue = await category('venue');
    await store.remove(venue.id);
    render(BudgetScreen);
    expect(screen.queryByRole('switch', { name: 'Saal und Location' })).toBeNull();
    expect(screen.queryByText(/im Tischpreis enthalten/)).toBeNull();
    await fireEvent.click(chip('10.000 €'));
    await fireEvent.click(adopt());
    await waitFor(() => expect(items()).toHaveLength(9));
    expect(total()).toBe(10_000_00);
    expect(store.get('category', venue.id)).toBeUndefined();
  });

  it('bietet nur noch einzelne Posten an, wenn alle Kategorien der Vorlage gelöscht sind', async () => {
    for (const { key } of TEMPLATE_CATEGORIES) await store.remove((await category(key)).id);
    render(BudgetScreen);
    expect(screen.queryByLabelText('Gesamtbudget')).toBeNull();
    await fireEvent.click(screen.getByRole('button', { name: 'Posten einzeln anlegen' }));
    expect(screen.getByRole('dialog', { name: 'Neuer Posten' })).toBeTruthy();
  });

  it('spricht Vietnamesisch und behält die Währung nach dem Übernehmen', async () => {
    applyLocale('vi');
    render(BudgetScreen);
    await fireEvent.click(screen.getByRole('radio', { name: 'VND' }));
    await fireEvent.click(chip('300.000.000 ₫'));
    expect(flat(row('Ăn uống').textContent)).toContain('105.000.000 ₫');
    await fireEvent.click(screen.getByRole('button', { name: 'Dùng cách chia này' }));
    await waitFor(() => expect(toast.current?.text).toBe('Đã thêm 10 khoản'));
    expect(flat(screen.getByRole('group', { name: 'Tổng hợp' }).textContent)).toContain('300.000.000 ₫');
  });
});

describe('Posten ohne Titel', () => {
  const untitled = (data: Partial<DataOf<'budgetItem'>> = {}) =>
    store.create('budgetItem', { title: '', plan: 3500_00, currency: 'EUR', note: '', categoryId: templateCategoryId('catering'), ...data });

  it('heißen wie ihre Kategorie, in der Sprache des Geräts', async () => {
    await category('catering');
    const item = await untitled();
    expect(itemTitle(item)).toBe('Essen und Getränke');
    applyLocale('vi');
    expect(itemTitle(item)).toBe('Ăn uống');
    expect(itemTitle({ ...item, title: 'Bankett' })).toBe('Bankett');
    expect(itemTitle({ ...item, categoryId: undefined })).toBe('Chưa phân loại');
  });

  it('behalten nach dem Löschen ihrer Vorlagen-Kategorie den Namen, in der Sprache des Geräts', async () => {
    const music = await category('music');
    const travel = await category('travel', 2);
    const band = await untitled({ categoryId: music.id });
    const hotel = await untitled({ categoryId: travel.id });
    await store.removeMany([music.id, travel.id]);
    expect([band, hotel].map(itemTitle)).toEqual(['Musik und Unterhaltung', 'Reise und Unterkunft']);
    applyLocale('vi');
    expect(itemTitle(band)).not.toBe(itemTitle(hotel));
    applyLocale('de');
    // Bei eigenen Kategorien ist der Name mit der Kategorie weg.
    const own = await store.create('category', { name: 'Feuerwerk', order: 3 });
    await store.remove(own.id);
    expect(itemTitle({ ...band, categoryId: own.id })).toBe('Ohne Kategorie');
  });

  it('stehen so im Formular und bleiben beim Speichern ohne Titel', async () => {
    await category('catering');
    const item = await untitled();
    render(BudgetItemPage, { params: { id: item.id } });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Essen und Getränke');
    await fireEvent.click(screen.getByRole('button', { name: 'Bearbeiten' }));
    const form = within(screen.getByRole('dialog'));
    expect((form.getByLabelText('Titel') as HTMLInputElement).value).toBe('Essen und Getränke');
    await fireEvent.input(form.getByLabelText('Planbetrag'), { target: { value: '4.000' } });
    await fireEvent.click(form.getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(store.get('budgetItem', item.id)).toMatchObject({ title: '', plan: 4000_00 }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await fireEvent.click(screen.getByRole('button', { name: 'Bearbeiten' }));
    await fireEvent.input(screen.getByLabelText('Titel'), { target: { value: 'Bankett' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(store.get('budgetItem', item.id)?.title).toBe('Bankett'));
  });

  it('behalten beim Wechsel der Kategorie den Namen, der im Feld steht', async () => {
    await category('catering');
    await category('venue', 2);
    const item = await untitled({ categoryId: templateCategoryId('venue') });
    render(BudgetItemPage, { params: { id: item.id } });
    await fireEvent.click(screen.getByRole('button', { name: 'Bearbeiten' }));
    await fireEvent.change(screen.getByLabelText('Kategorie'), { target: { value: templateCategoryId('catering') } });
    await fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    await waitFor(() =>
      expect(store.get('budgetItem', item.id)).toMatchObject({ title: 'Saal und Location', categoryId: templateCategoryId('catering') }),
    );
  });

  it('behalten einen selbst eingetragenen Titel, auch wenn er wie die Kategorie heißt', async () => {
    await category('catering');
    const item = await untitled({ title: 'Essen und Getränke' });
    render(BudgetItemPage, { params: { id: item.id } });
    await fireEvent.click(screen.getByRole('button', { name: 'Bearbeiten' }));
    await fireEvent.input(screen.getByLabelText('Notiz'), { target: { value: 'Zehn Gänge' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(store.get('budgetItem', item.id)).toMatchObject({ title: 'Essen und Getränke', note: 'Zehn Gänge' }));
  });

  it('stehen auch in Terminlisten und unter den fälligen Zahlungen mit Namen', async () => {
    await category('catering');
    const item = await untitled({ dueDate: clock.today });
    render(AgendaList, { entries: [{ kind: 'payment', day: clock.today, item, rest: item.plan, currency: 'EUR' }] });
    expect(screen.getByText('Essen und Getränke')).toBeTruthy();
    render(BudgetScreen);
    expect(screen.getByRole('button', { name: 'Zahlung eintragen: Essen und Getränke' })).toBeTruthy();
  });
});

describe('Buchen nach dem Budget-Start', () => {
  const VENUE = templateCategoryId('venue');
  let vendorId: string;
  let open: BudgetItemRecord;

  beforeEach(async () => {
    await category('venue');
    const vendor = await store.create('vendor', {
      name: 'Saal Süd', phone: '', zalo: '', email: '', address: '', status: 'booked', notes: '', categoryId: VENUE,
    });
    vendorId = vendor.id;
    open = await store.create('budgetItem', { title: '', plan: 1200_00, currency: 'EUR', note: '', categoryId: VENUE });
  });

  const offer = (price: number, currency: 'EUR' | 'VND' = 'EUR'): Promise<OfferRecord> =>
    store.create('offer', { vendorId, title: 'Paket Eins', price, currency, values: [], note: '' });
  const book = async (price: number, currency: 'EUR' | 'VND' = 'EUR') => createBudgetItem(vendorId, await offer(price, currency));
  const ADJUSTED = 'Budgetposten angelegt, der Planwert für Saal und Location ist angepasst';
  const PLAIN = 'Budgetposten angelegt';

  it('zieht den Preis vom noch nicht verplanten Teil der Kategorie ab, die Summe bleibt', async () => {
    await book(1000_00);
    expect(store.get('budgetItem', open.id)?.plan).toBe(200_00);
    expect(total()).toBe(1200_00);
    expect(toast.current?.text).toBe(ADJUSTED);
  });

  it.each([1200_00, 1500_00])('entfernt den Rest, wenn nach %i Cent nichts übrig bleibt', async (price) => {
    await book(price);
    expect(items()).toMatchObject([{ title: 'Saal Süd', plan: price }]);
    expect(toast.current?.text).toBe(ADJUSTED);
  });

  it('rechnet eine andere Währung zum geltenden Kurs um', async () => {
    await setRate(25_000);
    await book(5_000_000, 'VND');
    expect(store.get('budgetItem', open.id)?.plan).toBe(1000_00);
  });

  it('lässt den Planwert ohne Kurs und bei Betrag 0 unverändert', async () => {
    await book(5_000_000, 'VND');
    expect(store.get('budgetItem', open.id)).toEqual(open);
    expect(toast.current?.text).toBe(PLAIN);
    await store.remove(items().find((item) => item.vendorId)!.id);
    await book(0);
    expect(store.get('budgetItem', open.id)).toEqual(open);
    expect(toast.current?.text).toBe(PLAIN);
  });

  it('zieht einen erst später eingetragenen Preis genauso ab, aber nur einmal', async () => {
    await createBudgetItem(vendorId, undefined);
    const booked = items().find((item) => item.vendorId)!;
    expect(total()).toBe(1200_00);
    render(BudgetItemPage, { params: { id: booked.id } });
    const enter = async (value: string) => {
      await fireEvent.click(screen.getByRole('button', { name: 'Bearbeiten' }));
      await fireEvent.input(screen.getByLabelText('Planbetrag'), { target: { value } });
      await fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    };
    await enter('1.000');
    expect(store.get('budgetItem', open.id)?.plan).toBe(200_00);
    expect(toast.current?.text).toBe('Der Planwert für Saal und Location ist angepasst');
    // Eine spätere Preisänderung ist keine neue Buchung.
    await enter('1.100');
    expect(store.get('budgetItem', open.id)?.plan).toBe(200_00);
  });

  it('rührt Posten mit Titel, mit Zahlung oder aus einer anderen Kategorie nicht an', async () => {
    await store.update('budgetItem', open.id, { title: 'Miete' });
    await category('music', 2);
    await store.create('budgetItem', { title: '', plan: 500_00, currency: 'EUR', note: '', categoryId: templateCategoryId('music') });
    const paid = await store.create('budgetItem', { title: '', plan: 700_00, currency: 'EUR', note: '', categoryId: VENUE });
    await store.create('payment', { budgetItemId: paid.id, amount: 1, currency: 'EUR', date: '2027-01-01', kind: 'deposit' });
    const before = items();
    await book(100_00);
    expect(items().slice(0, before.length)).toEqual(before);
    expect(toast.current?.text).toBe(PLAIN);
  });

  it('macht aus dem Rest eines Preises je Person einen festen Betrag', async () => {
    await store.update('budgetItem', open.id, { plan: 100_00, per: 'person' });
    // Ohne Gäste ergibt der Preis je Person noch nichts, wovon sich etwas abziehen ließe.
    await book(300_00);
    expect(store.get('budgetItem', open.id)).toMatchObject({ plan: 100_00, per: 'person' });
    await store.remove(items().find((item) => item.vendorId)!.id);
    await guest(9);
    await book(300_00);
    expect(store.get('budgetItem', open.id)?.plan).toBe(700_00);
    expect(store.get('budgetItem', open.id)?.per).toBeUndefined();
    expect(money(total(), 'EUR')).toBe(money(1000_00, 'EUR'));
  });

  it('zieht vom Essen ab, wenn der Saal beim Budget-Start ausgelassen wurde, und umgekehrt', async () => {
    const catering = await category('catering', 2);
    await store.remove(open.id);
    const food = await store.create(
      'budgetItem',
      { title: '', plan: 7950_00, currency: 'EUR', note: '', categoryId: catering.id },
      budgetIdForStart(catering.id),
    );
    await book(5000_00);
    expect(store.get('budgetItem', food.id)?.plan).toBe(2950_00);
    expect(toast.current?.text).toBe('Budgetposten angelegt, der Planwert für Essen und Getränke ist angepasst');
  });

  it('lässt das Essen in Ruhe, wenn der Saal einen eigenen Anteil hatte und der schon verbraucht ist', async () => {
    const catering = await category('catering', 2);
    await store.remove(open.id);
    const start = (id: string, plan: number) =>
      store.create('budgetItem', { title: '', plan, currency: 'EUR', note: '', categoryId: id }, budgetIdForStart(id));
    await start(VENUE, 500_00);
    const food = await start(catering.id, 7950_00);
    await book(500_00);
    await store.update('vendor', vendorId, { name: 'Saal Nord' });
    const second = await store.create('vendor', {
      name: 'Saal West', phone: '', zalo: '', email: '', address: '', status: 'booked', notes: '', categoryId: VENUE,
    });
    await createBudgetItem(second.id, await offer(900_00));
    expect(store.get('budgetItem', food.id)?.plan).toBe(7950_00);
    expect(toast.current?.text).toBe(PLAIN);
  });

  it.each([
    [2000_00, 'teilweise', 2400_00],
    [2400_00, 'ganz', 2400_00],
    [3000_00, 'mehr als ganz', 2400_00],
  ])('gibt %i Cent nach dem Löschen des Postens zurück (%s verbraucht)', async (price, _how, before) => {
    await store.remove(open.id);
    const start = await store.create(
      'budgetItem',
      { title: '', plan: before, currency: 'EUR', note: '', categoryId: VENUE },
      budgetIdForStart(VENUE),
    );
    await book(price);
    const booked = items().find((item) => item.vendorId)!;
    render(BudgetItemPage, { params: { id: booked.id } });
    await fireEvent.click(screen.getByRole('button', { name: 'Bearbeiten' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Löschen' }));
    await waitFor(() => expect(toast.current?.text).toBe('Gelöscht, der Planwert für Saal und Location ist angepasst'));
    expect(items()).toMatchObject([{ id: start.id, title: '', plan: before, currency: 'EUR', categoryId: VENUE }]);

    // „Rückgängig“ stellt beide her, wie sie waren; ein zweites Löschen gibt dasselbe wieder zurück.
    toast.current!.action!();
    await waitFor(() => expect(store.get('budgetItem', booked.id)?.plan).toBe(price));
    expect(total()).toBe(Math.max(price, before));
    await removeBudgetItem(store.get('budgetItem', booked.id)!);
    expect(items()).toMatchObject([{ id: start.id, plan: before }]);
  });

  it('gibt nichts zurück, wenn der offene Teil inzwischen ein eigener Posten ist oder die Kategorie fehlt', async () => {
    await book(1000_00);
    const booked = () => items().find((item) => item.vendorId)!;
    await store.update('budgetItem', open.id, { title: 'Dekoration im Saal' });
    await removeBudgetItem(booked());
    expect(items()).toMatchObject([{ id: open.id, plan: 200_00 }]);
    expect(toast.current?.text).toBe('Gelöscht');

    await store.update('budgetItem', open.id, { title: '' });
    await book(100_00);
    await store.remove(VENUE);
    await removeBudgetItem(booked());
    expect(items()).toMatchObject([{ id: open.id, plan: 100_00 }]);
  });

  it('weist beim Zurücknehmen der Buchung auf den Posten hin, der im Budget bleibt', async () => {
    await book(1000_00);
    render(VendorPage, { params: { id: vendorId } });
    await fireEvent.click(screen.getByRole('button', { name: /abgesagt/ }));
    await waitFor(() => expect(toast.current?.text).toBe('Der Budgetposten bleibt bestehen'));
    expect(toast.current?.actionLabel).toBe('Zum Posten');
    expect(items().filter((item) => item.vendorId)).toHaveLength(1);
  });
});

describe('Eigene Posten nach dem Budget-Start', () => {
  const ATTIRE = templateCategoryId('attire');
  let start: BudgetItemRecord;

  beforeEach(async () => {
    await category('attire', 3);
    start = await store.create(
      'budgetItem',
      { title: '', plan: 2400_00, currency: 'EUR', note: '', categoryId: ATTIRE },
      budgetIdForStart(ATTIRE),
    );
  });

  async function add(title: string, amount: string): Promise<void> {
    await fireEvent.click(screen.getByRole('button', { name: 'Posten hinzufügen' }));
    const form = within(screen.getByRole('dialog'));
    await fireEvent.input(form.getByLabelText('Titel'), { target: { value: title } });
    await fireEvent.input(form.getByLabelText('Planbetrag'), { target: { value: amount } });
    await fireEvent.change(form.getByLabelText('Kategorie'), { target: { value: ATTIRE } });
    await fireEvent.click(form.getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  }

  it('gehen vom Anteil ihrer Kategorie ab, die Summe bleibt', async () => {
    render(BudgetScreen);
    await add('Eheringe', '1.200');
    expect(items().map((item) => [item.title, item.plan])).toEqual([['', 1200_00], ['Eheringe', 1200_00]]);
    expect(toast.current?.text).toBe('Der Planwert für Kleidung und Ringe ist angepasst');
    // Der Rest ist als solcher zu erkennen, obwohl er wie die Kategorie heißt.
    const rest = screen.getAllByRole('listitem').find((entry) => entry.textContent!.includes('noch nicht verplant'))!;
    expect(rest.textContent).toContain('Kleidung und Ringe');

    await add('Áo dài', '500');
    expect(store.get('budgetItem', start.id)?.plan).toBe(700_00);
    expect(total()).toBe(2400_00);
  });

  it('kommen mit „Rückgängig“ obendrauf, ohne dass der neue Posten verloren geht', async () => {
    render(BudgetScreen);
    await add('Eheringe', '1.200');
    toast.current!.action!();
    await waitFor(() => expect(total()).toBe(3600_00));
    expect(store.get('budgetItem', start.id)?.plan).toBe(2400_00);
    // Danach gibt das Löschen auch nichts mehr zurück.
    await removeBudgetItem(items().find((item) => item.title === 'Eheringe')!);
    expect(total()).toBe(2400_00);
  });

  it('lassen den Planwert bei einem Betrag je Person ohne Gäste und ohne Kategorie stehen', async () => {
    const item = await store.create('budgetItem', { title: 'Torte', plan: 100_00, currency: 'EUR', note: '' });
    render(BudgetItemPage, { params: { id: item.id } });
    await fireEvent.click(screen.getByRole('button', { name: 'Bearbeiten' }));
    await fireEvent.input(screen.getByLabelText('Planbetrag'), { target: { value: '300' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(store.get('budgetItem', item.id)?.plan).toBe(300_00));
    expect(store.get('budgetItem', start.id)).toEqual(start);
  });
});

describe('Rahmen des Paars', () => {
  const frame = () => wedding()?.budget;
  const line = (text: RegExp) => screen.getByRole('button', { name: (name) => text.test(flat(name)) });
  const adoptPlan = async () => {
    render(BudgetScreen);
    await fireEvent.click(screen.getAllByRole('button', { name: (name) => flat(name) === '20.000 €' })[0]!);
    await fireEvent.click(screen.getByRole('button', { name: 'Als Plan übernehmen' }));
    await waitFor(() => expect(toast.current?.actionLabel).toBe('Rückgängig'));
  };

  it('bleibt nach dem Budget-Start stehen und verschwindet mit „Rückgängig“ wieder', async () => {
    await adoptPlan();
    expect(frame()).toEqual({ amount: 20_000_00, currency: 'EUR' });
    expect(flat(line(/Rahmen/).textContent)).toBe('Genau in eurem Rahmen von 20.000 €');
    toast.current!.action!();
    await waitFor(() => expect(frame()).toBeUndefined());
  });

  it('nimmt beim Zurücknehmen einen vorher genannten Rahmen nicht mit', async () => {
    await updateWedding({ budget: { amount: 500_000_000, currency: 'VND' } });
    render(BudgetScreen);
    // Das Feld kennt den Rahmen schon.
    expect((screen.getByLabelText('Gesamtbudget') as HTMLInputElement).value).toBe('500.000.000');
    await fireEvent.click(screen.getByRole('radio', { name: 'EUR' }));
    await fireEvent.click(screen.getAllByRole('button', { name: (name) => flat(name) === '10.000 €' })[0]!);
    await fireEvent.click(screen.getByRole('button', { name: 'Als Plan übernehmen' }));
    await waitFor(() => expect(frame()).toEqual({ amount: 10_000_00, currency: 'EUR' }));
    await waitFor(() => expect(toast.current?.actionLabel).toBe('Rückgängig'));
    toast.current!.action!();
    await waitFor(() => expect(frame()).toEqual({ amount: 500_000_000, currency: 'VND' }));
  });

  it('nennt, wie weit der Plan darüber oder darunter liegt', async () => {
    await adoptPlan();
    const extra = await store.create('budgetItem', { title: 'Feuerwerk', plan: 5600_00, currency: 'EUR', note: '' });
    await waitFor(() => expect(flat(line(/Rahmen/).textContent)).toBe('5.600 € über eurem Rahmen von 20.000 €'));
    await store.removeMany([extra.id, budgetIdForStart(templateCategoryId('other'))]);
    await waitFor(() => expect(flat(line(/Rahmen/).textContent)).toBe('600 € unter eurem Rahmen von 20.000 €'));
  });

  it('lässt sich auch ohne Budget-Start festlegen, ändern und entfernen', async () => {
    await store.create('budgetItem', { title: 'Torte', plan: 300_00, currency: 'EUR', note: '' });
    render(BudgetScreen);
    const enter = async (value: string) => {
      const form = within(await screen.findByRole('dialog', { name: 'Euer Rahmen' }));
      await fireEvent.input(form.getByLabelText('Gesamtbudget'), { target: { value } });
      await fireEvent.click(form.getByRole('button', { name: 'Speichern' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    };
    await fireEvent.click(line(/Gesamtbudget festlegen/));
    await enter('1.000');
    expect(frame()).toEqual({ amount: 1000_00, currency: 'EUR' });
    await fireEvent.click(line(/700 € unter eurem Rahmen/));
    await enter('250');
    await fireEvent.click(line(/50 € über eurem Rahmen/));
    await fireEvent.click(screen.getByRole('button', { name: 'Rahmen entfernen' }));
    await waitFor(() => expect(frame()).toBeUndefined());
    expect(line(/Gesamtbudget festlegen/)).toBeTruthy();
  });

  it('bestimmt, solange niemand umschaltet, die große Währung und die eines neuen Postens', async () => {
    budgetView.currency = undefined;
    await setRate(25_000);
    await updateWedding({ budget: { amount: 500_000_000, currency: 'VND' } });
    await store.create('budgetItem', { title: 'Torte', plan: 300_00, currency: 'EUR', note: '' });
    render(BudgetScreen);
    expect(flat(screen.getByRole('group', { name: 'Zusammenfassung' }).textContent)).toMatch(/^Plan ?7\.500\.000 ₫/);
    const inDong = () => within(screen.getByRole('dialog')).getByRole('radio', { name: 'VND' }).getAttribute('aria-checked');
    await fireEvent.click(screen.getByRole('button', { name: 'Posten hinzufügen' }));
    expect(inDong()).toBe('true');
    await fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await fireEvent.click(screen.getByRole('button', { name: /VND/ }));
    await fireEvent.click(screen.getByRole('button', { name: 'Posten hinzufügen' }));
    expect(inDong()).toBe('false');
  });

  it('vergleicht verschiedene Währungen nur mit Kurs', async () => {
    await updateWedding({ budget: { amount: 1000_00, currency: 'EUR' } });
    await store.create('budgetItem', { title: 'Torte', plan: 5_000_000, currency: 'VND', note: '' });
    render(BudgetScreen);
    expect(flat(line(/Rahmen/).textContent)).toBe('Euer Rahmen: 1.000 €');
    await setRate(25_000);
    await waitFor(() => expect(flat(line(/Rahmen/).textContent)).toBe('800 € unter eurem Rahmen von 1.000 €'));
  });
});
