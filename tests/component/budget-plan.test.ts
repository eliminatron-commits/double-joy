// Saal und Geld (Phase 8): Raten, „Bezahlt“, „Reicht das Geld?“, der Gästeregler und die Preisform eines Postens.
// Alle erwarteten Beträge sind von Hand aus den Regeln in PLAN.md gerechnet.

process.env.TZ = 'Europe/Berlin';

import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clock } from '../../src/lib/clock.svelte';
import {
  estimate as currentEstimate,
  head,
  openPayments,
  plannedItems,
  pot,
  savings,
  setEstimate,
  setWeddingDate,
  updateWedding,
  wedding,
} from '../../src/lib/data.svelte';
import { store } from '../../src/lib/db/store.svelte';
import * as format from '../../src/lib/i18n/format';
import { t } from '../../src/lib/i18n/index.svelte';
import { ESTIMATE_ID, SAVINGS_ID, templateCategoryId } from '../../src/lib/model/ids';
import { MAX_LENGTH, type DataOf, type Instalment } from '../../src/lib/model/types';
import { nav, push } from '../../src/lib/ui/nav.svelte';
import { toast } from '../../src/lib/ui/toast.svelte';
import BudgetItemPage from '../../src/screens/budget/BudgetItemPage.svelte';
import BudgetScreen from '../../src/screens/budget/BudgetScreen.svelte';
import ForecastPage from '../../src/screens/budget/ForecastPage.svelte';
import InstalmentsSheet from '../../src/screens/budget/InstalmentsSheet.svelte';
import ItemSheet from '../../src/screens/budget/ItemSheet.svelte';
import SavingsSheet from '../../src/screens/budget/SavingsSheet.svelte';
import WhatIfSheet from '../../src/screens/budget/WhatIfSheet.svelte';
import { budgetView } from '../../src/screens/budget/view.svelte';

let n = 0;
const realToday = clock.today;
const TODAY = '2027-01-15';
const WEDDING = '2027-06-20';
const NOW = new Date(`${TODAY}T09:30:00`).getTime();

// Beträge enthalten geschützte Leerzeichen; Rollenabfragen fassen sie nicht zusammen.
const flat = (text: string | null | undefined) => (text ?? '').replace(/\s+/g, ' ').trim();
const money = (minor: number, currency: 'EUR' | 'VND' = 'EUR') => flat(format.formatMoney(minor, currency));
const named = (label: string) => ({ name: (name: string) => flat(name) === label });
const button = (label: string) => screen.getByRole('button', named(label)) as HTMLButtonElement;
const field = (label: string) => screen.getByLabelText(label) as HTMLInputElement;
const type = (element: HTMLElement, value: string) => fireEvent.input(element, { target: { value } });
/** Der Hinweis erscheint erst, wenn gespeichert ist; „Rückgängig“ steckt in ihm. */
async function undo(): Promise<void> {
  await waitFor(() => expect(toast.current?.actionLabel).toBe('Rückgängig'));
  toast.current!.action!();
}

beforeEach(async () => {
  n += 1;
  await store.init({ dbName: `budget-plan-${n}` });
  clock.today = TODAY;
  // Feste Uhr: Die Rücklage merkt sich den Zeitpunkt, und Datensätze tragen ihn.
  vi.useFakeTimers({ toFake: ['Date'], now: NOW });
  budgetView.currency = 'EUR';
  budgetView.open = [];
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  clock.today = realToday;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const item = (data: Partial<DataOf<'budgetItem'>> = {}) =>
  store.create('budgetItem', { title: 'Saal Mẫu', plan: 800_000, currency: 'EUR', note: '', ...data });
const stored = (id: string) => store.get('budgetItem', id)!;
const guest = (companions: number, status: 'yes' | 'no' | 'open' = 'yes') =>
  store.create('guest', { name: 'Gast Eins', side: 'both', household: '', status, companions, note: '', fromGermany: false });
/** 30 % am 1. Februar, 50 % einen Monat vor dem Fest, der Rest eine Woche davor. */
const threeParts = (): Instalment[] => [
  { id: 'a', percent: 30, due: { date: '2027-02-01' } },
  { id: 'b', percent: 50, due: { offsetDays: -30 } },
  { id: 'c', due: { offsetDays: -7 } },
];

describe('Raten vereinbaren', () => {
  /** Das Blatt für den Posten mit ausgerechnetem Planbetrag, wie die Seite des Postens es öffnet. */
  function openSheet(id: string) {
    const onclose = vi.fn();
    const view = render(InstalmentsSheet, { item: plannedItems().find((entry) => entry.id === id)!, onclose });
    return { onclose, view };
  }
  const rows = () => within(screen.getByRole('dialog')).getAllByRole('listitem');
  const row = (index: number) => within(rows()[index]!);
  const names = () => rows().map((li) => li.querySelector('h3')!.textContent);
  const values = () => rows().map((li) => flat(li.querySelector('.value')!.textContent));
  const dueShown = (index: number) => flat(rows()[index]!.querySelector('.display .text')!.textContent);
  const save = () => button('Speichern');
  const long = (day: string) => flat(format.formatDay(day, 'long'));

  async function saved(id: string): Promise<Instalment[]> {
    await fireEvent.click(save());
    await waitFor(() => expect(stored(id).instalments).toBeDefined());
    return stored(id).instalments!;
  }

  it('schlägt 30 % und den Rest eine Woche vor dem Fest vor und speichert erst mit „Speichern“', async () => {
    await setWeddingDate(WEDDING);
    const { id } = await item();
    const { onclose } = openSheet(id);
    expect(names()).toEqual(['1. Rate', 'Rest']);
    expect(values()).toEqual([money(240_000), money(560_000)]);
    expect(dueShown(0)).toBe('Kein Datum');
    expect(dueShown(1)).toBe(long('2027-06-13'));
    expect(flat(rows()[1]!.textContent)).toContain('7 Tage vor der Hochzeit. Wandert mit dem Hochzeitsdatum mit.');
    // Die letzte Rate ist ausgerechnet: Sie hat weder Höhe noch Entfernen-Knopf.
    expect(row(1).queryByRole('radiogroup')).toBeNull();
    expect(row(1).queryByRole('button', { name: /Rate entfernen/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Raten entfernen' })).toBeNull();
    expect(stored(id).instalments).toBeUndefined();

    const parts = await saved(id);
    expect(parts).toMatchObject([{ percent: 30 }, { due: { offsetDays: -7 } }]);
    expect(parts[0]!.due).toBeUndefined();
    expect(parts[1]!.percent).toBeUndefined();
    expect(parts[1]!.amount).toBeUndefined();
    await waitFor(() => expect(onclose).toHaveBeenCalled());
  });

  it('übernimmt eine schon gesetzte Frist des Postens als festen Tag des Rests; die Frist selbst entfällt', async () => {
    await setWeddingDate(WEDDING);
    const { id } = await item({ dueDate: '2027-05-01' });
    openSheet(id);
    expect(dueShown(1)).toBe(long('2027-05-01'));
    expect((await saved(id))[1]!.due).toEqual({ date: '2027-05-01' });
    expect(stored(id).dueDate).toBeUndefined();
  });

  it.each([
    { chip: '30 % und Rest', amounts: [3_000, 7_001], percents: [30, undefined], offsets: [undefined, -7] },
    { chip: 'Hälfte und Hälfte', amounts: [5_001, 5_000], percents: [50, undefined], offsets: [undefined, -7] },
    { chip: '30, 50 und Rest', amounts: [3_000, 5_001, 2_000], percents: [30, 50, undefined], offsets: [undefined, -30, -7] },
  ])('Schnellwahl „$chip“: Anteile und Abstände; zusammen immer der Planbetrag', async (choice) => {
    await setWeddingDate(WEDDING);
    // 100,01 €: Die Anteile gehen nicht glatt auf.
    const { id } = await item({ plan: 10_001 });
    openSheet(id);
    await fireEvent.click(button(choice.chip));
    expect(values()).toEqual(choice.amounts.map((amount) => money(amount)));
    expect(choice.amounts.reduce((sum, amount) => sum + amount, 0)).toBe(10_001);
    const parts = await saved(id);
    expect(parts.map((part) => part.percent)).toEqual(choice.percents);
    expect(parts.map((part) => (part.due && 'offsetDays' in part.due ? part.due.offsetDays : undefined))).toEqual(choice.offsets);
    expect(new Set(parts.map((part) => part.id)).size).toBe(parts.length);
  });

  it('wechselt zwischen Prozent und Betrag; die Höhe steht beim nächsten Öffnen wieder so da', async () => {
    const { id } = await item();
    const first = openSheet(id);
    expect(row(0).getByRole('radio', { name: 'Prozent' }).getAttribute('aria-checked')).toBe('true');
    await fireEvent.click(row(0).getByRole('radio', { name: 'Betrag' }));
    // Die Zahl 30 wäre als Betrag etwas anderes: Das Feld beginnt leer.
    expect((row(0).getByLabelText('Betrag (EUR)') as HTMLInputElement).value).toBe('');
    expect(save().disabled).toBe(true);
    await type(row(0).getByLabelText('Betrag (EUR)'), '1.000');
    expect(values()).toEqual([money(100_000), money(700_000)]);
    const [deposit] = await saved(id);
    expect(deposit).toMatchObject({ amount: 100_000 });
    expect(deposit!.percent).toBeUndefined();
    first.view.unmount();

    const second = openSheet(id);
    expect(row(0).getByRole('radio', { name: 'Betrag' }).getAttribute('aria-checked')).toBe('true');
    expect((row(0).getByLabelText('Betrag (EUR)') as HTMLInputElement).value).toBe('1.000,00');
    expect(values()).toEqual([money(100_000), money(700_000)]);
    // Zurück zu Prozent, mit Komma.
    await fireEvent.click(row(0).getByRole('radio', { name: 'Prozent' }));
    await type(row(0).getByLabelText('Anteil in %'), '33,5');
    expect(values()).toEqual([money(268_000), money(532_000)]);
    await fireEvent.click(save());
    await waitFor(() => expect(stored(id).instalments![0]).toMatchObject({ percent: 33.5 }));
    expect(stored(id).instalments![0]!.amount).toBeUndefined();
    await waitFor(() => expect(second.onclose).toHaveBeenCalled());
  });

  it('liest Beträge in der Währung des Postens', async () => {
    const { id } = await item({ plan: 100_000_000, currency: 'VND' });
    openSheet(id);
    await fireEvent.click(row(0).getByRole('radio', { name: 'Betrag' }));
    await type(row(0).getByLabelText('Betrag (VND)'), '40.000.000');
    expect(values()).toEqual([money(40_000_000, 'VND'), money(60_000_000, 'VND')]);
    expect((await saved(id))[0]).toMatchObject({ amount: 40_000_000 });
  });

  it('setzt Termine als Abstand zum Hochzeitstag, die mit dem Datum wandern; ein fester Tag bleibt', async () => {
    await setWeddingDate(WEDDING);
    const { id } = await item();
    openSheet(id);
    await fireEvent.click(button('30, 50 und Rest'));
    await type(row(0).getByLabelText('Fällig am'), '2027-02-01');
    await fireEvent.click(row(1).getByRole('button', { name: '1 Monat vor dem Fest' }));
    expect(dueShown(1)).toBe(long('2027-05-21'));
    expect(row(1).getByRole('button', { name: '1 Monat vor dem Fest' }).getAttribute('aria-pressed')).toBe('true');
    await fireEvent.click(row(2).getByRole('button', { name: 'Am Hochzeitstag' }));
    expect(dueShown(2)).toBe(long(WEDDING));
    expect(row(2).getByRole('button', { name: '1 Woche vor dem Fest' }).getAttribute('aria-pressed')).toBe('false');
    expect(await saved(id)).toMatchObject([
      { due: { date: '2027-02-01' } },
      { due: { offsetDays: -30 } },
      { due: { offsetDays: 0 } },
    ]);
    expect(openPayments().map((entry) => entry.dueDate)).toEqual(['2027-02-01', '2027-05-21', '2027-06-20']);

    await setWeddingDate('2027-09-20');
    expect(openPayments().map((entry) => entry.dueDate)).toEqual(['2027-02-01', '2027-08-21', '2027-09-20']);
  });

  it('nennt ohne Hochzeitsdatum den Abstand; das native Feld kann ihn leeren', async () => {
    const { id } = await item();
    openSheet(id);
    expect(dueShown(1)).toBe('Kein Datum');
    expect(flat(rows()[1]!.textContent)).toContain('7 Tage vor der Hochzeit. Wandert mit dem Hochzeitsdatum mit.');
    // Mit Datum steht der ausgerechnete Tag im Feld; „Zurücksetzen“ der iOS-Auswahl leert es.
    await setWeddingDate(WEDDING);
    await waitFor(() => expect(dueShown(1)).toBe(long('2027-06-13')));
    await type(row(1).getByLabelText('Fällig am'), '');
    expect(dueShown(1)).toBe('Kein Datum');
    expect((await saved(id))[1]!.due).toBeUndefined();
  });

  it('fügt Raten vor dem Rest an, höchstens zwölf', async () => {
    const { id } = await item();
    openSheet(id);
    await fireEvent.click(button('Rate hinzufügen'));
    expect(names()).toEqual(['1. Rate', '2. Rate', 'Rest']);
    // Eine leere neue Zeile sperrt, meckert aber erst nach dem Verlassen des Felds.
    expect(save().disabled).toBe(true);
    expect(row(1).queryByRole('alert')).toBeNull();
    await fireEvent.blur(row(1).getByLabelText('Anteil in %'));
    expect(row(1).getByRole('alert').textContent).toBe('Bitte eine Zahl größer als 0 eingeben');
    await type(row(1).getByLabelText('Anteil in %'), '20');
    expect(values()).toEqual([money(240_000), money(160_000), money(400_000)]);
    expect(save().disabled).toBe(false);

    while (!button('Rate hinzufügen').disabled) await fireEvent.click(button('Rate hinzufügen'));
    expect(rows()).toHaveLength(MAX_LENGTH.instalments);
    expect(names().at(-1)).toBe('Rest');
  });

  it('rechnet nach dem Entfernen einer Rate den Rest neu', async () => {
    const { id } = await item();
    openSheet(id);
    await fireEvent.click(button('30, 50 und Rest'));
    await fireEvent.click(button('Rate entfernen: 1'));
    expect(names()).toEqual(['1. Rate', 'Rest']);
    expect(values()).toEqual([money(400_000), money(400_000)]);
    expect(await saved(id)).toMatchObject([{ percent: 50, due: { offsetDays: -30 } }, { due: { offsetDays: -7 } }]);
  });

  it('kennt auch einen einzigen Termin für alles: nur der Rest, ohne „Rate von“', async () => {
    const { id } = await item();
    openSheet(id);
    await fireEvent.click(button('Rate entfernen: 1'));
    expect(names()).toEqual(['Rest']);
    expect(values()).toEqual([money(800_000)]);
    await type(row(0).getByLabelText('Fällig am'), '2027-04-10');
    expect(await saved(id)).toHaveLength(1);
    expect(openPayments()).toMatchObject([{ rest: 800_000, dueDate: '2027-04-10' }]);
    expect(openPayments()[0]!.part).toBeUndefined();
  });

  it('„Raten entfernen“ lässt den Tag stehen, an dem alles bezahlt sein sollte; Zahlungen bleiben', async () => {
    await setWeddingDate(WEDDING);
    const { id } = await item({ instalments: threeParts() });
    await store.create('payment', { budgetItemId: id, amount: 10_000, currency: 'EUR', date: TODAY, kind: 'deposit' });
    const { onclose } = openSheet(id);
    await fireEvent.click(button('Raten entfernen'));
    await waitFor(() => expect(onclose).toHaveBeenCalled());
    expect(stored(id).instalments).toBeUndefined();
    expect(stored(id).dueDate).toBe('2027-06-13');
    expect(store.list('payment')).toHaveLength(1);
    expect(openPayments()).toMatchObject([{ rest: 790_000, dueDate: '2027-06-13' }]);
  });

  it.each([
    { unit: 'Prozent', text: 'abc' },
    { unit: 'Prozent', text: '0' },
    { unit: 'Prozent', text: '120' },
    { unit: 'Prozent', text: '-5' },
    { unit: 'Betrag', text: 'abc' },
    { unit: 'Betrag', text: '0' },
  ])('sperrt das Speichern bei „$text“ ($unit) und nennt den Grund', async ({ unit, text }) => {
    const { id } = await item();
    openSheet(id);
    await fireEvent.click(row(0).getByRole('radio', { name: unit }));
    const input = () => row(0).getByLabelText(unit === 'Prozent' ? 'Anteil in %' : 'Betrag (EUR)');
    await type(input(), text);
    expect(row(0).getByRole('alert').textContent).toBe('Bitte eine Zahl größer als 0 eingeben');
    expect(input().getAttribute('aria-invalid')).toBe('true');
    expect(save().disabled).toBe(true);
    await fireEvent.click(save());
    expect(stored(id).instalments).toBeUndefined();

    await type(input(), '10');
    expect(row(0).queryByRole('alert')).toBeNull();
    expect(save().disabled).toBe(false);
  });

  it('sagt, wenn die Raten den Betrag übersteigen; angezeigt wird nie mehr als der Planbetrag', async () => {
    const { id } = await item();
    openSheet(id);
    expect(screen.queryByRole('status')).toBeNull();
    await fireEvent.click(row(0).getByRole('radio', { name: 'Betrag' }));
    await type(row(0).getByLabelText('Betrag (EUR)'), '9.000');
    expect(values()).toEqual([money(800_000), money(0)]);
    expect(screen.getByRole('status').textContent).toBe(
      'Die Raten sind zusammen höher als der Betrag. Senkt eine, damit für den Rest etwas bleibt.',
    );
    // Genau der ganze Betrag ist nicht zu hoch: Dann ist nur eine Zeile zu viel.
    await type(row(0).getByLabelText('Betrag (EUR)'), '8.000');
    expect(values()).toEqual([money(800_000), money(0)]);
    expect(screen.getByRole('status').textContent).toBe(
      'Die Raten ergeben schon den ganzen Betrag. Entfernt die letzte davon: Sie ist der Rest.',
    );
    await fireEvent.click(button('30, 50 und Rest'));
    expect(screen.queryByRole('status')).toBeNull();
    await type(row(1).getByLabelText('Anteil in %'), '90');
    expect(values()).toEqual([money(240_000), money(560_000), money(0)]);
    expect(screen.getByRole('status')).toBeTruthy();
  });

  it('speichert beim Abbrechen nichts', async () => {
    const { id } = await item();
    const { onclose } = openSheet(id);
    await fireEvent.click(button('30, 50 und Rest'));
    await fireEvent.click(button('Abbrechen'));
    expect(onclose).toHaveBeenCalled();
    expect(stored(id).instalments).toBeUndefined();
  });

  it('rechnet Anteile eines Preises je Tisch auf den Endpreis für die eigene Gästezahl', async () => {
    await setWeddingDate(WEDDING);
    await setEstimate({ total: 100 });
    const { id } = await item({ plan: 50_000, per: 'table' });
    openSheet(id);
    // 10 Tische × 500 € = 5.000 €.
    expect(values()).toEqual([money(150_000), money(350_000)]);
    expect(screen.getByText(/Gerechnet mit allen erwarteten Gästen/)).toBeTruthy();
    await saved(id);
    await setEstimate({ total: 120 });
    expect(openPayments().map((entry) => entry.rest)).toEqual([420_000]);
    expect(stored(id)).toMatchObject({ plan: 50_000, per: 'table' });
  });
});

describe('Seite eines Postens: offene Raten und „Bezahlt“', () => {
  const section = () => screen.getByRole('heading', { name: 'Zahlungen' }).closest('section')!;
  const open = () => [...section().querySelectorAll<HTMLElement>('li.due')];
  const openTexts = () =>
    open().map((li) => [li.querySelector('.amount')!, ...li.querySelectorAll('.sub')].map((part) => flat(part.textContent)));
  const amounts = () => openTexts().map(([amount]) => amount);
  const payButton = (amount: string, note: string) => button(`Als bezahlt eintragen: ${amount}, ${note}`);

  async function renderPage(data: Partial<DataOf<'budgetItem'>> = { instalments: threeParts() }) {
    await setWeddingDate(WEDDING);
    const { id } = await item(data);
    render(BudgetItemPage, { params: { id } });
    return id;
  }

  it('nennt jede Rate einzeln mit Betrag, Nummer und Termin', async () => {
    await renderPage();
    expect(amounts()).toEqual([money(240_000), money(400_000), money(160_000)]);
    const days = ['2027-02-01', '2027-05-21', '2027-06-13'];
    openTexts().forEach((texts, index) => {
      expect(texts).toContain(`${index + 1}. Rate von 3`);
      expect(texts).toContain(flat(`Fällig am ${format.formatDay(days[index]!)}`));
    });
  });

  it('stellt eine Rate ohne Termin ans Ende', async () => {
    await renderPage({ instalments: [{ id: 'a', percent: 30 }, { id: 'b', due: { offsetDays: -7 } }] });
    expect(amounts()).toEqual([money(560_000), money(240_000)]);
    expect(openTexts()[1]).toEqual([money(240_000), '1. Rate von 2', 'noch ohne Termin']);
  });

  it('trägt mit „Bezahlt“ die Zahlung von heute ein, und „Rückgängig“ nimmt sie zurück', async () => {
    const id = await renderPage();
    await fireEvent.click(payButton(money(240_000), '1. Rate von 3'));
    await waitFor(() => expect(store.list('payment')).toHaveLength(1));
    expect(store.list('payment')[0]).toMatchObject({
      budgetItemId: id,
      amount: 240_000,
      currency: 'EUR',
      date: TODAY,
      kind: 'deposit',
    });
    await waitFor(() => expect(amounts()).toEqual([money(400_000), money(160_000)]));
    await waitFor(() => expect(flat(toast.current?.text)).toBe(`Eingetragen: ${money(240_000)} bezahlt`));

    await undo();
    expect(toast.current).toBeUndefined();
    await waitFor(() => expect(store.list('payment')).toEqual([]));
    await waitFor(() => expect(amounts()).toEqual([money(240_000), money(400_000), money(160_000)]));
    // Die Raten selbst hat keiner der beiden Schritte angerührt.
    expect(stored(id).instalments).toEqual(threeParts());
  });

  it('deckt mit Gezahltem die Raten der Reihe nach', async () => {
    const id = await renderPage();
    await store.create('payment', { budgetItemId: id, amount: 300_000, currency: 'EUR', date: TODAY, kind: 'deposit' });
    await waitFor(() => expect(amounts()).toEqual([money(340_000), money(160_000)]));
    expect(openTexts()[0]).toContain('2. Rate von 3');
    expect(openTexts()[1]).toContain('3. Rate von 3');
    // Die letzte offene ist als „Rest“ eingetragen, die davor als Anzahlung.
    await fireEvent.click(payButton(money(340_000), '2. Rate von 3'));
    await waitFor(() => expect(amounts()).toEqual([money(160_000)]));
    await fireEvent.click(payButton(money(160_000), '3. Rate von 3'));
    await waitFor(() => expect(open()).toEqual([]));
    expect(store.list('payment').map(({ amount, kind }) => [amount, kind])).toEqual(
      expect.arrayContaining([
        [340_000, 'deposit'],
        [160_000, 'rest'],
      ]),
    );
    expect(store.list('payment').reduce((sum, payment) => sum + payment.amount, 0)).toBe(800_000);
  });

  it('belegt beim Antippen einer Rate die Zahlung mit ihrem Betrag vor', async () => {
    await renderPage();
    await fireEvent.click(within(open()[1]!).getAllByRole('button', { name: /2\. Rate von 3/ })[0]!);
    expect(field('Betrag').value).toBe('4.000,00');
    expect(screen.getByRole('radio', { name: 'Anzahlung' }).getAttribute('aria-checked')).toBe('true');
  });

  it('führt eine Zahlung mit künftigem Datum als geplant; „Bezahlt“ zieht sie auf heute, „Rückgängig“ zurück', async () => {
    await setWeddingDate(WEDDING);
    const { id } = await item();
    const planned = await store.create('payment', {
      budgetItemId: id,
      amount: 100_000,
      currency: 'EUR',
      date: '2027-03-01',
      kind: 'deposit',
    });
    render(BudgetItemPage, { params: { id } });
    expect(amounts()).toEqual([money(100_000), `Rest: ${money(700_000)}`]);
    expect(openTexts()[0]).toContain('geplante Zahlung');
    const paid = () => flat(within(screen.getByRole('group', { name: 'Zusammenfassung' })).getByText('Bezahlt').parentElement!.textContent);
    expect(paid()).toContain(money(0));

    await fireEvent.click(payButton(money(100_000), 'geplante Zahlung'));
    await waitFor(() => expect(store.get('payment', planned.id)!.date).toBe(TODAY));
    expect(store.list('payment')).toHaveLength(1);
    await waitFor(() => expect(paid()).toContain(money(100_000)));
    expect(amounts()).toEqual([`Rest: ${money(700_000)}`]);

    await undo();
    await waitFor(() => expect(store.get('payment', planned.id)!.date).toBe('2027-03-01'));
    await waitFor(() => expect(paid()).toContain(money(0)));
  });

  it('öffnet „Termin und Raten“ und zeigt danach die vereinbarten Raten', async () => {
    const id = await renderPage({});
    expect(amounts()).toEqual([`Rest: ${money(800_000)}`]);
    await fireEvent.click(button('Termin und Raten'));
    const dialog = within(screen.getByRole('dialog'));
    await fireEvent.click(dialog.getByRole('button', named('Hälfte und Hälfte')));
    await fireEvent.click(dialog.getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(stored(id).instalments).toHaveLength(2);
    // Die erste Hälfte hat noch keinen Termin und steht deshalb zuletzt.
    expect(openTexts().map((texts) => texts[1])).toEqual(['2. Rate von 2', '1. Rate von 2']);
    expect(amounts()).toEqual([money(400_000), money(400_000)]);
  });
});

describe('Budget: fällige Zahlungen', () => {
  const due = () => screen.getByRole('heading', { name: 'Fällige Zahlungen' }).closest('section')!;
  const rows = () => within(due()).getAllByRole('listitem');
  const amounts = () => rows().map((li) => flat(li.querySelector('.settle .amount')!.textContent));
  const notes = () => rows().map((li) => flat(li.querySelector('.subtitle')!.textContent));

  it('führt jede Rate einzeln, früheste zuerst, und trägt sie mit einem Tippen ein', async () => {
    await setWeddingDate(WEDDING);
    const { id } = await item({ instalments: threeParts() });
    await item({ title: 'Blumen Mẫu', plan: 90_000, dueDate: '2027-01-10' });
    render(BudgetScreen);
    expect(amounts()).toEqual([money(90_000), money(240_000), money(400_000), money(160_000)]);
    expect(notes()[0]).toContain('überfällig');
    expect(notes().slice(1).map((note) => note.split(' · ')[0])).toEqual(['1. Rate von 3', '2. Rate von 3', '3. Rate von 3']);

    await fireEvent.click(within(rows()[1]!).getByRole('button', { name: 'Als bezahlt eintragen: Saal Mẫu, 1. Rate von 3' }));
    await waitFor(() => expect(amounts()).toEqual([money(90_000), money(400_000), money(160_000)]));
    expect(store.list('payment')).toMatchObject([{ budgetItemId: id, amount: 240_000, date: TODAY, kind: 'deposit' }]);
    await undo();
    await waitFor(() => expect(amounts()).toEqual([money(90_000), money(240_000), money(400_000), money(160_000)]));
    expect(store.list('payment')).toEqual([]);
  });

  it('zeigt bis fünf Beträge alle, ab sechs vier und „Alle zeigen“', async () => {
    const add = (index: number) =>
      item({ title: `Posten ${index}`, plan: index * 10_000, dueDate: `2027-02-0${index}` });
    for (const index of [1, 2, 3, 4, 5]) await add(index);
    render(BudgetScreen);
    expect(rows()).toHaveLength(5);
    expect(screen.queryByRole('button', { name: /Beträge zeigen/ })).toBeNull();

    await add(6);
    await waitFor(() => expect(rows()).toHaveLength(4));
    expect(amounts()).toEqual([1, 2, 3, 4].map((index) => money(index * 10_000)));
    await fireEvent.click(button('Alle 6 Beträge zeigen'));
    expect(amounts()).toEqual([1, 2, 3, 4, 5, 6].map((index) => money(index * 10_000)));
    expect(screen.queryByRole('button', { name: /Beträge zeigen/ })).toBeNull();
  });
});

/**
 * Saal 6.000 € am 10. April, Blumen 3.000 € ohne Termin. Mit 2.000 € und 500 € je Monat ab Februar stehen am
 * Monatsende Januar bis Juni: 2.000, 2.500, 3.000, −2.500, −2.000, −4.500.
 */
async function seedPot(saved = 200_000) {
  await setWeddingDate(WEDDING);
  const hall = await item({ plan: 600_000, dueDate: '2027-04-10' });
  const flowers = await item({ title: 'Blumen Mẫu', plan: 300_000 });
  await store.create('savings', { saved, monthly: 50_000, currency: 'EUR', asOf: TODAY, counted: [] }, SAVINGS_ID);
  return { hall, flowers };
}

describe('Budget: Karte „Reicht das Geld?“', () => {
  const card = () => screen.getByRole('heading', { name: 'Reicht das Geld?' }).closest('section')!;
  const first = () => within(within(card()).getAllByRole('listitem')[0]!);
  const openCard = () => fireEvent.click(first().getByRole('button'));
  const page = () => nav.stacks[nav.tab].at(-1)?.name;

  it('lädt ohne Rücklage zum Eintragen ein und öffnet das Blatt', async () => {
    await item();
    render(BudgetScreen);
    expect(first().getByText('Rücklage eintragen')).toBeTruthy();
    expect(first().getByText(/Nennt, was ihr zurückgelegt habt/)).toBeTruthy();
    await openCard();
    expect(screen.getByRole('dialog', { name: 'Eure Rücklage' })).toBeTruthy();
    expect(page()).toBeUndefined();
  });

  it('sagt, was zur Antwort fehlt, und führt dorthin: erst das Datum, dann die Gästezahl, dann der Kurs', async () => {
    await item({ currency: 'VND', plan: 3_000_000, per: 'table' });
    await store.create('savings', { saved: 200_000, monthly: 0, currency: 'EUR', asOf: TODAY, counted: [] }, SAVINGS_ID);
    render(BudgetScreen);
    expect(first().getByText('Mit dem Hochzeitsdatum lässt sich ausrechnen, ob das Geld bis dahin reicht.')).toBeTruthy();
    await openCard();
    await fireEvent.click(within(screen.getByRole('dialog', { name: t('settings.wedding.title') })).getByRole('button', { name: 'Abbrechen' }));

    // Ein Saal je Tisch ohne Gästezahl kostet nicht nichts: „Es reicht“ wäre geraten.
    await setWeddingDate(WEDDING);
    await waitFor(() => expect(first().getByText(/wartet auf eure Gästezahl/)).toBeTruthy());
    await openCard();
    await fireEvent.click(within(screen.getByRole('dialog', { name: 'Eure Gästezahl' })).getByRole('button', { name: 'Abbrechen' }));

    await store.create('estimate', { total: 100 }, ESTIMATE_ID);
    await waitFor(() =>
      expect(first().getByText('Ohne Wechselkurs lassen sich Euro und Đồng nicht zusammenrechnen.')).toBeTruthy(),
    );
    await openCard();
    expect(page()).toBe('settings');
  });

  it('nennt Monat, Betrag und die nötige Mehrrate, auch mit dem Betrag ohne Termin', async () => {
    await seedPot();
    render(BudgetScreen);
    expect(first().getByText('Im April 2027 fehlen 2.500 €.')).toBeTruthy();
    // Größte Lücke je Monat seit Januar: 4.500 € auf fünf Monate = 900 €.
    expect(first().getByText('Bis Juni 2027 werden es 4.500 €. Mit 900 € mehr im Monat reicht es.')).toBeTruthy();
    await openCard();
    expect(page()).toBe('forecast');
  });

  it('sagt „Es reicht“ mit dem, was bleibt, und dem engsten Monat', async () => {
    await setWeddingDate(WEDDING);
    await item({ plan: 600_000, dueDate: '2027-04-10' });
    await store.create('savings', { saved: 500_000, monthly: 50_000, currency: 'EUR', asOf: TODAY, counted: [] }, SAVINGS_ID);
    render(BudgetScreen);
    expect(first().getByText('Es reicht.')).toBeTruthy();
    expect(
      first().getByText(
        'Nach allen geplanten Zahlungen bleiben 1.500 € übrig. Am engsten ist es im April 2027: Dann sind noch 500 € da.',
      ),
    ).toBeTruthy();
  });

  it('zieht „Bezahlt“ vom Topf ab, statt den Betrag doppelt zu zählen', async () => {
    await seedPot();
    render(BudgetScreen);
    await fireEvent.click(button('Als bezahlt eintragen: Saal Mẫu'));
    // 2.000 € − 6.000 € sofort; am Ende des Juni fehlen weiter 4.500 €.
    await waitFor(() => expect(first().getByText('Im Januar 2027 fehlen 4.000 €.')).toBeTruthy());
    expect(
      first().getByText(
        'Bis Juni 2027 werden es 4.500 €. Zum Sparen ist es dafür zu spät. Verschiebt eine Zahlung oder legt einmal etwas dazu.',
      ),
    ).toBeTruthy();
    await undo();
    await waitFor(() => expect(first().getByText('Im April 2027 fehlen 2.500 €.')).toBeTruthy());
  });
});

describe('Rücklage', () => {
  const save = () => button('Speichern');
  const saved = () => field('Schon zurückgelegt');
  const monthly = (currency = 'EUR') => field(`Jeden Monat dazu (${currency})`);

  it('speichert Rücklage und Monatsbetrag mit Tag und Zeitpunkt', async () => {
    const onclose = vi.fn();
    render(SavingsSheet, { onclose });
    expect(save().disabled).toBe(true);
    expect(screen.queryByRole('button', { name: 'Rücklage entfernen' })).toBeNull();
    await type(saved(), '2.000');
    await type(monthly(), '500');
    expect(wedding()).toBeUndefined();
    await fireEvent.click(save());
    await waitFor(() => expect(onclose).toHaveBeenCalled());
    expect(savings()).toMatchObject({ saved: 200_000, monthly: 50_000, currency: 'EUR', asOf: TODAY, counted: [] });
  });

  it('nimmt nur einen Monatsbetrag an, aber nicht zweimal null und nichts Unlesbares', async () => {
    render(SavingsSheet, { onclose: vi.fn() });
    await type(saved(), '0');
    expect(save().disabled).toBe(true);
    await type(monthly(), 'abc');
    expect(screen.getByRole('alert').textContent).toBe('Bitte einen gültigen Betrag eingeben');
    expect(save().disabled).toBe(true);
    await type(monthly(), '500');
    expect(save().disabled).toBe(false);
    await fireEvent.click(save());
    await waitFor(() => expect(savings()).toMatchObject({ saved: 0, monthly: 50_000 }));
  });

  it('liest beide Beträge in der gewählten Währung', async () => {
    render(SavingsSheet, { onclose: vi.fn() });
    await fireEvent.click(screen.getByRole('radio', { name: 'VND' }));
    await type(saved(), '50.000.000');
    await type(monthly('VND'), '5.000.000');
    await fireEvent.click(save());
    await waitFor(() =>
      expect(savings()).toMatchObject({ saved: 50_000_000, monthly: 5_000_000, currency: 'VND' }),
    );
  });

  it('zeigt beim Ändern den Stand von heute und zählt beim Speichern nichts doppelt', async () => {
    const { id } = await item();
    // Am 10. November 2.000 € und 500 € im Monat; im Dezember 400 € gezahlt; heute also 2.000 + 2 × 500 − 400.
    await store.create('savings', { saved: 200_000, monthly: 50_000, currency: 'EUR', asOf: '2026-11-10', counted: [] }, SAVINGS_ID);
    await store.create('payment', { budgetItemId: id, amount: 40_000, currency: 'EUR', date: '2026-12-01', kind: 'deposit' });
    render(SavingsSheet, { onclose: vi.fn() });
    expect(saved().value).toBe('2.600,00');
    expect(monthly().value).toBe('500,00');
    await fireEvent.click(save());
    await waitFor(() => expect(savings()).toMatchObject({ saved: 260_000, asOf: TODAY }));
    expect(pot()).toBe(260_000);
  });

  it('entfernt die Rücklage', async () => {
    await store.create('savings', { saved: 200_000, monthly: 0, currency: 'EUR', asOf: TODAY, counted: [] }, SAVINGS_ID);
    const onclose = vi.fn();
    render(SavingsSheet, { onclose });
    await fireEvent.click(button('Rücklage entfernen'));
    await waitFor(() => expect(onclose).toHaveBeenCalled());
    expect(savings()).toBeUndefined();
  });
});

describe('Monat für Monat', () => {
  const slider = () => screen.getByRole('slider', { name: 'Euer Topf am Ende jedes Monats' }) as HTMLInputElement;
  const spoken = () => flat(slider().getAttribute('aria-valuetext'));
  const reading = () => flat(document.querySelector('figure .reading')!.textContent);
  const month = (name: string) => within(screen.getByRole('heading', { name }).closest('section')!);

  it('nennt Topf, Monate mit Zahlungen und den Betrag ohne Termin; eine Zeile führt zum Posten', async () => {
    const { hall } = await seedPot();
    push('forecast');
    render(ForecastPage);
    expect(screen.getByText('Im April 2027 fehlen 2.500 €.')).toBeTruthy();
    const potList = month('Euer Topf');
    expect(flat(potList.getByText('Heute im Topf').closest('li')!.textContent)).toContain('2.000 €');
    expect(flat(potList.getByText('Jeden Monat dazu').closest('li')!.textContent)).toContain('500 €');
    expect(screen.getByText('1 Betrag ohne Termin (3.000 €) ist im Monat der Hochzeit eingerechnet.')).toBeTruthy();

    // Nur Monate, in denen etwas zu zahlen ist.
    expect(screen.queryByRole('heading', { name: 'Februar 2027' })).toBeNull();
    const april = month('April 2027');
    expect(april.getByText('Am Monatsende 2.500 € fehlen')).toBeTruthy();
    expect(april.getByText(money(600_000))).toBeTruthy();
    expect(april.getByText(flat(format.formatDay('2027-04-10')))).toBeTruthy();
    const june = month('Juni 2027');
    expect(june.getByText('Am Monatsende 4.500 € fehlen')).toBeTruthy();
    expect(june.getByText('noch ohne Termin')).toBeTruthy();

    await fireEvent.click(april.getByRole('button', { name: /Saal Mẫu/ }));
    expect(nav.stacks[nav.tab].at(-1)).toEqual({ name: 'budgetItem', params: { id: hall.id } });
  });

  it('liest über den Regler, den Tastatur und VoiceOver bewegen, jeden Monat vor', async () => {
    await seedPot();
    render(ForecastPage);
    expect([slider().min, slider().max]).toEqual(['0', '5']);
    // Zu Beginn der engste Monat.
    expect(slider().value).toBe('5');
    expect(spoken()).toBe('Juni 2027: 4.500 € fehlen, 3.000 € zu zahlen');

    // Die Pfeiltasten ändern den Wert des Reglers und melden das als „input“.
    await type(slider(), '0');
    expect(spoken()).toBe('Januar 2027: 2.000 € übrig, nichts zu zahlen');
    expect(reading()).toContain('Januar 2027');
    expect(reading()).toContain('2.000 € übrig, nichts zu zahlen');
    await type(slider(), '3');
    expect(spoken()).toBe('April 2027: 2.500 € fehlen, 6.000 € zu zahlen');
    expect(reading()).toContain('2.500 € fehlen, 6.000 € zu zahlen');
    // Die Balken selbst sind nur Bild.
    expect(document.querySelectorAll('.bars .bar')).toHaveLength(6);
    expect(document.querySelector('.bars')!.getAttribute('aria-hidden')).toBe('true');
  });

  it('öffnet die Rücklage und geht zurück, wenn sie entfernt wird', async () => {
    await seedPot();
    push('forecast');
    render(ForecastPage);
    await fireEvent.click(button('Rücklage ändern'));
    await fireEvent.click(button('Rücklage entfernen'));
    await waitFor(() => expect(nav.stacks[nav.tab]).toEqual([]));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('Was wäre, wenn: Gästeregler', () => {
  const slider = () => screen.getByRole('slider', { name: 'Gäste' }) as HTMLInputElement;
  const total = () => flat(document.querySelector('.result .total')!.textContent);
  const adopt = () => button('Übernehmen');
  const fewer = () => button('10 weniger');
  const more = () => button('10 mehr');
  const snapshot = () => JSON.stringify(store.everything());
  const others = () => JSON.stringify(store.everything().filter((record) => record.type !== 'estimate'));

  /** 80 Gäste: 8 Tische zu 500 € und 1.000 € fest, zusammen 5.000 €. */
  async function seedHall() {
    await setEstimate({ total: 80 });
    await item({ plan: 50_000, per: 'table' });
    await item({ title: 'Musik Mẫu', plan: 100_000 });
  }

  it('zeigt Kosten und Tische für jede Gästezahl, ohne etwas zu speichern', async () => {
    await seedHall();
    const before = snapshot();
    const onclose = vi.fn();
    render(WhatIfSheet, { onclose });
    expect([slider().min, slider().max, slider().value]).toEqual(['1', '200', '80']);
    expect(screen.getByText('80 Gäste')).toBeTruthy();
    expect(screen.getByText('8 Tische')).toBeTruthy();
    expect(total()).toBe(money(500_000));
    expect(screen.getByText('Jetzt rechnet ihr mit 80.')).toBeTruthy();
    expect(screen.getByText(/Je 10 Gäste sind das hier etwa 500 €\./).textContent).toContain('Alle Tische sind voll.');
    expect(adopt().disabled).toBe(true);

    await fireEvent.click(more());
    expect(screen.getByText('90 Gäste')).toBeTruthy();
    expect(screen.getByText('9 Tische')).toBeTruthy();
    expect(total()).toBe(money(550_000));
    expect(screen.getByText('Das kostet 500 € mehr.')).toBeTruthy();
    expect(adopt().disabled).toBe(false);
    await fireEvent.click(fewer());
    await fireEvent.click(fewer());
    expect(screen.getByText('70 Gäste')).toBeTruthy();
    expect(total()).toBe(money(450_000));
    expect(screen.getByText('Das spart 500 €.')).toBeTruthy();

    await type(slider(), '84');
    expect(screen.getByText('84 Gäste')).toBeTruthy();
    expect(screen.getByText('9 Tische')).toBeTruthy();
    expect(total()).toBe(money(550_000));
    expect(screen.getByText(/Am letzten Tisch sind noch 6 Plätze frei\./)).toBeTruthy();
    // Von einer krummen Zahl führen die Knöpfe auf glatte Zehner.
    await fireEvent.click(more());
    expect(slider().value).toBe('90');
    await type(slider(), '84');
    await fireEvent.click(fewer());
    expect(slider().value).toBe('80');

    await fireEvent.click(button('Abbrechen'));
    expect(onclose).toHaveBeenCalled();
    expect(snapshot()).toBe(before);
  });

  it('ändert mit „Übernehmen“ nur die Schätzung, und „Rückgängig“ stellt alles wieder her', async () => {
    // 20 Zusagen, 5 Absagen, Schätzung 80: Es fehlen 55, geplant wird mit 75.
    await guest(19);
    await guest(4, 'no');
    await store.create('estimate', { total: 80 }, ESTIMATE_ID);
    await store.create('category', { name: '', tpl: 'catering', order: 1 }, templateCategoryId('catering'));
    const food = await item({ title: '', plan: 150_000, categoryId: templateCategoryId('catering'), forGuests: 75 });
    await item({ plan: 50_000, per: 'table' });
    const planned = () => plannedItems().map((entry) => entry.plan).sort((a, b) => a - b);
    expect(head().expected).toBe(75);
    expect(planned()).toEqual([150_000, 400_000]);
    const before = others();

    const onclose = vi.fn();
    render(WhatIfSheet, { onclose });
    await type(slider(), '100');
    // Essen wächst mit: 1.500 € × 100 / 75 = 2.000 €; dazu 10 Tische = 5.000 €.
    expect(total()).toBe(money(700_000));
    expect(screen.getByText('Das kostet 1.500 € mehr.')).toBeTruthy();
    await fireEvent.click(adopt());
    await waitFor(() => expect(onclose).toHaveBeenCalled());

    // Die 5 Absagen stehen in der Liste und zählen in der Schätzung mit.
    expect(currentEstimate()).toMatchObject({ total: 105 });
    expect(head().expected).toBe(100);
    expect(planned()).toEqual([200_000, 500_000]);
    expect(others()).toBe(before);
    expect(stored(food.id)).toMatchObject({ plan: 150_000, forGuests: 75 });
    await waitFor(() => expect(toast.current?.text).toBe('Gerechnet mit etwa 100 Gästen'));

    await undo();
    expect(toast.current).toBeUndefined();
    await waitFor(() => expect(currentEstimate()).toMatchObject({ total: 80 }));
    expect(head().expected).toBe(75);
    expect(planned()).toEqual([150_000, 400_000]);
    expect(others()).toBe(before);
  });

  it('lässt niemanden wegschätzen, der ohne Absage in der Liste steht', async () => {
    await guest(29);
    await store.create('estimate', { total: 80 }, ESTIMATE_ID);
    await item({ plan: 50_000, per: 'table' });
    render(WhatIfSheet, { onclose: vi.fn() });
    expect(slider().min).toBe('30');
    expect(screen.queryByText(/ohne Absage/)).toBeNull();
    await type(slider(), '30');
    expect(fewer().disabled).toBe(true);
    expect(
      screen.getByText(
        'In eurer Gästeliste stehen schon 30 Personen ohne Absage. Weniger geht erst, wenn jemand absagt.',
      ),
    ).toBeTruthy();
  });

  it('sagt, wenn kein Betrag an der Gästezahl hängt', async () => {
    await setEstimate({ total: 80 });
    await item({ title: 'Musik Mẫu', plan: 100_000 });
    render(WhatIfSheet, { onclose: vi.fn() });
    expect(screen.getByText(/Noch hängt kein Betrag an der Gästezahl/)).toBeTruthy();
    await fireEvent.click(more());
    expect(screen.getByText('Am Betrag ändert das nichts.')).toBeTruthy();
    expect(total()).toBe(money(100_000));
  });

  it('beginnt im Budget ohne Schätzung mit der Frage nach der Zahl, danach mit dem Regler', async () => {
    await item({ plan: 50_000, per: 'table' });
    render(BudgetScreen);
    await fireEvent.click(screen.getByRole('button', { name: /Mehr oder weniger Gäste\?/ }));
    expect(screen.getByRole('dialog', { name: 'Eure Gästezahl' })).toBeTruthy();
    await type(field('Gäste ungefähr'), '80');
    await fireEvent.click(button('Speichern'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await fireEvent.click(screen.getByRole('button', { name: /Mehr oder weniger Gäste\?/ }));
    expect(screen.getByRole('dialog', { name: 'Gästezahl' })).toBeTruthy();
    expect(slider().value).toBe('80');
  });
});

describe('Preisform im Posten', () => {
  const dialog = () => screen.getByRole('dialog', { name: /Posten/ });
  const save = () => within(dialog()).getByRole('button', { name: 'Speichern' }) as HTMLButtonElement;
  const basis = (name: string) =>
    fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Der Betrag gilt' })).getByRole('radio', { name }));
  const result = () => flat(document.querySelector('.pricing .result')?.textContent);
  const line = (label: string) => flat(screen.getByText(label).parentElement!.querySelector('dd')!.textContent);
  const more = () => fireEvent.click(button('Mindestzahl, Service und Steuer'));

  async function newItem(price: string) {
    const onclose = vi.fn();
    render(ItemSheet, { onclose });
    await type(field('Titel'), 'Saal Mẫu');
    await type(field('Planbetrag'), price);
    return onclose;
  }

  it('rechnet den Endpreis je Tisch mit Mindestzahl, Saalmiete, Service und Steuer vor und speichert die Angaben', async () => {
    await setEstimate({ total: 95 });
    await newItem('500');
    expect(document.querySelector('.pricing .result')).toBeNull();
    await basis('je Tisch');
    expect(result()).toContain(`10 Tische × ${money(50_000)} = ${money(500_000)}`);

    await more();
    await type(field('Mindestens berechnete Tische'), '12');
    await type(field('Einmalig dazu (EUR)'), '1.000');
    await type(field('Service in %'), '5');
    await type(field('Steuer in %'), '10');
    expect(result()).toContain(`12 Tische × ${money(50_000)} = ${money(600_000)}`);
    expect(line('einmalig dazu')).toBe(`+ ${money(100_000)}`);
    expect(line('5 % Service')).toBe(`+ ${money(35_000)}`);
    expect(line('10 % Steuer')).toBe(`+ ${money(73_500)}`);
    expect(line('Endpreis')).toBe(money(808_500));
    expect(result()).toContain('Die Mindestzahl gilt: Ihr rechnet mit weniger.');

    await fireEvent.click(save());
    await waitFor(() => expect(store.list('budgetItem')).toHaveLength(1));
    expect(store.list('budgetItem')[0]).toMatchObject({
      plan: 50_000,
      per: 'table',
      min: 12,
      extra: 100_000,
      service: 5,
      tax: 10,
    });
    expect(plannedItems()[0]!.plan).toBe(808_500);
    // Mehr Gäste als die Mindestzahl: (13 × 500 € + 1.000 €) × 1,05 × 1,10.
    await setEstimate({ total: 125 });
    expect(plannedItems()[0]!.plan).toBe(866_250);
  });

  it('nimmt beim Preis je Person die erwarteten Gäste', async () => {
    await setEstimate({ total: 80 });
    await newItem('30');
    await basis('je Person');
    await more();
    await type(field('Steuer in %'), '8');
    expect(result()).toContain(`80 Personen × ${money(3_000)} = ${money(240_000)}`);
    expect(line('8 % Steuer')).toBe(`+ ${money(19_200)}`);
    expect(line('Endpreis')).toBe(money(259_200));
  });

  it('bietet ohne Gästezahl an, sie zu schätzen, und rechnet danach', async () => {
    await newItem('500');
    await basis('je Tisch');
    expect(result()).toContain('Den Endpreis rechnet die App aus, sobald sie eure ungefähre Gästezahl kennt.');
    await fireEvent.click(button('Gästezahl schätzen'));
    const estimate = within(screen.getByRole('dialog', { name: 'Eure Gästezahl' }));
    await type(estimate.getByLabelText('Gäste ungefähr'), '80');
    await fireEvent.click(estimate.getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(result()).toContain(`8 Tische × ${money(50_000)} = ${money(400_000)}`));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Eure Gästezahl' })).toBeNull());
    // Die Eingaben im Posten sind dabei stehen geblieben.
    expect(field('Titel').value).toBe('Saal Mẫu');
    expect(store.list('budgetItem')).toEqual([]);
  });

  it.each([
    { label: 'Mindestens berechnete Personen', message: 'Bitte eine ganze Zahl eingeben' },
    { label: 'Einmalig dazu (EUR)', message: 'Bitte einen gültigen Betrag eingeben' },
    { label: 'Service in %', message: 'Bitte eine Zahl von 0 bis 100 eingeben' },
    { label: 'Steuer in %', message: 'Bitte eine Zahl von 0 bis 100 eingeben' },
  ])('sperrt das Speichern, solange in „$label“ Unlesbares steht', async ({ label, message }) => {
    await newItem('30');
    await basis('je Person');
    await more();
    await type(field(label), 'abc');
    expect(screen.getByRole('alert').textContent).toBe(message);
    expect(save().disabled).toBe(true);
    await type(field(label), '');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(save().disabled).toBe(false);
  });

  it('zeigt vorhandene Angaben aufgeklappt, lässt sie beim Speichern stehen und entfernt sie bei „gesamt“', async () => {
    await setEstimate({ total: 100 });
    const data = { plan: 50_000, per: 'table', min: 12, extra: 100_000, service: 5, tax: 10 } as const;
    const { id, updatedAt } = await item(data);
    const onclose = vi.fn();
    const first = render(ItemSheet, { item: stored(id), onclose });
    expect(field('Mindestens berechnete Tische').value).toBe('12');
    expect(field('Einmalig dazu (EUR)').value).toBe('1.000,00');
    expect(field('Service in %').value).toBe('5');
    expect(field('Steuer in %').value).toBe('10');
    await fireEvent.click(save());
    await waitFor(() => expect(onclose).toHaveBeenCalled());
    expect(stored(id)).toMatchObject({ ...data, updatedAt });
    first.unmount();

    render(ItemSheet, { item: stored(id), onclose: vi.fn() });
    await basis('gesamt');
    expect(screen.queryByLabelText('Mindestens berechnete Tische')).toBeNull();
    await fireEvent.click(save());
    await waitFor(() => expect(stored(id).per).toBeUndefined());
    expect(stored(id).min).toBeUndefined();
    expect(stored(id)).toMatchObject({ plan: 50_000, extra: 100_000, service: 5, tax: 10 });
  });
});
