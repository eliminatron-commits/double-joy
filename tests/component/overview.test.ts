import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { clock } from '../../src/lib/clock.svelte';
import { categories, setWeddingDate, taskTitle, weddingDate } from '../../src/lib/data.svelte';
import { store } from '../../src/lib/db/store.svelte';
import * as format from '../../src/lib/i18n/format';
import { applyLocale } from '../../src/lib/i18n/index.svelte';
import { addDays } from '../../src/lib/model/dates';
import { templateTaskId } from '../../src/lib/model/ids';
import { countGuests, countTasks, summarizeBudget } from '../../src/lib/model/selectors';
import type { DataOf } from '../../src/lib/model/types';
import { currentRate } from '../../src/lib/rates/rates.svelte';
import { applyTemplate, declineTemplate } from '../../src/lib/template/apply';
import { TEMPLATE_CATEGORIES, TEMPLATE_TASKS } from '../../src/lib/template/template';
import { nav, resetNav } from '../../src/lib/ui/nav.svelte';
import BudgetScreen from '../../src/screens/budget/BudgetScreen.svelte';
import OverviewScreen from '../../src/screens/overview/OverviewScreen.svelte';
import TasksScreen from '../../src/screens/tasks/TasksScreen.svelte';

let n = 0;
const realToday = clock.today;
const TODAY = '2027-06-15';
const RATE = 26_000;

// Die Abfragen von Testing Library fassen Leerraum zusammen, auch geschützte Leerzeichen.
const flat = (text: string) => text.replace(/\s+/g, ' ');
const formatMoney = (...args: Parameters<typeof format.formatMoney>) => flat(format.formatMoney(...args));

beforeEach(async () => {
  n += 1;
  await store.init({ dbName: `overview-${n}` });
  clock.today = TODAY;
});

afterEach(() => {
  clock.today = realToday;
  applyLocale('de');
  resetNav();
});

const task = (data: Partial<DataOf<'task'>>): DataOf<'task'> => ({
  title: 'Aufgabe',
  assignee: 'both',
  done: false,
  note: '',
  ...data,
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

/** Die Karte, deren Überschrift den Text trägt. */
function card(heading: string): HTMLElement {
  return screen.getByText(heading, { selector: 'span' }).closest('section, button.card') as HTMLElement;
}

describe('Übersicht: Countdown', () => {
  it('zählt vor dem Hochzeitstag die Tage herunter und zeigt das Datum darunter', async () => {
    const date = addDays(TODAY, 10);
    await setWeddingDate(date);
    render(OverviewScreen);
    expect(screen.getByText('Noch 10 Tage')).toBeTruthy();
    expect(screen.getByText(flat(format.formatDay(date, 'long')))).toBeTruthy();
  });

  it('benutzt die Einzahl bei einem Tag', async () => {
    await setWeddingDate(addDays(TODAY, 1));
    render(OverviewScreen);
    expect(screen.getByText('Noch 1 Tag')).toBeTruthy();
  });

  it('ruft am Hochzeitstag „Heute!“ aus', async () => {
    await setWeddingDate(TODAY);
    render(OverviewScreen);
    expect(screen.getByText('Heute!')).toBeTruthy();
  });

  it('zählt danach die vergangenen Tage', async () => {
    await setWeddingDate(addDays(TODAY, -5));
    render(OverviewScreen);
    expect(screen.getByText('Vor 5 Tagen')).toBeTruthy();
  });

  it('zeigt den Countdown in der Sprache des Geräts', async () => {
    await setWeddingDate(addDays(TODAY, 10));
    applyLocale('vi');
    render(OverviewScreen);
    expect(screen.getByText('Còn 10 ngày')).toBeTruthy();
  });

  it('zeigt ohne Datum nur eine ruhige Zeile, die die Einstellungen öffnet', async () => {
    render(OverviewScreen);
    expect(screen.queryByText(/^Noch \d+ Tage?$/)).toBeNull();
    expect(screen.queryByText('Heute!')).toBeNull();
    await fireEvent.click(screen.getByRole('button', { name: 'Hochzeitsdatum festlegen' }));
    expect(nav.stacks.overview.at(-1)?.name).toBe('settings');
  });
});

describe('Übersicht: Karten', () => {
  async function seed() {
    await setWeddingDate(addDays(TODAY, 100));
    await store.create('task', task({ title: 'Überfällige Aufgabe', due: { date: addDays(TODAY, -3) } }));
    await store.create('task', task({ title: 'Nächste Aufgabe', due: { offsetDays: -90 } }));
    await store.create('task', task({ title: 'Ohne Frist' }));
    await store.create('task', task({ title: 'Erledigte Aufgabe', done: true, due: { date: addDays(TODAY, -9) } }));
    const hall = await store.create('category', { name: 'Saal Süd', order: 1 });
    const rooms = await store.create('budgetItem', {
      categoryId: hall.id,
      title: 'Saalmiete',
      plan: 200_000,
      currency: 'EUR',
      note: '',
    });
    const flowers = await store.create('budgetItem', { title: 'Blumen', plan: 15_000_000, currency: 'VND', note: '' });
    await store.create('payment', {
      budgetItemId: rooms.id,
      amount: 50_000,
      currency: 'EUR',
      date: '2027-03-01',
      kind: 'deposit',
      paidBy: 'a',
    });
    await store.create('payment', {
      budgetItemId: flowers.id,
      amount: 3_000_000,
      currency: 'VND',
      date: '2027-03-02',
      kind: 'rest',
      paidBy: 'b',
      fixedRate: 25_000,
    });
    await store.setMeta('rate', { rate: RATE, sourceDate: new Date().toISOString().slice(0, 10), fetchedAt: Date.now(), source: 'frankfurter' });
    await store.create('guest', guest({ name: 'Gast Eins', status: 'yes', companions: 2 }));
    await store.create('guest', guest({ name: 'Gast Zwei', status: 'open', companions: 1 }));
    await store.create('guest', guest({ name: 'Gast Drei', status: 'no' }));
    await store.create('guest', guest({ name: 'Gast Vier', status: 'yes' }));
  }

  it('zeigt Zähler und nächste Aufgaben wie die Auswertung', async () => {
    await seed();
    const counts = countTasks(store.list('task'), weddingDate(), TODAY);
    expect(counts.overdue).toBeGreaterThan(0);
    render(OverviewScreen);
    const tasks = within(card('Aufgaben'));
    expect(tasks.getByText(`${counts.open} offen`)).toBeTruthy();
    expect(tasks.getByText(`${counts.overdue} überfällig`)).toBeTruthy();
    // Nächste: überfällige zuerst, Aufgaben ohne Frist erscheinen nicht.
    const titles = tasks.getAllByRole('listitem').map((row) => row.querySelector('.title')?.textContent);
    expect(titles).toEqual(['Überfällige Aufgabe', 'Nächste Aufgabe']);
    expect(within(tasks.getAllByRole('listitem')[0]!).getByText('überfällig')).toBeTruthy();
  });

  it('zeigt höchstens fünf nächste Aufgaben', async () => {
    for (let i = 1; i <= 7; i += 1) {
      await store.create('task', task({ title: `Aufgabe ${i}`, due: { date: addDays(TODAY, i) } }));
    }
    render(OverviewScreen);
    expect(within(card('Aufgaben')).getAllByRole('listitem')).toHaveLength(5);
  });

  it('zeigt Soll und Ist wie der Budget-Bildschirm', async () => {
    await seed();
    const summary = summarizeBudget(store.list('budgetItem'), store.list('payment'), categories(), currentRate());
    expect(summary.plan.total).not.toBeNull();
    // Soll und Ist müssen sich unterscheiden, sonst bewiese der Vergleich nichts.
    expect(summary.plan.total!.EUR).not.toBe(summary.actual.total!.EUR);
    const amountsOf = (totals: typeof summary.plan) => [
      formatMoney(totals.total!.EUR, 'EUR'),
      formatMoney(totals.total!.VND, 'VND'),
    ];
    /** Betragszeile hinter einer Beschriftung („Soll“, „Ist“). */
    const rowOf = (scope: HTMLElement, label: string) => flat(within(scope).getByText(label).parentElement!.textContent ?? '');
    const expectRows = (scope: HTMLElement) => {
      const planRow = rowOf(scope, 'Soll');
      const actualRow = rowOf(scope, 'Ist');
      for (const amount of amountsOf(summary.plan)) {
        expect(planRow).toContain(amount);
        expect(actualRow).not.toContain(amount);
      }
      for (const amount of amountsOf(summary.actual)) {
        expect(actualRow).toContain(amount);
        expect(planRow).not.toContain(amount);
      }
    };

    const overview = render(OverviewScreen);
    expectRows(card('Budget'));
    overview.unmount();

    render(BudgetScreen);
    expectRows(screen.getByRole('group', { name: 'Zusammenfassung' }));
  });

  it('zeigt Zusagen, Offene und Absagen als Personen samt Begleitung', async () => {
    await seed();
    const counts = countGuests(store.list('guest'));
    expect(counts.confirmed).not.toBe(store.list('guest').filter((g) => g.status === 'yes').length);
    render(OverviewScreen);
    const guests = within(card('Gäste'));
    for (const [label, value] of [
      ['Zugesagt', counts.confirmed],
      ['Offen', counts.open],
      ['Abgesagt', counts.declined],
    ] as const) {
      const stat = guests.getByText(label).parentElement!;
      expect(stat.querySelector('.number')?.textContent).toBe(String(value));
    }
    expect(guests.getByText(`${counts.guests} Einträge in der Gästeliste`)).toBeTruthy();
  });

  it('wechselt beim Tippen auf eine Karte den Tab', async () => {
    await seed();
    render(OverviewScreen);
    await fireEvent.click(within(card('Aufgaben')).getByRole('button', { name: 'Aufgaben' }));
    expect(nav.tab).toBe('tasks');
    resetNav();
    await fireEvent.click(within(card('Aufgaben')).getByText('Nächste Aufgabe'));
    expect(nav.tab).toBe('tasks');
    resetNav();
    await fireEvent.click(card('Budget'));
    expect(nav.tab).toBe('budget');
    resetNav();
    await fireEvent.click(card('Gäste'));
    expect(nav.tab).toBe('guests');
  });

  it('öffnet die Einstellungen über das Zahnrad', async () => {
    render(OverviewScreen);
    await fireEvent.click(screen.getByRole('button', { name: 'Einstellungen öffnen' }));
    expect(nav.stacks.overview.at(-1)?.name).toBe('settings');
  });
});

describe('Vorlage anbieten', () => {
  it('zeigt das Angebot bis zum Laden und legt dabei die Einträge an', async () => {
    render(OverviewScreen);
    expect(screen.getByRole('button', { name: 'Ohne Vorlage beginnen' })).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Vorlage laden' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Vorlage laden' })).toBeNull());
    await waitFor(() => expect(store.meta.onboarded).toBe(true));
    expect(store.list('task')).toHaveLength(TEMPLATE_TASKS.length);
    expect(store.list('category')).toHaveLength(TEMPLATE_CATEGORIES.length);
  });

  it('verschwindet bei „Ohne Vorlage beginnen“, ohne etwas anzulegen', async () => {
    render(OverviewScreen);
    await fireEvent.click(screen.getByRole('button', { name: 'Ohne Vorlage beginnen' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Vorlage laden' })).toBeNull());
    expect(store.meta.onboarded).toBe(true);
    expect(store.list('task')).toHaveLength(0);
  });

  it('wird nicht angeboten, wenn die Entscheidung schon gefallen ist', async () => {
    await store.setMeta('onboarded', true);
    render(OverviewScreen);
    expect(screen.queryByRole('button', { name: 'Vorlage laden' })).toBeNull();
  });

  it('zeigt Vorlagen-Aufgaben in der Sprache des Geräts', async () => {
    await setWeddingDate(addDays(TODAY, 600));
    render(OverviewScreen);
    await fireEvent.click(screen.getByRole('button', { name: 'Vorlage laden' }));
    await waitFor(() => expect(store.list('task').length).toBeGreaterThan(0));
    const earliest = [...TEMPLATE_TASKS].filter((entry) => entry.offsetDays !== undefined).sort((a, b) => a.offsetDays! - b.offsetDays!)[0]!;
    const first = store.get('task', templateTaskId(earliest.key))!;
    expect(screen.getByText(taskTitle(first))).toBeTruthy();
    applyLocale('vi');
    await waitFor(() => expect(screen.getByText(taskTitle(first))).toBeTruthy());
  });

  it('wird im Leerzustand der Aufgaben ohne „Ohne Vorlage“-Knopf angeboten, bis sie geladen ist', async () => {
    render(TasksScreen);
    expect(screen.queryByRole('button', { name: 'Ohne Vorlage beginnen' })).toBeNull();
    await fireEvent.click(screen.getByRole('button', { name: 'Vorlage laden' }));
    await waitFor(() => expect(store.list('task')).toHaveLength(TEMPLATE_TASKS.length));
    await waitFor(() => expect(store.meta.onboarded).toBe(true));
  });

  it('kommt im Leerzustand nicht zurück, wenn alle Vorlagen-Aufgaben gelöscht wurden', async () => {
    await applyTemplate();
    for (const task of store.list('task')) await store.remove(task.id);
    render(TasksScreen);
    expect(screen.queryByRole('button', { name: 'Vorlage laden' })).toBeNull();
  });

  it('wird im Leerzustand nicht angeboten, wenn die Vorlage abgelehnt wurde', async () => {
    await declineTemplate();
    render(TasksScreen);
    expect(screen.queryByRole('button', { name: 'Vorlage laden' })).toBeNull();
    cleanup();
    render(BudgetScreen);
    expect(screen.queryByRole('button', { name: 'Vorlage laden' })).toBeNull();
  });

  it('wird im Leerzustand des Budgets angeboten, legt die Kategorien an und verschwindet danach', async () => {
    render(BudgetScreen);
    expect(screen.queryByRole('button', { name: 'Ohne Vorlage beginnen' })).toBeNull();
    await fireEvent.click(screen.getByRole('button', { name: 'Vorlage laden' }));
    await waitFor(() => expect(store.list('category')).toHaveLength(TEMPLATE_CATEGORIES.length));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Vorlage laden' })).toBeNull());
  });

  it('wird auf der Übersicht nicht angeboten, wenn schon Aufgaben oder Budgetposten da sind (zweites Gerät)', async () => {
    await store.create('task', task({}));
    const first = render(OverviewScreen);
    expect(store.meta.onboarded).toBeUndefined();
    expect(screen.queryByRole('button', { name: 'Vorlage laden' })).toBeNull();
    first.unmount();
    await store.remove(store.list('task')[0]!.id);
    await store.create('budgetItem', { title: 'Blumen', plan: 100, currency: 'EUR', note: '' });
    render(OverviewScreen);
    expect(screen.queryByRole('button', { name: 'Vorlage laden' })).toBeNull();
  });

  it('wird in Aufgaben nicht mehr angeboten, sobald Aufgaben bestehen', async () => {
    await store.create('task', task({}));
    render(TasksScreen);
    expect(screen.queryByRole('button', { name: 'Vorlage laden' })).toBeNull();
  });
});
