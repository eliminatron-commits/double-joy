import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clock } from '../../src/lib/clock.svelte';
import { itemTitle, plannedItems, updateWedding, wedding } from '../../src/lib/data.svelte';
import { store } from '../../src/lib/db/store.svelte';
import { formatMoney } from '../../src/lib/i18n/format';
import { applyLocale } from '../../src/lib/i18n/index.svelte';
import { headcount } from '../../src/lib/model/headcount';
import { budgetIdForStart, templateCategoryId } from '../../src/lib/model/ids';
import { openPayments } from '../../src/lib/model/instalments';
import type { BudgetItemRecord, DataOf, OfferRecord } from '../../src/lib/model/types';
import { TEMPLATE_CATEGORIES } from '../../src/lib/template/template';
import { currentPage, push, resetNav } from '../../src/lib/ui/nav.svelte';
import { toast } from '../../src/lib/ui/toast.svelte';
import BudgetItemPage from '../../src/screens/budget/BudgetItemPage.svelte';
import BudgetScreen from '../../src/screens/budget/BudgetScreen.svelte';
import { removeBudgetItem } from '../../src/screens/budget/open-part';
import { budgetView } from '../../src/screens/budget/view.svelte';
import AgendaList from '../../src/screens/calendar/AgendaList.svelte';
import { createBudgetItem } from '../../src/screens/vendors/booking.svelte';
import VendorPage from '../../src/screens/vendors/VendorPage.svelte';

let n = 0;
/** Fest, damit die Zahlungen vom 1. Januar 2027 geleistet und die Fristen ab Februar noch offen sind. */
const TODAY = '2027-01-15';
const realToday = clock.today;
const flat = (text: string | null) => (text ?? '').replace(/\s+/g, ' ').trim();
const money = (minor: number, currency: 'EUR' | 'VND') => flat(formatMoney(minor, currency));
/** Die Posten, wie das Paar sie sieht: mit ausgerechneten Beträgen und ohne verbrauchte Anteile. */
const items = () => plannedItems();
const total = () => items().reduce((sum, item) => sum + item.plan, 0);
/** Was von einem Anteil noch nicht verplant ist. */
const rest = (share: BudgetItemRecord) => items().find((item) => item.id === share.id)?.plan ?? 0;

beforeEach(async () => {
  n += 1;
  clock.today = TODAY;
  await store.init({ dbName: `budget-start-${n}` });
  budgetView.currency = 'EUR';
  budgetView.open = [];
  Object.assign(budgetView.starter, { amount: null, currency: 'EUR', off: [] });
  toast.current = undefined;
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  clock.today = realToday;
  vi.unstubAllGlobals();
  applyLocale('de');
});

const category = (tpl: string, order = 1) =>
  store.create('category', { name: '', tpl, order }, templateCategoryId(tpl));
const guest = (companions: number) =>
  store.create('guest', { name: 'Gast Eins', side: 'both', household: '', status: 'yes', companions, note: '', fromGermany: false });
const setRate = (rate: number) =>
  store.setMeta('rate', { rate, sourceDate: new Date().toISOString().slice(0, 10), fetchedAt: Date.now(), source: 'Test' });

/** Ein Anteil, wie ihn der Budget-Start anlegt. */
const startItem = (categoryId: string, plan: number) =>
  store.create('budgetItem', { title: '', plan, currency: 'EUR', note: '', categoryId }, budgetIdForStart(categoryId));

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
    render(AgendaList, {
      entries: [
        { kind: 'payment', day: clock.today, dueDate: clock.today, key: item.id, item, rest: item.plan, currency: 'EUR' },
      ],
    });
    expect(screen.getByText('Essen und Getränke')).toBeTruthy();
    render(BudgetScreen);
    expect(screen.getByRole('button', { name: 'Als bezahlt eintragen: Essen und Getränke' })).toBeTruthy();
  });
});

describe('Buchen nach dem Budget-Start', () => {
  const VENUE = templateCategoryId('venue');
  let vendorId: string;
  let share: BudgetItemRecord;

  beforeEach(async () => {
    await category('venue');
    const vendor = await store.create('vendor', {
      name: 'Saal Süd', phone: '', zalo: '', email: '', address: '', status: 'booked', notes: '', categoryId: VENUE,
    });
    vendorId = vendor.id;
    share = await startItem(VENUE, 1200_00);
  });

  const offer = (price: number, currency: 'EUR' | 'VND' = 'EUR'): Promise<OfferRecord> =>
    store.create('offer', { vendorId, title: 'Paket Eins', price, currency, values: [], note: '' });
  const book = async (price: number, currency: 'EUR' | 'VND' = 'EUR') => createBudgetItem(vendorId, await offer(price, currency));
  const booked = () => items().find((item) => item.vendorId)!;
  const ADJUSTED = 'Budgetposten angelegt, der Planwert für Saal und Location ist angepasst';
  const PLAIN = 'Budgetposten angelegt';

  it('zieht den Preis vom noch nicht verplanten Teil der Kategorie ab, die Summe bleibt', async () => {
    await book(1000_00);
    expect(rest(share)).toBe(200_00);
    expect(total()).toBe(1200_00);
    expect(toast.current?.text).toBe(ADJUSTED);
    // Der Anteil selbst bleibt, wie er ist: Beim Abgleich gibt es nichts, was auseinanderlaufen könnte.
    expect(store.get('budgetItem', share.id)).toEqual(share);
  });

  it.each([1200_00, 1500_00])('zeigt keinen Rest mehr, wenn nach %i Cent nichts übrig bleibt', async (price) => {
    await book(price);
    expect(items()).toMatchObject([{ title: 'Saal Süd', plan: price }]);
    expect(toast.current?.text).toBe(ADJUSTED);
  });

  it('rechnet eine andere Währung zum geltenden Kurs um', async () => {
    await setRate(25_000);
    await book(5_000_000, 'VND');
    expect(rest(share)).toBe(1000_00);
  });

  it('lässt den Planwert ohne Kurs und bei Betrag 0 unverändert; mit dem Kurs stimmt er von selbst', async () => {
    await book(5_000_000, 'VND');
    expect(rest(share)).toBe(1200_00);
    expect(toast.current?.text).toBe(PLAIN);
    await setRate(25_000);
    expect(rest(share)).toBe(1000_00);
    await store.remove(booked().id);
    await book(0);
    expect(rest(share)).toBe(1200_00);
    expect(toast.current?.text).toBe(PLAIN);
  });

  it('folgt jeder Preisänderung, auch über 0, und zählt den Preis immer genau einmal', async () => {
    await createBudgetItem(vendorId, undefined);
    expect(total()).toBe(1200_00);
    render(BudgetItemPage, { params: { id: booked().id } });
    const enter = async (value: string) => {
      toast.current = undefined;
      await fireEvent.click(screen.getByRole('button', { name: 'Bearbeiten' }));
      await fireEvent.input(screen.getByLabelText('Planbetrag'), { target: { value } });
      await fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    };
    await enter('1.000');
    expect(rest(share)).toBe(200_00);
    expect(toast.current?.text).toBe('Der Planwert für Saal und Location ist angepasst');
    // Eine spätere Preisänderung ist keine Neuigkeit mehr, der Rest stimmt trotzdem.
    await enter('1.100');
    expect(rest(share)).toBe(100_00);
    expect(toast.current).toBeUndefined();
    await enter('0');
    expect(rest(share)).toBe(1200_00);
    await enter('1.000');
    expect([rest(share), total()]).toEqual([200_00, 1200_00]);
  });

  it('rührt Posten mit Titel und Anteile anderer Kategorien nicht an', async () => {
    await store.update('budgetItem', share.id, { title: 'Miete' });
    await category('music', 2);
    await startItem(templateCategoryId('music'), 500_00);
    const before = items();
    await book(100_00);
    expect(items().slice(0, before.length)).toEqual(before);
    expect(toast.current?.text).toBe(PLAIN);
  });

  it('zeigt den Anteil weiter, solange eine Zahlung daran hängt, und zählt trotzdem nichts doppelt', async () => {
    // Ohne Kurs: Die Anzahlung in Đồng lässt sich nicht mit dem Anteil in Euro vergleichen.
    await store.create('payment', { budgetItemId: share.id, amount: 5_000_000, currency: 'VND', date: '2027-01-01', kind: 'deposit' });
    await book(500_00);
    expect([rest(share), total()]).toEqual([700_00, 1200_00]);
    await store.update('budgetItem', booked().id, { plan: 1200_00 });
    expect(items().map((item) => [item.id, item.plan])).toContainEqual([share.id, 0]);
    expect(total()).toBe(1200_00);
    render(BudgetScreen);
    expect(flat(screen.getByRole('group', { name: 'Zusammenfassung' }).textContent)).toContain('5.000.000 ₫');
    await removeBudgetItem(booked());
    expect(rest(share)).toBe(1200_00);
  });

  it('gilt auch für einen Anteil je Person', async () => {
    await store.update('budgetItem', share.id, { plan: 100_00, per: 'person' });
    await guest(9);
    await book(300_00);
    expect(rest(share)).toBe(700_00);
    expect(total()).toBe(1000_00);
    // Ohne Gäste ergibt der Anteil noch nichts, ist aber nicht verbraucht.
    const guests = store.list('guest').map(({ id }) => id);
    await store.removeMany(guests);
    expect(items().map((item) => [item.id, item.plan])).toContainEqual([share.id, 0]);
    await guest(9);
    // „10 × 100 €“ ergäbe den gezeigten Rest nicht.
    render(BudgetItemPage, { params: { id: share.id } });
    expect(flat(document.body.textContent)).toContain('300,00 € von 1.000,00 € sind schon verplant');
    expect(flat(document.body.textContent)).not.toContain('10 ×');
  });

  describe('Saal und Essen zusammen', () => {
    let food: BudgetItemRecord;

    beforeEach(async () => {
      const catering = await category('catering', 2);
      food = await startItem(catering.id, 7950_00);
    });

    it.each(['beim ersten Mal', 'nach „Rückgängig“'])(
      'zieht vom Essen ab, wenn der Saal beim Budget-Start %s ausgelassen wurde',
      async (when) => {
        await store.removeMany([share.id, food.id]);
        render(BudgetScreen);
        await fireEvent.click(screen.getAllByRole('button', { name: (name) => flat(name) === '20.000 €' })[0]!);
        const adoptPlan = () => fireEvent.click(screen.getByRole('button', { name: 'Als Plan übernehmen' }));
        if (when !== 'beim ersten Mal') {
          await adoptPlan();
          await waitFor(() => expect(total()).toBe(20_000_00));
          await waitFor(() => expect(toast.current?.actionLabel).toBe('Rückgängig'));
          toast.current!.action!();
          await waitFor(() => expect(items()).toEqual([]));
        }
        await fireEvent.click(screen.getByRole('switch', { name: 'Saal und Location' }));
        await adoptPlan();
        await waitFor(() => expect(total()).toBe(20_000_00));
        const before = rest(food);
        await book(5000_00);
        expect(rest(food)).toBe(before - 5000_00);
        expect(total()).toBe(20_000_00);
        expect(toast.current?.text).toBe('Budgetposten angelegt, der Planwert für Essen und Getränke ist angepasst');
      },
    );

    it('nimmt beim Löschen des übrigen Saal-Anteils nur diesen Rest aus dem Plan', async () => {
      await book(1000_00);
      expect(total()).toBe(1200_00 + 7950_00);
      await removeBudgetItem(store.get('budgetItem', share.id)!);
      expect([rest(food), total()]).toEqual([7950_00, 1000_00 + 7950_00]);
    });

    it('lässt das Essen in Ruhe, wenn der Saal einen eigenen Anteil hat, auch wenn der schon verbraucht ist', async () => {
      await book(1200_00);
      const second = await store.create('vendor', {
        name: 'Saal West', phone: '', zalo: '', email: '', address: '', status: 'booked', notes: '', categoryId: VENUE,
      });
      await createBudgetItem(second.id, await offer(900_00));
      expect(rest(food)).toBe(7950_00);
      expect(toast.current?.text).toBe(PLAIN);
    });

    it('lässt das Essen in Ruhe, wenn der Anteil des Saals einen eigenen Titel bekommen hat', async () => {
      await store.update('budgetItem', share.id, { title: 'Miete' });
      await book(900_00);
      expect(rest(food)).toBe(7950_00);
      expect(total()).toBe(1200_00 + 900_00 + 7950_00);
    });
  });

  it.each([
    [2000_00, 'teilweise'],
    [2400_00, 'ganz'],
    [3000_00, 'mehr als ganz'],
  ])('gibt %i Cent nach dem Löschen des Postens zurück (%s verbraucht), samt Fälligkeit und Notiz', async (price) => {
    await store.update('budgetItem', share.id, { plan: 2400_00, dueDate: '2027-03-01', note: 'Zwei Raten' });
    await book(price);
    const own = booked();
    render(BudgetItemPage, { params: { id: own.id } });
    await fireEvent.click(screen.getByRole('button', { name: 'Bearbeiten' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Löschen' }));
    await waitFor(() => expect(toast.current?.text).toBe('Gelöscht, der Planwert für Saal und Location ist angepasst'));
    expect(items()).toMatchObject([{ id: share.id, plan: 2400_00, dueDate: '2027-03-01', note: 'Zwei Raten' }]);

    toast.current!.action!();
    await waitFor(() => expect(store.get('budgetItem', own.id)?.plan).toBe(price));
    expect(total()).toBe(Math.max(price, 2400_00));
  });

  it('meldet beim Löschen keinen angepassten Planwert, wenn sich keiner ändert', async () => {
    await book(1000_00);
    await store.update('budgetItem', share.id, { title: 'Dekoration im Saal' });
    await removeBudgetItem(booked());
    expect(items()).toMatchObject([{ id: share.id, plan: 1200_00 }]);
    expect(toast.current?.text).toBe('Gelöscht');
  });

  it('schließt die Seite des Anteils, sobald er ganz verplant ist, aber nie mitten in einer Eingabe', async () => {
    resetNav();
    push('budgetItem', { id: share.id });
    render(BudgetItemPage, { params: { id: share.id } });
    await fireEvent.click(screen.getByRole('button', { name: 'Bearbeiten' }));
    await fireEvent.input(screen.getByLabelText('Planbetrag'), { target: { value: '2.000' } });
    // Das andere iPhone bucht den Saal währenddessen.
    await book(1200_00);
    expect(currentPage()?.name).toBe('budgetItem');
    await fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(rest(share)).toBe(2000_00));
    expect(currentPage()?.name).toBe('budgetItem');

    await store.update('budgetItem', booked().id, { plan: 3200_00 });
    await waitFor(() => expect(currentPage()).toBeUndefined());
  });

  it('bleibt nach „Rest 0“ auch bei einem anderen Kurs weg', async () => {
    await setRate(25_000);
    await book(25_000_000, 'VND');
    render(BudgetItemPage, { params: { id: share.id } });
    await fireEvent.click(screen.getByRole('button', { name: 'Bearbeiten' }));
    await fireEvent.input(screen.getByLabelText('Planbetrag'), { target: { value: '0' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(items()).toHaveLength(1));
    await setRate(25_100);
    expect(items()).toHaveLength(1);
  });

  it('steht mit der Frist des Anteils da, ob er ihn ganz aufbraucht oder nicht', async () => {
    await store.update('budgetItem', share.id, { dueDate: '2027-03-01' });
    await book(1200_00);
    expect(items()).toMatchObject([{ vendorId, dueDate: '2027-03-01' }]);
    await store.update('budgetItem', booked().id, { plan: 700_00 });
    expect(items()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ vendorId, plan: 700_00, dueDate: '2027-03-01' }),
        expect.objectContaining({ id: share.id, plan: 500_00, dueDate: '2027-03-01' }),
      ]),
    );
  });

  it('zieht den Budgetposten mit, wenn der Dienstleister erst danach seine Kategorie bekommt', async () => {
    await store.update('vendor', vendorId, { categoryId: undefined });
    await book(700_00);
    expect(total()).toBe(1900_00);
    render(VendorPage, { params: { id: vendorId } });
    await fireEvent.click(screen.getByRole('button', { name: 'Bearbeiten' }));
    await fireEvent.change(screen.getByLabelText('Kategorie'), { target: { value: VENUE } });
    await fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(total()).toBe(1200_00));
    expect(toast.current?.text).toBe('Der Planwert für Saal und Location ist angepasst');
  });

  it('gibt die Frist beim Wechsel des Dienstleisters in eine Kategorie weiter, deren Anteil er ganz aufbraucht', async () => {
    await store.update('vendor', vendorId, { categoryId: undefined });
    await store.update('budgetItem', share.id, { dueDate: '2027-06-01' });
    await book(1500_00);
    render(VendorPage, { params: { id: vendorId } });
    await fireEvent.click(screen.getByRole('button', { name: 'Bearbeiten' }));
    await fireEvent.change(screen.getByLabelText('Kategorie'), { target: { value: VENUE } });
    await fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(items()).toMatchObject([{ vendorId, dueDate: '2027-06-01' }]));
  });

  it('fragt auch nach Zahlungen auf einen Anteil, der die Kategorie nur mit abdeckt', async () => {
    const food = await category('catering', 2);
    await store.remove(share.id);
    const meal = await startItem(food.id, 7000_00);
    await store.update('budgetItem', meal.id, { includes: VENUE });
    await store.create('payment', { budgetItemId: meal.id, amount: 7000_00, currency: 'EUR', date: '2027-01-01', kind: 'rest', settles: { plan: 7000_00 } });
    await offer(3000_00);
    render(VendorPage, { params: { id: vendorId } });
    await fireEvent.click(screen.getByRole('button', { name: 'Budgetposten anlegen' }));
    const picker = within(await screen.findByRole('dialog', { name: 'Budgetposten anlegen' }));
    expect(picker.getByRole('switch', { name: /Essen und Getränke/ })).toBeTruthy();
    await fireEvent.click(picker.getByRole('button', { name: /Paket Eins/ }));
    await waitFor(() => expect([rest(meal), total()]).toEqual([4000_00, 7000_00]));
  });

  describe('mit einer Anzahlung auf den Anteil', () => {
    const paidBy = (id: string) => store.list('payment').filter((payment) => payment.budgetItemId === id).map(({ amount }) => amount);

    beforeEach(async () => {
      await store.create('payment', { budgetItemId: share.id, amount: 300_00, currency: 'EUR', date: '2027-01-01', kind: 'deposit' });
      await store.update('budgetItem', share.id, { dueDate: '2027-03-01' });
      await offer(1000_00);
    });

    const openPicker = async () => {
      render(VendorPage, { params: { id: vendorId } });
      await fireEvent.click(screen.getByRole('button', { name: 'Budgetposten anlegen' }));
      return within(await screen.findByRole('dialog', { name: 'Budgetposten anlegen' }));
    };

    it('fragt beim Buchen, ob sie dazugehört, und nimmt sie samt Frist mit', async () => {
      const picker = await openPicker();
      expect(picker.getByRole('switch', { name: (name) => flat(name) === 'Zahlungen von „Saal und Location“ übernehmen (300,00 €)' })).toBeTruthy();
      await fireEvent.click(picker.getByRole('button', { name: /Paket Eins/ }));
      await waitFor(() => expect(toast.current?.text).toBe('Budgetposten angelegt, die Zahlungen gehören jetzt dazu'));
      expect(booked()).toMatchObject({ plan: 1000_00, dueDate: '2027-03-01' });
      expect([paidBy(booked().id), paidBy(share.id)]).toEqual([[300_00], []]);
      expect([rest(share), total()]).toEqual([200_00, 1200_00]);
      expect(flat(document.body.textContent)).toContain('300,00 € von 1.000,00 € bezahlt');
    });

    it('lässt sie auf Wunsch, wo sie ist, und meldet dort keine Überschreitung', async () => {
      const picker = await openPicker();
      await fireEvent.click(picker.getByRole('switch'));
      await fireEvent.click(picker.getByRole('button', { name: /Paket Eins/ }));
      await waitFor(() => expect(booked()).toBeDefined());
      expect(paidBy(share.id)).toEqual([300_00]);
      expect([rest(share), total()]).toEqual([200_00, 1200_00]);
      cleanup();
      budgetView.open = [VENUE];
      render(BudgetScreen);
      expect(document.body.textContent).not.toContain('über dem Plan');
      cleanup();
      render(BudgetItemPage, { params: { id: share.id } });
      expect(document.body.textContent).not.toContain('Über dem Plan');
    });

    it('bietet auch ohne Angebot den bisherigen Plan an', async () => {
      await store.removeMany(store.list('offer').map(({ id }) => id));
      const picker = await openPicker();
      await fireEvent.click(picker.getByRole('button', { name: /Wie bisher geplant/ }));
      await waitFor(() => expect(items()).toHaveLength(1));
      expect(items()).toMatchObject([{ vendorId, plan: 1200_00, dueDate: '2027-03-01' }]);
      expect(paidBy(booked().id)).toEqual([300_00]);
    });
  });

  it('rechnet die Schnellwahl beim Dienstleister mit dem ganzen Preis, nicht mit dem je Person', async () => {
    await createBudgetItem(vendorId, undefined);
    await store.update('budgetItem', booked().id, { plan: 50_00, per: 'person' });
    await guest(99);
    render(VendorPage, { params: { id: vendorId } });
    await fireEvent.click(screen.getByRole('button', { name: 'Zahlung hinzufügen' }));
    await fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Hälfte' }));
    expect((screen.getByLabelText('Betrag') as HTMLInputElement).value).toBe('2.500,00');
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
  const OTHER = templateCategoryId('other');
  let start: BudgetItemRecord;

  beforeEach(async () => {
    await category('attire', 3);
    await category('other', 4);
    start = await startItem(ATTIRE, 2400_00);
  });

  async function add(title: string, amount: string, basis = 'gesamt'): Promise<void> {
    await fireEvent.click(screen.getByRole('button', { name: 'Posten hinzufügen' }));
    const form = within(screen.getByRole('dialog'));
    await fireEvent.input(form.getByLabelText('Titel'), { target: { value: title } });
    await fireEvent.click(form.getByRole('radio', { name: basis }));
    await fireEvent.input(form.getByLabelText('Planbetrag'), { target: { value: amount } });
    await fireEvent.change(form.getByLabelText('Kategorie'), { target: { value: ATTIRE } });
    await fireEvent.click(form.getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  }

  /** Öffnet das Formular eines Postens, ändert ein Feld und speichert. */
  async function edit(id: string, change: () => Promise<unknown>): Promise<void> {
    const { unmount } = render(BudgetItemPage, { params: { id } });
    await fireEvent.click(screen.getByRole('button', { name: 'Bearbeiten' }));
    await change();
    await fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    unmount();
  }
  const planField = () => screen.getByLabelText('Planbetrag') as HTMLInputElement;

  it('gehen vom Anteil ihrer Kategorie ab, die Summe bleibt', async () => {
    render(BudgetScreen);
    await add('Eheringe', '1.200');
    expect(items().map((item) => [item.title, item.plan])).toEqual([['', 1200_00], ['Eheringe', 1200_00]]);
    expect(toast.current?.text).toBe('Der Planwert für Kleidung und Ringe ist angepasst');
    // Der Rest ist als solcher zu erkennen, obwohl er wie die Kategorie heißt.
    const row = screen.getAllByRole('listitem').find((entry) => entry.textContent!.includes('noch nicht verplant'))!;
    expect(row.textContent).toContain('Kleidung und Ringe');

    await add('Áo dài', '500');
    expect(rest(start)).toBe(700_00);
    expect(total()).toBe(2400_00);
  });

  it('zählen auch je Person nur einmal, wenn die Gäste erst später kommen', async () => {
    render(BudgetScreen);
    await add('Schals', '20', 'je Person');
    expect(total()).toBe(2400_00);
    await guest(79);
    expect(rest(start)).toBe(800_00);
    expect(total()).toBe(2400_00);
  });

  it('gehören nach dem Einordnen in eine andere Kategorie zu deren Anteil', async () => {
    const other = await startItem(OTHER, 600_00);
    const dress = await store.create('budgetItem', { title: 'Brautkleid', plan: 1500_00, currency: 'EUR', note: '' });
    expect(total()).toBe(4500_00);
    const move = (to: string) => () => fireEvent.change(screen.getByLabelText('Kategorie'), { target: { value: to } });
    await edit(dress.id, move(OTHER));
    expect([rest(start), rest(other), total()]).toEqual([2400_00, 0, 3900_00]);
    expect(toast.current?.text).toBe('Der Planwert für Sonstiges ist angepasst');
    await edit(dress.id, move(ATTIRE));
    expect([rest(start), rest(other), total()]).toEqual([900_00, 600_00, 3000_00]);
    expect(toast.current?.text).toBe('Der Planwert für Kleidung und Ringe ist angepasst');
  });

  describe('Ist der Rest des Anteils ganz bezahlt', () => {
    let scarves: BudgetItemRecord;

    beforeEach(async () => {
      await guest(49);
      await store.update('budgetItem', start.id, { dueDate: clock.today });
      scarves = await store.create('budgetItem', { title: 'Schals', plan: 20_00, per: 'person', currency: 'EUR', note: '', categoryId: ATTIRE });
      await payRest('1.400,00 €');
    });
    const payRest = async (amount: string) => {
      const { unmount } = render(BudgetItemPage, { params: { id: start.id } });
      await fireEvent.click(screen.getByRole('button', { name: 'Zahlung hinzufügen' }));
      await fireEvent.click(screen.getByRole('button', { name: (name) => flat(name) === `Rest: ${amount}` }));
      await fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      unmount();
    };
    /** Öffnet die Zahlung, tippt auf den Knopf und wartet, bis das Blatt zu ist. */
    const inPayment = async (button: string, change?: () => Promise<unknown>) => {
      const { unmount } = render(BudgetItemPage, { params: { id: start.id } });
      await fireEvent.click(screen.getByRole('button', { name: (name) => flat(name).includes(money(store.list('payment')[0]!.amount, 'EUR')) }));
      await change?.();
      await fireEvent.click(await screen.findByRole('button', { name: button }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      unmount();
    };
    const veil = () => store.create('budgetItem', { title: 'Schleier', plan: 100_00, currency: 'EUR', note: '', categoryId: ATTIRE });
    /** Was am Anteil selbst noch fällig ist; die übrigen Posten erben seine Frist. */
    const due = () =>
      openPayments(items(), store.list('payment'), headcount(store.list('guest')), undefined).filter(({ item }) => item.id === start.id);

    it('macht eine Absage daraus keinen neuen fälligen Betrag', async () => {
      expect([rest(start), total(), due()]).toEqual([1400_00, 2400_00, []]);
      await store.update('guest', store.list('guest')[0]!.id, { companions: 48 });
      expect([rest(start), total(), due()]).toEqual([1400_00, 2380_00, []]);
    });

    it('kommen weitere Posten obendrauf: Das Geld ist ausgegeben', async () => {
      await veil();
      expect(total()).toBe(2500_00);
    });

    it('ist er wieder offen, sobald die Zahlung gelöscht wird, und nach „Rückgängig“ wieder abgeschlossen', async () => {
      await veil();
      await inPayment('Löschen');
      expect([rest(start), total()]).toEqual([1300_00, 2400_00]);
      toast.current!.action!();
      await waitFor(() => expect(store.list('payment')).toHaveLength(1));
      expect([rest(start), total(), due()]).toEqual([1400_00, 2500_00, []]);
    });

    it('ist er wieder offen, wenn die Zahlung kleiner wird', async () => {
      await inPayment('Speichern', () => fireEvent.input(screen.getByLabelText('Betrag'), { target: { value: '1.000' } }));
      await veil();
      expect([rest(start), total()]).toEqual([1300_00, 2400_00]);
      expect(due()).toMatchObject([{ rest: 300_00 }]);
    });

    it('öffnet ein höherer Betrag im Formular ihn wieder: Weitere Posten gehen davon ab', async () => {
      await edit(start.id, () => fireEvent.input(planField(), { target: { value: '2.000' } }));
      await veil();
      expect([rest(start), total()]).toEqual([1900_00, 3000_00]);
      expect(due()).toMatchObject([{ rest: 500_00 }]);
    });

    it('gilt der eingetippte Betrag auch dann, wenn der ganze Anteil dadurch wieder der alte ist', async () => {
      await store.update('budgetItem', scarves.id, { plan: 16_00 });
      expect([rest(start), total()]).toEqual([1400_00, 2200_00]);
      await edit(start.id, () => fireEvent.input(planField(), { target: { value: '1.600' } }));
      expect([rest(start), total()]).toEqual([1600_00, 2400_00]);
    });

    it('bleibt er „je Person“ gespeichert und zählt nach dem Löschen der Zahlung wieder je Person', async () => {
      await store.removeMany([scarves.id, ...store.list('payment').map(({ id }) => id)]);
      await store.update('budgetItem', start.id, { plan: 50_00, per: 'person' });
      await payRest('2.500,00 €');
      await veil();
      expect(total()).toBe(2600_00);
      await store.update('guest', store.list('guest')[0]!.id, { companions: 39 });
      expect([total(), due()]).toEqual([2600_00, []]);
      await inPayment('Löschen');
      expect([rest(start), total()]).toEqual([1900_00, 2000_00]);
    });

    it('wird er beim Übernehmen der Zahlungen wieder der ganze Anteil', async () => {
      const vendor = await store.create('vendor', {
        name: 'Schneiderei Eins', phone: '', zalo: '', email: '', address: '', status: 'booked', notes: '', categoryId: ATTIRE,
      });
      await createBudgetItem(vendor.id, { price: 1100_00, currency: 'EUR' }, true);
      expect([rest(start), rest(scarves), total()]).toEqual([300_00, 1000_00, 2400_00]);
    });
  });

  it('schließt ein bloßes Speichern der Zahlung keinen Anteil ab, auf den mehr gezahlt ist als sein Rest', async () => {
    await store.create('payment', { budgetItemId: start.id, amount: 1000_00, currency: 'EUR', date: '2027-01-01', kind: 'deposit' });
    await store.create('budgetItem', { title: 'Eheringe', plan: 1800_00, currency: 'EUR', note: '', categoryId: ATTIRE });
    render(BudgetItemPage, { params: { id: start.id } });
    await fireEvent.click(screen.getByRole('button', { name: (name) => flat(name).includes('1.000,00 €') }));
    await fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.body.textContent).not.toContain('Über dem Plan');
    await store.create('budgetItem', { title: 'Schleier', plan: 100_00, currency: 'EUR', note: '', categoryId: ATTIRE });
    expect([rest(start), total()]).toEqual([500_00, 2400_00]);
  });

  it('zeigen im Formular die Frist ihres Anteils, gespeichert wird nur eine eigene', async () => {
    await store.update('budgetItem', start.id, { dueDate: '2027-06-01' });
    const rings = await store.create('budgetItem', { title: 'Eheringe', plan: 2400_00, currency: 'EUR', note: '' });
    const dueField = () => screen.getByLabelText('Fällig am (optional)') as HTMLInputElement;
    await edit(rings.id, async () => {
      expect(dueField().value).toBe('');
      await fireEvent.change(screen.getByLabelText('Kategorie'), { target: { value: ATTIRE } });
      expect(dueField().value).toBe('2027-06-01');
      expect(document.body.textContent).toContain('Frist von „Kleidung und Ringe“');
    });
    expect(store.get('budgetItem', rings.id)?.dueDate).toBeUndefined();
    expect(items()).toMatchObject([{ id: rings.id, dueDate: '2027-06-01' }]);
    await edit(rings.id, () => fireEvent.input(dueField(), { target: { value: '2027-02-01' } }));
    expect(items()).toMatchObject([{ id: rings.id, dueDate: '2027-02-01' }]);
  });

  describe('Im Formular des Anteils', () => {
    beforeEach(async () => {
      await store.create('budgetItem', { title: 'Eheringe', plan: 1000_00, currency: 'EUR', note: '', categoryId: ATTIRE });
    });

    it('steht, was noch nicht verplant ist; geändert wird genau dieser Rest', async () => {
      await edit(start.id, async () => {
        expect(planField().value).toBe('1.400,00');
        await fireEvent.input(planField(), { target: { value: '2.000' } });
      });
      expect([rest(start), total()]).toEqual([2000_00, 3000_00]);
    });

    it('ändert eine Notiz den Anteil nicht', async () => {
      await edit(start.id, () => fireEvent.input(screen.getByLabelText('Notiz'), { target: { value: 'Maß nehmen' } }));
      expect(store.get('budgetItem', start.id)).toMatchObject({ plan: 2400_00, note: 'Maß nehmen' });
    });

    it('macht ein eigener Titel aus dem Rest einen gewöhnlichen Posten, die Summe bleibt', async () => {
      await edit(start.id, () => fireEvent.input(screen.getByLabelText('Titel'), { target: { value: 'Anzug' } }));
      expect(store.get('budgetItem', start.id)).toMatchObject({ title: 'Anzug', plan: 1400_00 });
      expect(total()).toBe(2400_00);
    });

    it('gilt der Betrag in der anderen Währung wieder für den Rest', async () => {
      await setRate(25_000);
      await edit(start.id, async () => {
        await fireEvent.click(screen.getByRole('radio', { name: 'VND' }));
        await fireEvent.input(planField(), { target: { value: '50.000.000' } });
      });
      expect(rest(start)).toBe(50_000_000);
      expect(store.get('budgetItem', start.id)).toMatchObject({ plan: 75_000_000, currency: 'VND' });
    });

    it('belegt die Zahlung mit dem Rest vor', async () => {
      render(BudgetItemPage, { params: { id: start.id } });
      await fireEvent.click(screen.getByRole('button', { name: 'Zahlung hinzufügen' }));
      expect(screen.getByRole('button', { name: (name) => flat(name) === 'Rest: 1.400,00 €' })).toBeTruthy();
    });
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
