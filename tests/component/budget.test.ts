import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clock } from '../../src/lib/clock.svelte';
import { setManualRate } from '../../src/lib/data.svelte';
import { store } from '../../src/lib/db/store.svelte';
import * as format from '../../src/lib/i18n/format';
import { headcount } from '../../src/lib/model/headcount';
import { openPayments } from '../../src/lib/model/instalments';
import { summarizeBudget } from '../../src/lib/model/selectors';
import { addDays } from '../../src/lib/model/dates';
import { MAX_LENGTH } from '../../src/lib/model/types';
import { nav, push } from '../../src/lib/ui/nav.svelte';
import { toast } from '../../src/lib/ui/toast.svelte';
import BudgetItemPage from '../../src/screens/budget/BudgetItemPage.svelte';
import BudgetScreen from '../../src/screens/budget/BudgetScreen.svelte';
import Tray from '../../src/screens/budget/Tray.svelte';
import { budgetView } from '../../src/screens/budget/view.svelte';

let n = 0;
/** Fest, damit die Zahlungen aus dem Frühjahr 2026 sicher geleistet sind. */
const TODAY = '2027-01-15';
const realToday = clock.today;
const utcToday = () => new Date().toISOString().slice(0, 10);
const RATE = 27_000;
const RATE_ERROR = 'Bitte einen gültigen Kurs zwischen 15.000 und 60.000 eingeben';

// Die Abfragen von Testing Library fassen Leerraum zusammen, auch geschützte Leerzeichen.
const flat = (text: string) => text.replace(/\s+/g, ' ');
const formatMoney = (...args: Parameters<typeof format.formatMoney>) => flat(format.formatMoney(...args));
const formatRate = (rate: number) => flat(format.formatRate(rate));
const formatDay = (day: string) => flat(format.formatDay(day));

beforeEach(async () => {
  n += 1;
  clock.today = TODAY;
  await store.init({ dbName: `budget-${n}` });
  budgetView.currency = 'EUR';
  budgetView.open = [];
  // Beides kennt jsdom nicht; Bildschirme holen damit eine Kategorie in Sicht.
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  clock.today = realToday;
  vi.unstubAllGlobals();
});

function seedRate(source = 'frankfurter', sourceDate = utcToday()) {
  return store.setMeta('rate', { rate: RATE, sourceDate, fetchedAt: Date.now(), source });
}

/** Zwei Posten in zwei Gruppen, Zahlungen mit und ohne fixierten Kurs. */
async function seedBudget() {
  const hall = await store.create('category', { name: 'Saal Süd', order: 1 });
  const rooms = await store.create('budgetItem', {
    categoryId: hall.id,
    title: 'Saalmiete',
    plan: 200_000,
    currency: 'EUR',
    note: '',
  });
  const flowers = await store.create('budgetItem', {
    title: 'Blumen',
    plan: 15_000_000,
    currency: 'VND',
    note: '',
  });
  await store.create('payment', {
    budgetItemId: rooms.id,
    amount: 50_000,
    currency: 'EUR',
    date: '2026-03-01',
    kind: 'deposit',
    fixedRate: 25_000,
  });
  await store.create('payment', {
    budgetItemId: flowers.id,
    amount: 3_000_000,
    currency: 'VND',
    date: '2026-03-02',
    kind: 'deposit',
  });
  return { hall, rooms, flowers };
}

const paymentRow = (minor: number) =>
  within(screen.getByRole('heading', { name: 'Zahlungen' }).closest('section')!)
    .getByText(formatMoney(minor, 'EUR'))
    .closest('button')!;
const summaryOf = () => screen.getByRole('group', { name: 'Zusammenfassung' });
/** Der Kasten einer Zahl im Kopf: Beschriftung, große und kleine Währung. */
const figure = (label: string) => within(within(summaryOf()).getByText(label).parentElement!);
const categoryButton = (name: string) => within(screen.getByRole('heading', { name, level: 3 })).getByRole('button');
const sectionOf = (name: string) => screen.getByRole('heading', { name, level: 3 }).closest('section')!;
const rowOf = (title: string) => within(screen.getByText(title).closest('li')!);
const unfold = (...names: string[]) => Promise.all(names.map((name) => fireEvent.click(categoryButton(name))));
const slices = () => [...document.querySelectorAll('.slice')];

function expected() {
  return summarizeBudget(store.list('budgetItem'), store.list('payment'), [...store.list('category')], RATE);
}

describe('Budget-Übersicht', () => {
  it('legt einen Posten in einer gewählten Kategorie über das „+“ an', async () => {
    const hall = await store.create('category', { name: 'Saal Süd', order: 1 });
    render(BudgetScreen);
    await fireEvent.click(screen.getByRole('button', { name: 'Posten hinzufügen' }));
    await fireEvent.input(screen.getByLabelText('Titel'), { target: { value: 'Dekoration' } });
    await fireEvent.input(screen.getByLabelText('Planbetrag'), { target: { value: '120' } });
    const note = screen.getByLabelText('Notiz') as HTMLTextAreaElement;
    expect(note.maxLength).toBe(MAX_LENGTH.note);
    await fireEvent.change(screen.getByLabelText('Kategorie'), { target: { value: hall.id } });
    await fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));

    await waitFor(() => expect(store.list('budgetItem')).toHaveLength(1));
    expect(store.list('budgetItem')[0]).toMatchObject({
      title: 'Dekoration',
      plan: 12_000,
      currency: 'EUR',
      categoryId: hall.id,
    });
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Saal Süd' })).toBeTruthy());
  });

  describe('neue Kategorie im Formular', () => {
    async function typeCategory(name: string): Promise<HTMLInputElement> {
      render(BudgetScreen);
      await fireEvent.click(screen.getByRole('button', { name: 'Posten hinzufügen' }));
      await fireEvent.input(screen.getByLabelText('Titel'), { target: { value: 'Dekoration' } });
      await fireEvent.input(screen.getByLabelText('Planbetrag'), { target: { value: '120' } });
      await fireEvent.change(screen.getByLabelText('Kategorie'), { target: { value: '\u0000new' } });
      const input = screen.getByPlaceholderText('Neue Kategorie …') as HTMLInputElement;
      input.focus();
      await fireEvent.input(input, { target: { value: name } });
      return input;
    }
    const dialogButton = (name: string) => within(screen.getByRole('dialog')).getAllByRole('button', { name })[0]!;

    it('entsteht mit dem Speichern des Formulars, auch ohne Enter', async () => {
      const input = await typeCategory('Blumen');
      // Wie am iPhone: Der Tipp auf „Speichern“ nimmt dem Feld erst den Fokus.
      input.blur();
      expect(store.list('category')).toEqual([]);
      await fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
      await waitFor(() => expect(store.list('budgetItem')).toHaveLength(1));
      expect(store.list('category').map((category) => category.name)).toEqual(['Blumen']);
      expect(store.list('budgetItem')[0]!.categoryId).toBe(store.list('category')[0]!.id);
    });

    it('entsteht nicht, wenn das Formular abgebrochen wird', async () => {
      const input = await typeCategory('Blumen');
      input.blur();
      // Der erste „Abbrechen“-Knopf im Dialog ist der des Formulars (Kopfzeile).
      await fireEvent.click(dialogButton('Abbrechen'));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      expect(store.list('category')).toEqual([]);
      expect(store.list('budgetItem')).toEqual([]);
    });

    it('entsteht sofort mit Enter oder „Hinzufügen“ und ist danach gewählt', async () => {
      const input = await typeCategory('Blumen');
      await fireEvent.keyDown(input, { key: 'Enter' });
      await waitFor(() => expect(store.list('category').map((category) => category.name)).toEqual(['Blumen']));
      expect((screen.getByLabelText('Kategorie') as HTMLSelectElement).value).toBe(store.list('category')[0]!.id);
      // Ein zweites Speichern legt nichts doppelt an.
      await fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
      await waitFor(() => expect(store.list('budgetItem')).toHaveLength(1));
      expect(store.list('category')).toHaveLength(1);
    });
  });

  it('legt einen Posten über das Blatt an', async () => {
    render(BudgetScreen);
    // Der zweite Knopf im Einstieg öffnet dasselbe Blatt wie das „+“ in der Kopfzeile.
    await fireEvent.click(screen.getByRole('button', { name: 'Posten einzeln anlegen' }));

    const save = screen.getByRole('button', { name: 'Speichern' }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);

    await fireEvent.input(screen.getByLabelText('Titel'), { target: { value: 'Fotograf Mẫu Ắng' } });
    expect(save.disabled).toBe(true);
    // Auch der Einstieg dahinter hat eine Währungswahl.
    await fireEvent.click(within(screen.getByRole('dialog')).getByRole('radio', { name: 'VND' }));
    await fireEvent.input(screen.getByLabelText('Planbetrag'), { target: { value: '0' } });
    expect(save.disabled).toBe(false);
    await fireEvent.input(screen.getByLabelText('Planbetrag'), { target: { value: '30.000.000' } });
    await fireEvent.input(screen.getByLabelText('Notiz'), { target: { value: 'Ganztags' } });
    await fireEvent.click(save);

    await waitFor(() => expect(store.list('budgetItem')).toHaveLength(1));
    const item = store.list('budgetItem')[0]!;
    expect(item).toMatchObject({
      title: 'Fotograf Mẫu Ắng',
      plan: 30_000_000,
      currency: 'VND',
      note: 'Ganztags',
    });
    expect(item.categoryId).toBeUndefined();
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Speichern' })).toBeNull());
    expect(screen.getByText('Fotograf Mẫu Ắng')).toBeTruthy();
  });

  it('zeigt Plan und Bezahltes genau wie die Auswertung, mit fixiertem Kurs je Zahlung', async () => {
    await seedRate();
    await seedBudget();
    render(BudgetScreen);

    const sums = expected();
    expect(sums.plan.total).not.toBeNull();
    expect(sums.actual.total).not.toBeNull();
    for (const [label, totals] of [
      ['Plan', sums.plan],
      ['Bezahlt', sums.actual],
    ] as const) {
      expect(figure(label).getByText(formatMoney(totals.total!.EUR, 'EUR')).classList.contains('main')).toBe(true);
      expect(figure(label).getByText(formatMoney(totals.total!.VND, 'VND')).classList.contains('sub')).toBe(true);
    }

    // Die 500 € der ersten Zahlung zählen zu ihrem fixierten Kurs 25.000, nicht zum geltenden.
    const fixed = 12_500_000;
    const dong = 3_000_000;
    expect(sums.actual.total!.VND).toBe(fixed + dong);
  });

  it('gruppiert nach Kategorie, „Ohne Kategorie“ zuletzt, und öffnet den Posten', async () => {
    await seedRate();
    const { rooms, flowers } = await seedBudget();
    render(BudgetScreen);

    const headings = screen.getAllByRole('heading', { level: 3 }).map((h) => h.querySelector('.name')!.textContent);
    expect(headings).toEqual(['Saal Süd', 'Ohne Kategorie']);
    // Zugeklappt nennt die Zeile Bezahltes, Plan und Zahl der Posten; die Posten selbst stehen nicht da.
    expect(categoryButton('Saal Süd').getAttribute('aria-expanded')).toBe('false');
    expect(within(sectionOf('Saal Süd')).getByText('1 Posten')).toBeTruthy();
    expect(screen.queryByText('Saalmiete')).toBeNull();

    await unfold('Saal Süd', 'Ohne Kategorie');
    const sums = expected();
    expect(within(sectionOf('Saal Süd')).getByText('Saalmiete')).toBeTruthy();
    expect(within(sectionOf('Saal Süd')).queryByText('Blumen')).toBeNull();
    // Zeile: links das Bezahlte, rechts der Plan – groß in derselben Hauptwährung wie die Summen
    // oben, darunter umgerechnet. So bleibt die Spalte der großen Zahlen vergleichbar.
    const line = sums.groups[0]!.lines[0]!;
    const row = rowOf('Saalmiete');
    expect(row.getByText(`${formatMoney(line.actual.total!.EUR, 'EUR')} bezahlt`)).toBeTruthy();
    expect(row.getByText(formatMoney(rooms.plan, 'EUR')).classList.contains('main')).toBe(true);
    expect(row.getByText(formatMoney(line.plan.total!.VND, 'VND')).classList.contains('sub')).toBe(true);
    // Auch ein Posten, der in VND eingegeben ist: der eingegebene Betrag steht als zweite Zeile da.
    const flowerLine = sums.groups[1]!.lines[0]!;
    const flowerRow = rowOf('Blumen');
    expect(flowerRow.getByText(`${formatMoney(flowerLine.actual.total!.EUR, 'EUR')} bezahlt`)).toBeTruthy();
    expect(flowerRow.getByText(formatMoney(flowerLine.plan.total!.EUR, 'EUR')).classList.contains('main')).toBe(true);
    expect(flowerRow.getByText(formatMoney(flowers.plan, 'VND')).classList.contains('sub')).toBe(true);

    await fireEvent.click(screen.getByRole('button', { name: /Blumen/ }));
    expect(nav.stacks[nav.tab].at(-1)).toEqual({ name: 'budgetItem', params: { id: flowers.id } });
  });

  it('nennt den Rest zum Plan und – wenn mehr bezahlt als geplant ist – die Überschreitung in Worten', async () => {
    await seedRate();
    const { rooms } = await seedBudget();
    const view = render(BudgetScreen);
    const sums = expected();
    const standing = within(within(summaryOf()).getByTestId('budget-standing'));
    expect(standing.getByText('Rest')).toBeTruthy();
    // Was das Gold im Tablett misst, steht in dessen Mitte.
    const percent = Math.floor((sums.actual.total!.EUR / sums.plan.total!.EUR) * 100);
    expect(document.querySelector('.center .percent')!.textContent).toBe(`${percent}\u00a0%`);
    expect(standing.getByText(formatMoney(sums.plan.total!.EUR - sums.actual.total!.EUR, 'EUR'))).toBeTruthy();
    expect(standing.getByText(formatMoney(sums.plan.total!.VND - sums.actual.total!.VND, 'VND'))).toBeTruthy();
    view.unmount();

    // Eine Zahlung, die den ganzen Plan übersteigt.
    await store.create('payment', {
      budgetItemId: rooms.id,
      amount: sums.plan.total!.EUR + 12_345,
      currency: 'EUR',
      date: '2026-04-01',
      kind: 'rest',
    });
    render(BudgetScreen);
    const after = expected();
    const over = within(within(summaryOf()).getByTestId('budget-standing'));
    expect(over.queryByText('Rest')).toBeNull();
    expect(over.getByText('Über dem Plan')).toBeTruthy();
    expect(over.getByText(formatMoney(after.actual.total!.EUR - after.plan.total!.EUR, 'EUR'))).toBeTruthy();
  });

  it('zeigt in der Zeile jeder Kategorie deren Plan und Bezahltes', async () => {
    await seedRate();
    const { hall } = await seedBudget();
    // Zweite und dritte Position, damit die Gruppensummen von jeder Einzelzeile abweichen.
    const deco = await store.create('budgetItem', {
      categoryId: hall.id,
      title: 'Dekoration',
      plan: 70_000,
      currency: 'EUR',
      note: '',
    });
    await store.create('payment', {
      budgetItemId: deco.id,
      amount: 20_000,
      currency: 'EUR',
      date: '2026-03-03',
      kind: 'rest',
    });
    await store.create('budgetItem', { title: 'Musik', plan: 4_000_000, currency: 'VND', note: '' });
    render(BudgetScreen);

    const sums = expected();
    expect(sums.groups).toHaveLength(2);
    for (const group of sums.groups) {
      const head = within(categoryButton(group.category?.name ?? 'Ohne Kategorie'));
      const text = (currency: 'EUR' | 'VND') =>
        `${formatMoney(group.actual.total![currency], currency)} von ${formatMoney(group.plan.total![currency], currency)} bezahlt`;
      expect(head.getByText(text('EUR'))).toBeTruthy();
      expect(head.getByText('2 Posten')).toBeTruthy();
      budgetView.currency = 'VND';
      expect(await head.findByText(text('VND'))).toBeTruthy();
      budgetView.currency = 'EUR';
      await head.findByText(text('EUR'));
    }
    // Die Gruppensumme ist mehr als jede Einzelzeile.
    const hallGroup = sums.groups[0]!;
    expect(hallGroup.plan.total!.EUR).toBeGreaterThan(hallGroup.lines[0]!.plan.total!.EUR);
  });

  it('zeigt ohne Kurs im Untertitel eines Postens nur echte Beträge, auch bei gemischten Währungen', async () => {
    const item = await store.create('budgetItem', { title: 'Torte Mẫu', plan: 80_000, currency: 'EUR', note: '' });
    const pure = await store.create('budgetItem', { title: 'Tisch', plan: 30_000, currency: 'EUR', note: '' });
    await store.create('payment', {
      budgetItemId: item.id,
      amount: 5_000_000,
      currency: 'VND',
      date: '2026-03-01',
      kind: 'deposit',
    });
    // Mit fixiertem Kurs lässt sich die Zahlung auch ohne geltenden Kurs umrechnen.
    const fixed = await store.create('budgetItem', { title: 'Kuchen', plan: 20_000, currency: 'EUR', note: '' });
    await store.create('payment', {
      budgetItemId: fixed.id,
      amount: 5_000_000,
      currency: 'VND',
      date: '2026-03-01',
      kind: 'deposit',
      fixedRate: 25_000,
    });
    await store.create('payment', {
      budgetItemId: pure.id,
      amount: 10_000,
      currency: 'EUR',
      date: '2026-03-01',
      kind: 'deposit',
    });
    render(BudgetScreen);
    await unfold('Ohne Kategorie');

    // Nicht „0,00 € bezahlt“: die Zahlung in der anderen Währung darf nicht verschwinden – und eine
    // leere Währung steht nicht als „+ 0“ daneben.
    expect(rowOf('Torte Mẫu').getByText(`${formatMoney(5_000_000, 'VND')} bezahlt`)).toBeTruthy();
    expect(screen.getByText(`${formatMoney(10_000, 'EUR')} bezahlt`)).toBeTruthy();
    // Mit fixiertem Kurs lässt sich das Bezahlte in der Währung des Postens nennen, neben dessen Plan.
    expect(rowOf('Kuchen').getByText(`${formatMoney(20_000, 'EUR')} bezahlt`)).toBeTruthy();
  });

  it('nennt ohne Kurs das Bezahlte eines VND-Postens mit fixiertem Kurs in VND, nicht in EUR', async () => {
    const hall = await store.create('budgetItem', { title: 'Saal', plan: 27_000_000, currency: 'VND', note: '' });
    await store.create('payment', {
      budgetItemId: hall.id,
      amount: 26_500_000,
      currency: 'VND',
      date: '2026-03-01',
      kind: 'deposit',
      fixedRate: 26_000,
    });
    render(BudgetScreen);
    await unfold('Ohne Kategorie');
    expect(rowOf('Saal').getByText(`${formatMoney(26_500_000, 'VND')} bezahlt`)).toBeTruthy();
    // Verglichen wird in der einen Währung des Postens: Es bleibt ein Rest, keine Überschreitung.
    const standing = within(within(summaryOf()).getByTestId('budget-standing'));
    expect(standing.getByText('Rest')).toBeTruthy();
    expect(standing.getByText(formatMoney(500_000, 'VND'))).toBeTruthy();
    expect(document.querySelector('.center .percent')!.textContent).toBe('98\u00a0%');
    // Ohne Kurs gibt es nichts umzuschalten.
    expect(screen.queryByRole('button', { name: /wechseln zu/ })).toBeNull();
  });

  it('sagt mit Kurs ausdrücklich, wenn EUR wegen eines fixierten Kurses etwas anderes sagt als der Balken', async () => {
    await seedRate();
    const hall = await store.create('budgetItem', { title: 'Saal', plan: 27_000_000, currency: 'VND', note: '' });
    const deposit = await store.create('payment', {
      budgetItemId: hall.id,
      amount: 26_500_000,
      currency: 'VND',
      date: '2026-03-01',
      kind: 'deposit',
      fixedRate: 26_000,
    });
    const view = render(BudgetScreen);
    const sums = expected();
    // In VND fehlt noch etwas, in EUR liegt das Bezahlte schon über dem Plan.
    expect(sums.actual.total!.EUR).toBeGreaterThan(sums.plan.total!.EUR);
    const beyond = formatMoney(sums.actual.total!.EUR - sums.plan.total!.EUR, 'EUR');

    // Die Zeile nennt neben dem Bezahlten in EUR das in VND, an dem der Balken misst.
    await unfold('Ohne Kategorie');
    expect(
      rowOf('Saal').getByText(`${formatMoney(sums.actual.total!.EUR, 'EUR')} (${formatMoney(26_500_000, 'VND')}) bezahlt`),
    ).toBeTruthy();
    const standing = within(within(summaryOf()).getByTestId('budget-standing'));
    expect(standing.getByText('Rest')).toBeTruthy();
    expect(standing.getByText(formatMoney(500_000, 'VND'))).toBeTruthy();
    expect(within(summaryOf()).getByText(`In EUR gerechnet: ${beyond} über dem Plan`)).toBeTruthy();
    view.unmount();

    // Ohne fixierten Kurs sagen beide Währungen dasselbe: keine zusätzliche Zeile, Bezahltes nur in EUR.
    await store.update('payment', deposit.id, { fixedRate: undefined });
    render(BudgetScreen);
    const plain = expected();
    expect(rowOf('Saal').getByText(`${formatMoney(plain.actual.total!.EUR, 'EUR')} bezahlt`)).toBeTruthy();
    expect(within(summaryOf()).queryByText(/gerechnet/)).toBeNull();
  });

  it('zeigt keinen zusätzlichen Hinweis, wenn EUR nur durch Rundung vom Plan abweicht', async () => {
    await seedRate();
    const hall = await store.create('budgetItem', { title: 'Saal', plan: 27_000_000, currency: 'VND', note: '' });
    // Genau der Plan in zwei Raten: Jede wird einzeln auf Cent gerundet, der Plan als Summe.
    for (const amount of [13_500_135, 13_499_865]) {
      await store.create('payment', { budgetItemId: hall.id, amount, currency: 'VND', date: '2026-03-01', kind: 'deposit' });
    }
    render(BudgetScreen);
    const sums = expected();
    expect(sums.actual.total!.EUR).not.toBe(sums.plan.total!.EUR);
    await unfold('Ohne Kategorie');
    expect(rowOf('Saal').getByText(`${formatMoney(sums.actual.total!.EUR, 'EUR')} bezahlt`)).toBeTruthy();
    expect(document.querySelector('.center .percent')!.textContent).toBe('100\u00a0%');
    expect(within(summaryOf()).queryByText(/gerechnet/)).toBeNull();
  });

  it('zeigt ohne Kurs die Summen je Währung und „Kurs fehlt“', async () => {
    await seedBudget();
    render(BudgetScreen);
    const sums = summarizeBudget(store.list('budgetItem'), store.list('payment'), store.list('category'), undefined);
    expect(sums.plan.total).toBeNull();

    const card = within(summaryOf());
    expect(
      card.getByText(`${formatMoney(sums.plan.native.EUR, 'EUR')} + ${formatMoney(sums.plan.native.VND, 'VND')}`),
    ).toBeTruthy();
    expect(
      card.getByText(`${formatMoney(sums.actual.native.EUR, 'EUR')} + ${formatMoney(sums.actual.native.VND, 'VND')}`),
    ).toBeTruthy();
    expect(card.getByText('Kurs fehlt – in den Einstellungen eintragen')).toBeTruthy();
    // Gemischte Währungen lassen sich ohne Kurs nicht vergleichen: kein Rest, kein Tablett.
    expect(card.queryByTestId('budget-standing')).toBeNull();
    expect(slices()).toHaveLength(0);
  });

  it('beschreibt Tageskurs, manuellen Kurs und älteren Tageskurs', async () => {
    await seedBudget();
    render(BudgetScreen);
    expect(screen.getByText('Kurs fehlt – in den Einstellungen eintragen')).toBeTruthy();

    await seedRate();
    expect(await screen.findByText(`${formatRate(RATE)} · Tageskurs vom ${formatDay(utcToday())}`)).toBeTruthy();

    const old = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);
    await seedRate('frankfurter', old);
    await setManualRate(28_000);
    expect(await screen.findByText(`${formatRate(28_000)} · manueller Kurs`)).toBeTruthy();

    await setManualRate(undefined);
    expect(await screen.findByText(`${formatRate(RATE)} · älterer Tageskurs vom ${formatDay(old)}`)).toBeTruthy();
  });

  it('zeigt den Quellenhinweis als externen Link, wenn die Quelle „er-api“ ist', async () => {
    await seedBudget();
    await seedRate('er-api');
    render(BudgetScreen);
    const link = screen.getByRole('link', { name: 'Rates By Exchange Rate API' }) as HTMLAnchorElement;
    expect(link.href).toBe('https://www.exchangerate-api.com/');
    expect(link.target).toBe('_blank');
    expect(link.rel).toContain('noopener');
  });

  it('zeigt keinen Quellenhinweis bei der Hauptquelle', async () => {
    await seedBudget();
    await seedRate('frankfurter');
    render(BudgetScreen);
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('zählt Zahlungen gelöschter Posten nicht in der Gesamtsumme', async () => {
    await seedRate();
    const { rooms, flowers } = await seedBudget();
    await store.remove(rooms.id);
    render(BudgetScreen);

    const sums = expected();
    // Nur die Zahlung für „Blumen“ bleibt.
    expect(sums.actual.native).toEqual({ EUR: 0, VND: 3_000_000 });
    const card = within(summaryOf());
    expect(card.getByText(formatMoney(sums.actual.total!.EUR, 'EUR'))).toBeTruthy();
    expect(card.getByText(formatMoney(sums.actual.total!.VND, 'VND'))).toBeTruthy();
    expect(store.list('payment')).toHaveLength(2);
    expect(store.get('budgetItem', flowers.id)).toBeTruthy();
  });
});

describe('Budgetposten', () => {
  async function seedItem() {
    return store.create('budgetItem', {
      title: 'Torte Mẫu',
      plan: 80_000,
      currency: 'EUR',
      note: 'Drei Etagen',
    });
  }

  it('geht zurück, wenn der Posten nicht mehr besteht', async () => {
    push('budgetItem', { id: 'weg' });
    expect(nav.stacks[nav.tab]).toHaveLength(1);
    render(BudgetItemPage, { params: { id: 'weg' } });
    await waitFor(() => expect(nav.stacks[nav.tab]).toHaveLength(0));
  });

  it('zeigt Plan, Notiz und den verknüpften Dienstleister', async () => {
    await seedRate();
    const vendor = await store.create('vendor', {
      name: 'Saal Eins',
      phone: '',
      zalo: '',
      email: '',
      address: '',
      status: 'booked',
      notes: '',
    });
    const item = await store.create('budgetItem', {
      title: 'Saal',
      plan: 100_000,
      currency: 'EUR',
      note: 'Mit Technik',
      vendorId: vendor.id,
    });
    render(BudgetItemPage, { params: { id: item.id } });
    expect(screen.getByText('Mit Technik')).toBeTruthy();
    // Ohne Zahlung steht der offene Betrag als nächster Schritt da, auch ohne Termin.
    const next = within(within(screen.getByRole('heading', { name: 'Zahlungen' }).closest('section')!).getByRole('listitem'));
    expect(next.getByText(`Rest: ${formatMoney(100_000, 'EUR')}`)).toBeTruthy();
    expect(next.getByText('noch ohne Termin')).toBeTruthy();
    expect(screen.queryByText('Noch keine Zahlungen')).toBeNull();
    expect(figure('Plan').getByText(formatMoney(100_000 * (RATE / 100), 'VND'))).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: /Saal Eins/ }));
    expect(nav.stacks[nav.tab].at(-1)).toEqual({ name: 'vendor', params: { id: vendor.id } });
  });

  it('sagt ohne Zahlung und ohne offenen Betrag, dass es noch keine Zahlungen gibt', async () => {
    const item = await store.create('budgetItem', { title: 'Saal', plan: 0, currency: 'EUR', note: '' });
    render(BudgetItemPage, { params: { id: item.id } });
    expect(screen.getByText('Noch keine Zahlungen')).toBeTruthy();
    expect(screen.queryByRole('listitem')).toBeNull();
  });

  it('legt eine Anzahlung in VND mit fixiertem Kurs an und rechnet das Bezahlte damit', async () => {
    await seedRate();
    const item = await seedItem();
    render(BudgetItemPage, { params: { id: item.id } });

    await fireEvent.click(screen.getByRole('button', { name: 'Zahlung hinzufügen' }));
    const save = screen.getByRole('button', { name: 'Speichern' }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);

    await fireEvent.click(screen.getByRole('radio', { name: 'VND' }));
    await fireEvent.input(screen.getByLabelText('Betrag'), { target: { value: '5.400.000' } });
    await fireEvent.input(screen.getByLabelText('Fixierter Kurs (optional)'), { target: { value: '25.000' } });
    expect(save.disabled).toBe(false);
    await fireEvent.click(save);

    await waitFor(() => expect(store.list('payment')).toHaveLength(1));
    const payment = store.list('payment')[0]!;
    expect(payment).toMatchObject({
      budgetItemId: item.id,
      amount: 5_400_000,
      currency: 'VND',
      kind: 'deposit',
      fixedRate: 25_000,
      date: clock.today,
    });

    const sums = summarizeBudget([item], store.list('payment'), [], RATE);
    // 5.400.000 ₫ zu 25.000 ergeben 216 €; zum geltenden Kurs wären es weniger.
    expect(sums.actual.total!.EUR).toBe(21_600);
    expect(figure('Bezahlt').getByText(formatMoney(sums.actual.total!.EUR, 'EUR'))).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Speichern' })).toBeNull());
    expect(figure('Bezahlt').getByText(formatMoney(5_400_000, 'VND'))).toBeTruthy();
    const rows = within(screen.getByRole('heading', { name: 'Zahlungen' }).closest('section')!).getAllByRole('listitem');
    // Die Zahlung und dahinter, was von 800 € nach 216 € noch offen ist.
    expect(rows).toHaveLength(2);
    expect(within(rows[1]!).getByText(`Rest: ${formatMoney(58_400, 'EUR')}`)).toBeTruthy();
    const entry = within(rows[0]!);
    expect(entry.getByText(formatMoney(5_400_000, 'VND'))).toBeTruthy();
    expect(entry.getByText(`${formatDay(clock.today)} · Anzahlung`)).toBeTruthy();
    expect(entry.getByText(`Kurs fixiert: ${formatRate(25_000)}`)).toBeTruthy();
    // Umgerechnet zu ihrem fixierten Kurs, nicht zum geltenden.
    expect(entry.getByText(formatMoney(21_600, 'EUR'))).toBeTruthy();
  });

  it('sperrt das Speichern bei ungültigem fixierten Kurs', async () => {
    const item = await seedItem();
    render(BudgetItemPage, { params: { id: item.id } });
    await fireEvent.click(screen.getByRole('button', { name: 'Zahlung hinzufügen' }));
    await fireEvent.input(screen.getByLabelText('Betrag'), { target: { value: '100' } });
    const save = screen.getByRole('button', { name: 'Speichern' }) as HTMLButtonElement;
    expect(save.disabled).toBe(false);

    await fireEvent.input(screen.getByLabelText('Fixierter Kurs (optional)'), { target: { value: 'abc' } });
    expect(screen.getByText(RATE_ERROR)).toBeTruthy();
    expect(save.disabled).toBe(true);
    await fireEvent.click(save);
    expect(store.list('payment')).toHaveLength(0);

    // „27“ statt „27.000“ ist gültig als Zahl, aber außerhalb des plausiblen Bereichs.
    await fireEvent.input(screen.getByLabelText('Fixierter Kurs (optional)'), { target: { value: '27' } });
    expect(screen.getByText(RATE_ERROR)).toBeTruthy();
    expect(save.disabled).toBe(true);
    await fireEvent.input(screen.getByLabelText('Fixierter Kurs (optional)'), { target: { value: '27.000' } });
    expect(screen.queryByText(RATE_ERROR)).toBeNull();
    expect(save.disabled).toBe(false);

    await fireEvent.input(screen.getByLabelText('Fixierter Kurs (optional)'), { target: { value: '' } });
    expect(save.disabled).toBe(false);
    await fireEvent.click(save);
    await waitFor(() => expect(store.list('payment')).toHaveLength(1));
    expect(store.list('payment')[0]!.fixedRate).toBeUndefined();
  });

  it('verlangt einen Betrag über null und ändert eine Zahlung', async () => {
    const item = await seedItem();
    const payment = await store.create('payment', {
      budgetItemId: item.id,
      amount: 10_000,
      currency: 'EUR',
      date: '2026-04-01',
      kind: 'deposit',
      fixedRate: 26_000,
    });
    render(BudgetItemPage, { params: { id: item.id } });
    await fireEvent.click(paymentRow(10_000));

    const save = screen.getByRole('button', { name: 'Speichern' }) as HTMLButtonElement;
    expect((screen.getByLabelText('Fixierter Kurs (optional)') as HTMLInputElement).value).toBe('26.000');
    await fireEvent.input(screen.getByLabelText('Betrag'), { target: { value: '0' } });
    expect(save.disabled).toBe(true);
    await fireEvent.input(screen.getByLabelText('Betrag'), { target: { value: '250' } });
    await fireEvent.click(screen.getByRole('radio', { name: 'Rest' }));
    await fireEvent.input(screen.getByLabelText('Fixierter Kurs (optional)'), { target: { value: '' } });
    await fireEvent.click(save);

    await waitFor(() => expect(store.get('payment', payment.id)?.amount).toBe(25_000));
    expect(store.get('payment', payment.id)).toMatchObject({ kind: 'rest' });
    expect(store.get('payment', payment.id)?.fixedRate).toBeUndefined();
    expect(store.list('payment')).toHaveLength(1);
  });

  it('löscht eine Zahlung sofort; „Rückgängig“ holt sie zurück', async () => {
    const item = await seedItem();
    const payment = await store.create('payment', {
      budgetItemId: item.id,
      amount: 10_000,
      currency: 'EUR',
      date: '2026-04-01',
      kind: 'rest',
    });
    render(BudgetItemPage, { params: { id: item.id } });
    await fireEvent.click(paymentRow(10_000));
    await fireEvent.click(screen.getByRole('button', { name: 'Löschen' }));
    await waitFor(() => expect(store.list('payment')).toHaveLength(0));
    await waitFor(() => expect(toast.current?.actionLabel).toBe('Rückgängig'));
    toast.current!.action!();
    await waitFor(() => expect(store.get('payment', payment.id)).toMatchObject({ amount: 10_000, kind: 'rest', date: '2026-04-01' }));
  });

  it('überschreibt beim Speichern nicht, was der Partner währenddessen am Plan geändert hat', async () => {
    const item = await seedItem();
    push('budgetItem', { id: item.id });
    render(BudgetItemPage, { params: { id: item.id } });

    await fireEvent.click(screen.getByRole('button', { name: 'Bearbeiten' }));
    const current = store.get('budgetItem', item.id)!;
    await store.applyRemote([{ ...current, plan: 120_000, updatedAt: current.updatedAt + 10 }]);
    await fireEvent.input(screen.getByLabelText('Notiz'), { target: { value: 'Vier Etagen' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(store.get('budgetItem', item.id)?.note).toBe('Vier Etagen'));
    expect(store.get('budgetItem', item.id)?.plan).toBe(120_000);
  });

  it('bearbeitet und löscht den Posten, ohne seine Zahlungen zu löschen', async () => {
    const item = await seedItem();
    await store.create('payment', {
      budgetItemId: item.id,
      amount: 10_000,
      currency: 'EUR',
      date: '2026-04-01',
      kind: 'deposit',
    });
    push('budgetItem', { id: item.id });
    render(BudgetItemPage, { params: { id: item.id } });

    await fireEvent.click(screen.getByRole('button', { name: 'Bearbeiten' }));
    await fireEvent.input(screen.getByLabelText('Titel'), { target: { value: 'Torte Neu' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(store.get('budgetItem', item.id)?.title).toBe('Torte Neu'));
    expect(store.get('budgetItem', item.id)).toMatchObject({ plan: 80_000, note: 'Drei Etagen' });
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Speichern' })).toBeNull());
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Torte Neu');

    await fireEvent.click(screen.getByRole('button', { name: 'Bearbeiten' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Löschen' }));
    await waitFor(() => expect(store.get('budgetItem', item.id)).toBeUndefined());
    expect(store.list('payment')).toHaveLength(1);
    await waitFor(() => expect(nav.stacks[nav.tab]).toHaveLength(0));

    await waitFor(() => expect(toast.current?.actionLabel).toBe('Rückgängig'));
    toast.current!.action!();
    await waitFor(() => expect(store.get('budgetItem', item.id)).toMatchObject({ title: 'Torte Neu', plan: 80_000 }));
  });

  const seedGuests = async () => {
    const base = { side: 'both', household: '', note: '', fromGermany: false } as const;
    await store.create('guest', { ...base, name: 'Gast Eins', status: 'yes', companions: 10 });
    await store.create('guest', { ...base, name: 'Gast Zwei', status: 'open', companions: 1 });
    await store.create('guest', { ...base, name: 'Gast Drei', status: 'no', companions: 4 });
  };

  it('rechnet einen Betrag je Person oder je Tisch schon beim Tippen aus und speichert die Bezugsgröße', async () => {
    await seedGuests();
    const item = await seedItem();
    render(BudgetItemPage, { params: { id: item.id } });
    await fireEvent.click(screen.getByRole('button', { name: 'Bearbeiten' }));
    await fireEvent.click(screen.getByRole('radio', { name: 'je Person' }));
    await fireEvent.input(screen.getByLabelText('Planbetrag'), { target: { value: '18' } });
    // Zusagen und Offene mit Begleitung: 11 + 2 Personen, also 2 Tische.
    expect(screen.getByText(`13 Personen × ${formatMoney(1_800, 'EUR')} = ${formatMoney(23_400, 'EUR')}`)).toBeTruthy();
    await fireEvent.click(screen.getByRole('radio', { name: 'je Tisch' }));
    expect(screen.getByText(`2 Tische × ${formatMoney(1_800, 'EUR')} = ${formatMoney(3_600, 'EUR')}`)).toBeTruthy();
    await fireEvent.click(screen.getByRole('radio', { name: 'je Person' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));

    await waitFor(() => expect(store.get('budgetItem', item.id)).toMatchObject({ plan: 1_800, per: 'person' }));
    // Die Seite rechnet mit der Gästeliste, die Herleitung steht dabei.
    expect(figure('Plan').getByText(formatMoney(23_400, 'EUR'))).toBeTruthy();
    expect(screen.getByText(`13 × ${formatMoney(1_800, 'EUR')}`)).toBeTruthy();

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await fireEvent.click(screen.getByRole('button', { name: 'Bearbeiten' }));
    await fireEvent.click(screen.getByRole('radio', { name: 'gesamt' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(store.get('budgetItem', item.id)?.per).toBeUndefined());
    expect(store.get('budgetItem', item.id)?.plan).toBe(1_800);
  });

  it('sagt bei leerer Gästeliste, warum „je Person“ noch nichts ergibt', async () => {
    const item = await seedItem();
    render(BudgetItemPage, { params: { id: item.id } });
    await fireEvent.click(screen.getByRole('button', { name: 'Bearbeiten' }));
    await fireEvent.click(screen.getByRole('radio', { name: 'je Person' }));
    expect(screen.getByText(/sobald sie eure ungefähre Gästezahl kennt/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Gästezahl schätzen' })).toBeTruthy();
    expect(screen.queryByText(/0 Personen/)).toBeNull();
  });

  it('zeigt den offenen Rest mit Fälligkeit am Ende der Zeitleiste und belegt damit die Zahlung vor', async () => {
    const item = await seedItem();
    await store.create('payment', { budgetItemId: item.id, amount: 30_000, currency: 'EUR', date: '2026-04-01', kind: 'deposit' });
    render(BudgetItemPage, { params: { id: item.id } });
    await fireEvent.click(screen.getByRole('button', { name: 'Bearbeiten' }));
    const due = addDays(clock.today, -3);
    await fireEvent.input(screen.getByLabelText('Fällig am (optional)'), { target: { value: due } });
    await fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(store.get('budgetItem', item.id)?.dueDate).toBe(due));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    const last = within(screen.getAllByRole('listitem').at(-1)!);
    expect(last.getByText('überfällig')).toBeTruthy();
    expect(last.getByText(`Fällig am ${formatDay(due)}`)).toBeTruthy();
    await fireEvent.click(last.getByText(`Rest: ${formatMoney(50_000, 'EUR')}`));
    expect((screen.getByLabelText('Betrag') as HTMLInputElement).value).toBe('500,00');
    await fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(store.list('payment')).toHaveLength(2));
    expect(store.list('payment').find((payment) => payment.kind === 'rest')).toMatchObject({ amount: 50_000, date: clock.today });
    // Bezahlt: Der Hinweis auf die Fälligkeit ist weg.
    await waitFor(() => expect(screen.queryByText('überfällig')).toBeNull());
  });

  it('fragt nach der Fälligkeit des Rests und führt ihn danach unter den offenen Zahlungen', async () => {
    const item = await seedItem();
    render(BudgetItemPage, { params: { id: item.id } });
    await fireEvent.click(screen.getByRole('button', { name: 'Zahlung hinzufügen' }));
    const due = () => screen.queryByLabelText('Rest fällig am (optional)');
    const amount = (value: string) => fireEvent.input(screen.getByLabelText('Betrag'), { target: { value } });
    expect(due()).toBeNull();
    // Was alles deckt, lässt nichts offen.
    await amount('800');
    expect(due()).toBeNull();
    await amount('240');
    const day = addDays(clock.today, 30);
    await fireEvent.input(due()!, { target: { value: day } });
    await fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));

    await waitFor(() => expect(store.get('budgetItem', item.id)?.dueDate).toBe(day));
    expect(store.list('payment')).toMatchObject([{ amount: 24_000 }]);
    const open = openPayments(store.list('budgetItem'), store.list('payment'), headcount([]), undefined);
    expect(open).toMatchObject([{ dueDate: day, rest: 56_000 }]);

    // Mit Fälligkeit am Posten ist nichts mehr zu fragen.
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await fireEvent.click(screen.getByRole('button', { name: 'Zahlung hinzufügen' }));
    await amount('10');
    expect(due()).toBeNull();
  });

  it('speichert keine Fälligkeit, wenn der Betrag am Ende doch alles deckt, und fragt nicht beim Ändern', async () => {
    const item = await seedItem();
    render(BudgetItemPage, { params: { id: item.id } });
    await fireEvent.click(screen.getByRole('button', { name: 'Zahlung hinzufügen' }));
    await fireEvent.input(screen.getByLabelText('Betrag'), { target: { value: '100' } });
    await fireEvent.input(screen.getByLabelText('Rest fällig am (optional)'), { target: { value: addDays(clock.today, 9) } });
    await fireEvent.input(screen.getByLabelText('Betrag'), { target: { value: '800' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(store.list('payment')).toHaveLength(1));
    expect(store.get('budgetItem', item.id)?.dueDate).toBeUndefined();

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await fireEvent.click(paymentRow(80_000));
    await fireEvent.input(screen.getByLabelText('Betrag'), { target: { value: '100' } });
    expect(screen.queryByLabelText('Rest fällig am (optional)')).toBeNull();
  });

  it('füllt den Betrag über die Schnellwahl und bietet keinen Anteil über dem Rest an', async () => {
    const item = await seedItem();
    await store.create('payment', { budgetItemId: item.id, amount: 50_000, currency: 'EUR', date: '2026-04-01', kind: 'deposit' });
    render(BudgetItemPage, { params: { id: item.id } });
    await fireEvent.click(screen.getByRole('button', { name: 'Zahlung hinzufügen' }));
    const quick = within(screen.getByRole('group', { name: /Schnellwahl/ }));
    // Offen sind 300 €: Die Hälfte des Plans (400 €) wäre schon zu viel, 30 % (240 €) nicht.
    expect(quick.queryByRole('button', { name: 'Hälfte' })).toBeNull();
    await fireEvent.click(screen.getByRole('radio', { name: 'VND' }));
    await fireEvent.click(quick.getByRole('button', { name: /^30/ }));
    expect((screen.getByLabelText('Betrag') as HTMLInputElement).value).toBe('240,00');
    expect(screen.getByRole('radio', { name: 'EUR' }).getAttribute('aria-checked')).toBe('true');
    await fireEvent.click(quick.getByText(`Rest: ${formatMoney(30_000, 'EUR')}`));
    expect((screen.getByLabelText('Betrag') as HTMLInputElement).value).toBe('300,00');
    await fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(store.list('payment')).toHaveLength(2));
    expect(store.list('payment').find((payment) => payment.amount === 30_000)).toMatchObject({ currency: 'EUR', kind: 'rest' });
  });
});

describe('Lacktablett und Kategorien', () => {
  const center = () => document.querySelector('.center')!.textContent!.replace(/\s+/g, ' ').trim();

  it('wählt ein Fach, klappt die Kategorie auf und hebt die Auswahl beim zweiten Tippen oder in der Mitte auf', async () => {
    await seedRate();
    await seedBudget();
    render(BudgetScreen);
    const [hall] = expected().groups;
    const whole = center();
    expect(whole).toContain('bezahlt');
    expect(slices()).toHaveLength(2);

    await fireEvent.click(slices()[0]!);
    const percent = Math.floor((hall!.actual.total!.EUR / hall!.plan.total!.EUR) * 100);
    await waitFor(() => expect(center()).toBe(`${percent} % Saal Süd`));
    expect(slices()[0]!.classList.contains('selected')).toBe(true);
    expect(categoryButton('Saal Süd').getAttribute('aria-expanded')).toBe('true');
    await waitFor(() => expect(Element.prototype.scrollIntoView).toHaveBeenCalledTimes(1));
    const caption = `${formatMoney(hall!.actual.total!.EUR, 'EUR')} von ${formatMoney(hall!.plan.total!.EUR, 'EUR')} bezahlt`;
    // Einmal unter dem Tablett, einmal in der Liste.
    expect(screen.getAllByText(caption)).toHaveLength(2);

    await fireEvent.click(slices()[0]!);
    await waitFor(() => expect(center()).toBe(whole));
    await fireEvent.click(slices()[1]!);
    await waitFor(() => expect(center()).toContain('Ohne Kategorie'));
    await fireEvent.click(document.querySelector('.hub')!);
    await waitFor(() => expect(center()).toBe(whole));
  });

  it('wählt dasselbe Fach auch über die Liste', async () => {
    await seedRate();
    await seedBudget();
    render(BudgetScreen);
    await unfold('Saal Süd');
    expect(center()).toContain('Saal Süd');
    await unfold('Saal Süd');
    expect(center()).not.toContain('Saal Süd');
    expect(screen.queryByText('Saalmiete')).toBeNull();
  });

  it('stellt auf VND um, ohne etwas zu speichern, und nennt die Kosten je Person', async () => {
    await seedRate();
    await seedBudget();
    await store.create('guest', {
      name: 'Gast Eins', side: 'both', household: '', status: 'yes', companions: 3, note: '', fromGermany: false,
    });
    const before = JSON.stringify(store.everything());
    render(BudgetScreen);
    const sums = expected();
    expect(screen.getByText(`${formatMoney(Math.round(sums.plan.total!.EUR / 4), 'EUR')} je Person bei 4 Personen`)).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Beträge groß in EUR, wechseln zu VND' }));
    expect(figure('Plan').getByText(formatMoney(sums.plan.total!.VND, 'VND')).classList.contains('main')).toBe(true);
    expect(figure('Plan').getByText(formatMoney(sums.plan.total!.EUR, 'EUR')).classList.contains('sub')).toBe(true);
    expect(screen.getByText(`${formatMoney(Math.round(sums.plan.total!.VND / 4), 'VND')} je Person bei 4 Personen`)).toBeTruthy();
    expect(JSON.stringify(store.everything())).toBe(before);
  });

  it('nennt fällige Zahlungen mit Rest; „Bezahlt“ trägt den Rest mit einem Tippen ein, „Rückgängig“ nimmt ihn zurück', async () => {
    const { rooms, flowers } = await seedBudget();
    render(BudgetScreen);
    expect(screen.queryByRole('heading', { name: 'Fällige Zahlungen' })).toBeNull();
    await store.update('budgetItem', rooms.id, { dueDate: addDays(clock.today, 5) });
    await store.update('budgetItem', flowers.id, { dueDate: addDays(clock.today, -1) });

    const heading = await screen.findByRole('heading', { name: 'Fällige Zahlungen' });
    const rows = within(heading.closest('section')!).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(within(rows[0]!).getByText('Blumen')).toBeTruthy();
    expect(within(rows[0]!).getByText('überfällig')).toBeTruthy();
    expect(within(rows[0]!).getByText(formatMoney(12_000_000, 'VND'))).toBeTruthy();
    expect(within(rows[1]!).queryByText('überfällig')).toBeNull();
    expect(within(rows[1]!).getByText('in 5 Tagen')).toBeTruthy();

    toast.current = undefined;
    await fireEvent.click(screen.getByRole('button', { name: 'Als bezahlt eintragen: Blumen' }));
    await waitFor(() => expect(store.list('payment')).toHaveLength(3));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(store.list('payment').find((payment) => payment.amount === 12_000_000)).toMatchObject({
      budgetItemId: flowers.id, currency: 'VND', kind: 'rest', date: clock.today,
    });
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Als bezahlt eintragen: Blumen' })).toBeNull());
    await waitFor(() => expect(toast.current?.actionLabel).toBe('Rückgängig'));
    expect(flat(toast.current!.text)).toBe(`Eingetragen: ${formatMoney(12_000_000, 'VND')} bezahlt`);
    toast.current!.action!();
    await waitFor(() => expect(store.list('payment')).toHaveLength(2));
    expect(await screen.findByRole('button', { name: 'Als bezahlt eintragen: Blumen' })).toBeTruthy();
  });

  it('öffnet ohne bekannten Rest das Formular ohne Betrag, statt etwas einzutragen', async () => {
    const item = await store.create('budgetItem', { title: 'Saal', plan: 100_000, currency: 'EUR', note: '', dueDate: addDays(clock.today, 5) });
    // Ohne Kurs lässt sich die Zahlung in Đồng nicht vom Plan in Euro abziehen.
    await store.create('payment', { budgetItemId: item.id, amount: 5_000_000, currency: 'VND', date: '2026-03-01', kind: 'deposit' });
    render(BudgetScreen);
    expect(screen.queryByRole('button', { name: 'Als bezahlt eintragen: Saal' })).toBeNull();
    await fireEvent.click(screen.getByRole('button', { name: 'Zahlung eintragen: Saal' }));
    expect((screen.getByLabelText('Betrag') as HTMLInputElement).value).toBe('');
    expect(store.list('payment')).toHaveLength(1);
  });

  it('nennt bei fälligen Zahlungen in der anderen Währung den Gegenwert in der gewählten', async () => {
    const { rooms, flowers } = await seedBudget();
    await store.update('budgetItem', rooms.id, { dueDate: addDays(clock.today, 5) });
    await store.update('budgetItem', flowers.id, { dueDate: addDays(clock.today, 1) });
    render(BudgetScreen);
    const rows = () =>
      within(screen.getByRole('heading', { name: 'Fällige Zahlungen' }).closest('section')!).getAllByRole('listitem');
    // Ohne Kurs lässt sich nichts umrechnen.
    expect(screen.queryByText(/^≈/)).toBeNull();

    await seedRate();
    // Der Gegenwert ist der Rest, den auch die Seite des Postens nennt: Plan minus Bezahltes je Währung.
    const about = (id: string, to: 'EUR' | 'VND') => {
      const line = expected().groups.flatMap((group) => group.lines).find((entry) => entry.item.id === id)!;
      return `≈ ${formatMoney(line.plan.total![to] - line.actual.total![to], to)}`;
    };
    // Blumen ist in VND zu zahlen, groß steht EUR; der Saal ist schon in EUR und braucht keine zweite Zeile.
    await waitFor(() => expect(within(rows()[0]!).getByText(about(flowers.id, 'EUR'))).toBeTruthy());
    expect(within(rows()[0]!).getByText(formatMoney(12_000_000, 'VND'))).toBeTruthy();
    expect(within(rows()[1]!).queryByText(/^≈/)).toBeNull();

    await fireEvent.click(screen.getByRole('button', { name: 'Beträge groß in EUR, wechseln zu VND' }));
    expect(within(rows()[0]!).queryByText(/^≈/)).toBeNull();
    expect(within(rows()[1]!).getByText(about(rooms.id, 'VND'))).toBeTruthy();
  });

  it.each([
    { plan: 95_000_000, currency: 'VND', paid: 150_000, paidIn: 'EUR', lead: 'EUR' },
    { plan: 400_000, currency: 'EUR', paid: 36_000_000, paidIn: 'VND', lead: 'VND' },
  ] as const)(
    'nennt für den fälligen Rest ($currency) bei fixiertem Kurs denselben Gegenwert wie die Seite des Postens',
    async ({ plan, currency, paid, paidIn, lead }) => {
      await seedRate();
      const item = await store.create('budgetItem', { title: 'Saal', plan, currency, note: '', dueDate: addDays(clock.today, 5) });
      await store.create('payment', {
        budgetItemId: item.id, amount: paid, currency: paidIn, date: '2026-03-01', kind: 'deposit', fixedRate: 24_000,
      });
      budgetView.currency = lead;
      const overview = render(BudgetScreen);
      const approx = within(screen.getByRole('heading', { name: 'Fällige Zahlungen' }).closest('section')!).getByText(/^≈/);
      const shown = flat(approx.textContent!.trim()).replace('≈ ', '');
      expect(within(within(summaryOf()).getByTestId('budget-standing')).getByText(shown)).toBeTruthy();
      overview.unmount();

      render(BudgetItemPage, { params: { id: item.id } });
      expect(within(screen.getByTestId('budget-standing')).getByText(shown)).toBeTruthy();
    },
  );

  it('setzt die Zeichen der Kategorien in die Fächer und erklärt darunter das Bild', async () => {
    await seedRate();
    await seedBudget();
    render(BudgetScreen);
    expect(document.querySelectorAll('.slice .sign')).toHaveLength(slices().length);
    expect(screen.getByText('Breite heißt geplant, Gold heißt bezahlt. Tippt auf ein Fach für die Kategorie.')).toBeTruthy();
  });

  it('lässt das Tablett ohne Antippen ohne Zeichen', () => {
    // So steht es auf der Startseite: dort ist es reines Bild.
    render(Tray, { slices: [{ key: 'a', color: 'red', icon: 'venue', plan: 1, paid: 0 }] });
    expect(slices()).toHaveLength(1);
    expect(document.querySelector('.slice .sign')).toBeNull();
  });

  it('fasst Kategorien ohne Posten in einer Zeile zusammen und legt dort einen Posten an', async () => {
    await seedBudget();
    const music = await store.create('category', { name: 'Musik', order: 2 });
    await store.create('category', { name: 'Einladungen', order: 3 });
    render(BudgetScreen);
    expect(screen.queryByRole('heading', { name: 'Musik' })).toBeNull();
    await fireEvent.click(screen.getByRole('button', { name: /Noch ohne Posten.*Musik, Einladungen/s }));
    await fireEvent.click(screen.getByRole('button', { name: 'Posten in Musik hinzufügen' }));
    await fireEvent.input(screen.getByLabelText('Titel'), { target: { value: 'Band Mẫu' } });
    await fireEvent.input(screen.getByLabelText('Planbetrag'), { target: { value: '900' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(store.list('budgetItem')).toHaveLength(3));
    expect(store.list('budgetItem').find((item) => item.title === 'Band Mẫu')?.categoryId).toBe(music.id);
    // Die Kategorie ist jetzt da und zeigt den neuen Posten.
    expect(await screen.findByRole('heading', { name: 'Musik', level: 3 })).toBeTruthy();
    expect(await screen.findByText('Band Mẫu')).toBeTruthy();
  });

  it('zeigt bei Posten je Person die Herleitung und rechnet mit der Gästeliste', async () => {
    await store.create('guest', {
      name: 'Gast Eins', side: 'both', household: '', status: 'open', companions: 9, note: '', fromGermany: false,
    });
    await store.create('budgetItem', { title: 'Menü', plan: 1_800, per: 'person', currency: 'EUR', note: '' });
    render(BudgetScreen);
    expect(figure('Plan').getByText(formatMoney(18_000, 'EUR'))).toBeTruthy();
    await unfold('Ohne Kategorie');
    expect(rowOf('Menü').getByText(`10 × ${formatMoney(1_800, 'EUR')} · noch nichts bezahlt`)).toBeTruthy();
    expect(rowOf('Menü').getByText(formatMoney(18_000, 'EUR'))).toBeTruthy();
  });
});
