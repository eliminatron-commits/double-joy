// Die App führt (Phase 8): Lagebild der Startseite, Grundfragen, Gästeschätzung und „Plan auffrischen“.
// Heute ist fest der 15. Juni 2027; die erwarteten Tage und Zahlen sind von Hand aus PLAN.md hergeleitet.

import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clock } from '../../src/lib/clock.svelte';
import {
  estimate,
  head,
  plannedItems,
  plannedTasks,
  setManualRate,
  setWeddingDate,
  taskTitle,
  updateWedding,
  wedding,
  weddingDate,
} from '../../src/lib/data.svelte';
import { store } from '../../src/lib/db/store.svelte';
import * as format from '../../src/lib/i18n/format';
import { applyLocale, t, tn } from '../../src/lib/i18n/index.svelte';
import { addDays } from '../../src/lib/model/dates';
import { budgetIdForVendor, ESTIMATE_ID, SAVINGS_ID, templateCategoryId, WEDDING_ID } from '../../src/lib/model/ids';
import type { DataOf } from '../../src/lib/model/types';
import { nav } from '../../src/lib/ui/nav.svelte';
import { toast } from '../../src/lib/ui/toast.svelte';
import ForecastPage from '../../src/screens/budget/ForecastPage.svelte';
import AdoptSheet from '../../src/screens/calendar/AdoptSheet.svelte';
import EstimateSheet from '../../src/screens/guests/EstimateSheet.svelte';
import FocusSection from '../../src/screens/overview/FocusSection.svelte';
import OverviewScreen from '../../src/screens/overview/OverviewScreen.svelte';
import PlanRefresh from '../../src/screens/tasks/PlanRefresh.svelte';

let n = 0;
const realToday = clock.today;
const TODAY = '2027-06-15';

beforeEach(async () => {
  n += 1;
  await store.init({ dbName: `guidance-${n}` });
  clock.today = TODAY;
});

afterEach(() => {
  clock.today = realToday;
  applyLocale('de');
  vi.unstubAllGlobals();
});

// Die Formate setzen geschützte Leerzeichen; verglichen wird mit gewöhnlichen.
const flat = (text: string | null | undefined) => (text ?? '').replace(/\s+/g, ' ').trim();

const task = (data: Partial<DataOf<'task'>>): DataOf<'task'> => ({ title: 'Aufgabe', done: false, note: '', ...data });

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

const item = (data: Partial<DataOf<'budgetItem'>>): DataOf<'budgetItem'> => ({
  title: 'Saalmiete',
  plan: 100_000,
  currency: 'EUR',
  note: '',
  ...data,
});

const vendor = (data: Partial<DataOf<'vendor'>>): DataOf<'vendor'> => ({
  name: 'Saal Süd',
  phone: '',
  zalo: '',
  email: '',
  address: '',
  status: 'booked',
  notes: '',
  ...data,
});

const offer = (vendorId: string): DataOf<'offer'> => ({
  vendorId,
  title: 'Angebot',
  price: 500_000,
  currency: 'EUR',
  values: [],
  note: '',
});

/**
 * Hochzeit in `days` Tagen, geplant wird schon länger als die anderthalb Jahre der Vorlage: Ihre Abstände gelten
 * unverändert.
 */
async function wed(days = 100): Promise<void> {
  await setWeddingDate(addDays(TODAY, days));
  await updateWedding({ planFrom: addDays(TODAY, -600) });
}

/** Gästezahl und Rahmen sind genannt: Die beiden Grundfragen entfallen. Der Rahmen ist weit genug. */
async function answered(): Promise<void> {
  await store.create('estimate', { total: 100 }, ESTIMATE_ID);
  await updateWedding({ budget: { amount: 100_000_00, currency: 'EUR' } });
}

/** Ein Vorschlag der Vorlage, dessen Tag bei `wed(100)` schon 100 Tage vorbei ist. */
const behind = (title: string, offsetDays = -200) => store.create('task', task({ title, due: { offsetDays } }));

const show = () => render(FocusSection, { props: { onadd: vi.fn() } });

const mood = () => document.querySelector('.focus .mood h2')!.textContent;
const sentence = () => {
  const line = document.querySelector('.focus .mood p');
  return line ? flat(line.textContent) : undefined;
};
/** Die Woche ist die einzige Liste ohne Überschrift. */
const weekRows = (): HTMLElement[] => {
  const list = [...document.querySelectorAll<HTMLElement>('.focus > section')].find((entry) => !entry.querySelector('h2'));
  return list ? within(list).getAllByRole('listitem') : [];
};
const rowsUnder = (heading: string): HTMLElement[] => {
  const title = screen.queryByRole('heading', { name: heading });
  return title ? within(title.closest('section')!).getAllByRole('listitem') : [];
};
const titles = (rows: HTMLElement[]) => rows.map((row) => row.querySelector('.title')?.textContent);
const subtitle = (row: HTMLElement) => flat(row.querySelector('.subtitle')?.textContent);
/** Die tippbare Fläche einer Zeile; Haken und „Bezahlt“ liegen daneben. */
const tap = (row: HTMLElement) => fireEvent.click(row.querySelector<HTMLButtonElement>('button.main')!);
const dialog = () => screen.getByRole('dialog');
const page = () => nav.stacks[nav.tab].at(-1);

describe('Lagebild: der Satz zum Stand', () => {
  it('stellt ohne Datum die beiden Grundfragen', () => {
    show();
    expect(mood()).toBe(t('overview.focus.mood.noDate'));
    expect(titles(weekRows())).toEqual([t('overview.focus.askGuests'), t('overview.focus.askBudget')]);
    expect(sentence()).toBe(flat(tn('overview.focus.week', 2, { n: '2' })));
  });

  it('behauptet ohne Datum nie, dass nichts drängt, auch wenn beide Grundfragen beantwortet sind', async () => {
    await answered();
    show();
    expect(mood()).toBe(t('overview.focus.mood.noDate'));
    expect(screen.queryByText(t('overview.focus.quiet'))).toBeNull();
  });

  it('zeigt mit Datum, aber ohne jeden Eintrag, den Einstieg', async () => {
    await wed();
    show();
    expect(mood()).toBe(t('overview.focus.mood.start'));
  });

  it('sagt „gut im Plan“ und „nichts drängt“, wenn erst später etwas kommt, und nennt es unter „Danach“', async () => {
    await wed();
    await answered();
    await store.create('task', task({ title: 'Später', due: { date: addDays(TODAY, 30) } }));
    show();
    expect(mood()).toBe(t('overview.focus.mood.onTrack'));
    expect(sentence()).toBe(flat(t('overview.focus.quiet')));
    expect(weekRows()).toHaveLength(0);
    expect(titles(rowsUnder(t('overview.focus.later')))).toEqual(['Später']);
  });

  it('zählt als überfällig nur Zahlungen und selbst gesetzte Tage, keine Vorschläge und keine Termine', async () => {
    await wed();
    await behind('Vorschlag');
    await store.create('event', {
      title: 'Besichtigung',
      on: { date: addDays(TODAY, -2) },
      place: '',
      dress: '',
      note: '',
      appointment: true,
    });
    await store.create('task', task({ title: 'Selbst gesetzt', due: { date: addDays(TODAY, -1) } }));
    show();
    expect(mood()).toBe(tn('overview.focus.mood.late', 1, { n: '1' }));
    await store.create('budgetItem', item({ dueDate: addDays(TODAY, -1) }));
    await waitFor(() => expect(mood()).toBe(tn('overview.focus.mood.late', 2, { n: '2' })));
  });

  it('meldet ab fünf liegengebliebenen Vorschlägen, dass einiges liegen blieb', async () => {
    await wed();
    await answered();
    for (const name of ['Eins', 'Zwei', 'Drei', 'Vier']) await behind(name);
    show();
    expect(mood()).toBe(t('overview.focus.mood.onTrack'));
    await behind('Fünf');
    await waitFor(() => expect(mood()).toBe(t('overview.focus.mood.catchUp')));
  });

  it('meldet Geld, wenn der Plan über dem Rahmen liegt, und führt ins Budget', async () => {
    await wed();
    await store.create('estimate', { total: 100 }, ESTIMATE_ID);
  await updateWedding({ budget: { amount: 100_000, currency: 'EUR' } });
    await store.create('budgetItem', item({ plan: 300_000 }));
    show();
    expect(mood()).toBe(t('overview.focus.mood.money'));
    const rows = rowsUnder(t('overview.focus.stuck'));
    // 3.000 € geplant, 1.000 € Rahmen: 2.000 € darüber.
    expect(flat(rows[0]!.querySelector('.title')?.textContent)).toBe(
      flat(t('overview.focus.overFrame', { amount: format.formatRoughMoney(200_000, 'EUR') })),
    );
    await tap(rows[0]!);
    expect(nav.tab).toBe('budget');
  });

  it('nennt Monat und Betrag, wenn das Geld nicht reicht, und führt in den Monatsblick', async () => {
    await wed();
    await answered();
    await store.create('savings', { saved: 40_000, monthly: 0, currency: 'EUR', asOf: TODAY, counted: [] }, SAVINGS_ID);
    await store.create('budgetItem', item({ plan: 100_000, dueDate: '2027-08-01' }));
    show();
    expect(mood()).toBe(t('overview.focus.mood.money'));
    const [row] = rowsUnder(t('overview.focus.stuck'));
    expect(flat(row!.querySelector('.title')?.textContent)).toBe(
      flat(
        t('overview.focus.short', { month: format.formatMonth('2027-08'), amount: format.formatRoughMoney(60_000, 'EUR') }),
      ),
    );
    await tap(row!);
    expect(nav.tab).toBe('budget');
    expect(page()?.name).toBe('forecast');
  });

  it.each([
    [0, 'today'],
    [-1, 'after'],
  ] as const)('stellt beim Abstand %i zum Fest keine Grundfragen mehr', async (offset, key) => {
    await setWeddingDate(addDays(TODAY, offset));
    show();
    expect(mood()).toBe(t(`overview.focus.mood.${key}`));
    expect(sentence()).toBeUndefined();
    expect(weekRows()).toHaveLength(0);
  });

  it('spricht auch Vietnamesisch', async () => {
    applyLocale('vi');
    show();
    expect(mood()).toBe(t('overview.focus.mood.noDate'));
    expect(titles(weekRows())).toEqual([t('overview.focus.askGuests'), t('overview.focus.askBudget')]);
  });
});

describe('Lagebild: die Dinge dieser Woche', () => {
  it('nennt höchstens drei, Zahlungen zuerst, sonst nach Tag, und sagt, wie viele es insgesamt sind', async () => {
    await wed();
    await answered();
    await store.create('budgetItem', item({ title: 'Rate', dueDate: addDays(TODAY, 3) }));
    await store.create('event', {
      title: 'Anprobe',
      on: { date: addDays(TODAY, 2) },
      place: '',
      dress: '',
      note: '',
      appointment: true,
    });
    await store.create('task', task({ title: 'Morgen', due: { date: addDays(TODAY, 1) } }));
    await store.create('task', task({ title: 'Ende der Woche', due: { date: addDays(TODAY, 6) } }));
    await store.create('task', task({ title: 'Nächste Woche', due: { date: addDays(TODAY, 7) } }));
    // Ein Programmpunkt ist nichts, was noch zu erledigen wäre.
    await store.create('event', { title: 'Programmpunkt', on: { date: addDays(TODAY, 1) }, place: '', dress: '', note: '' });
    show();
    expect(titles(weekRows())).toEqual(['Rate', 'Morgen', 'Anprobe']);
    expect(sentence()).toBe(flat(tn('overview.focus.first', 4, { n: '4' })));
    // Der Programmpunkt steht unter „Danach“.
    expect(titles(rowsUnder(t('overview.focus.later')))).toEqual(['Programmpunkt', 'Nächste Woche']);
  });

  it('stellt Festes vor die Grundfragen und diese vor das, was aufhält', async () => {
    await wed();
    await updateWedding({ budget: { amount: 100_000_00, currency: 'EUR' } });
    await behind('Irgendein Vorschlag', -200);
    // Der Saal ist später dran als der andere Vorschlag, hält aber alles auf.
    const venue = await store.create('task', task({ title: '', tpl: 'venue', due: { offsetDays: -150 } }));
    await store.create('task', task({ title: '', tpl: 'guestListDraft', due: { offsetDays: -300 } }));
    await store.create('task', task({ title: 'Selbst gesetzt', due: { date: addDays(TODAY, 2) } }));
    show();
    // Die Frage nach den Gästen steht für ihre Aufgabe; beides zugleich wäre dasselbe zweimal.
    expect(titles(weekRows())).toEqual(['Selbst gesetzt', t('overview.focus.askGuests'), taskTitle(venue)]);
    expect(subtitle(weekRows()[2]!)).toBe(t('tasks.now'));
    // Ein Vorschlag von gestern ist „jetzt dran“, nicht überfällig.
    expect(within(weekRows()[2]!).queryByText(t('tasks.overdue'))).toBeNull();
  });

  it('führt von einer Zahlung zum Posten', async () => {
    await wed();
    const created = await store.create('budgetItem', item({ dueDate: addDays(TODAY, -1) }));
    show();
    const [row] = weekRows();
    expect(within(row!).getByText(t('budget.due.overdue'))).toBeTruthy();
    await tap(row!);
    expect(nav.tab).toBe('budget');
    expect(page()).toMatchObject({ name: 'budgetItem', params: { id: created.id } });
  });

  it('öffnet einen Termin', async () => {
    await wed();
    await answered();
    await store.create('event', {
      title: 'Saal ansehen',
      on: { date: addDays(TODAY, 2) },
      place: '',
      dress: '',
      note: '',
      appointment: true,
    });
    show();
    await tap(weekRows()[0]!);
    expect(within(dialog()).getByDisplayValue('Saal ansehen')).toBeTruthy();
  });

  it('führt von einer Aufgabe dorthin, wo man sie tut, sonst in ihr Formular', async () => {
    await wed();
    await answered();
    await store.create('task', task({ title: '', tpl: 'seatingPlan', due: { date: addDays(TODAY, 1) } }));
    await store.create('task', task({ title: '', tpl: 'finalPayments', due: { date: addDays(TODAY, 2) } }));
    await store.create('task', task({ title: 'Ringe abholen', due: { date: addDays(TODAY, 3) } }));
    show();
    const [seating, payments, own] = weekRows();
    await tap(seating!);
    expect(page()?.name).toBe('seating');
    await tap(payments!);
    expect(nav.tab).toBe('budget');
    await tap(own!);
    expect(within(dialog()).getByDisplayValue('Ringe abholen')).toBeTruthy();
  });

  it('hakt eine Aufgabe in der Woche ab und lässt das zurücknehmen', async () => {
    await wed();
    await answered();
    const created = await store.create('task', task({ title: 'Ringe abholen', due: { date: TODAY } }));
    show();
    await fireEvent.click(within(weekRows()[0]!).getByRole('button', { name: `Ringe abholen: ${t('tasks.markDone')}` }));
    await waitFor(() => expect(weekRows()).toHaveLength(0));
    expect(store.get('task', created.id)?.done).toBe(true);
    expect(toast.current?.text).toBe(t('tasks.lantern'));
    toast.current!.action!();
    await waitFor(() => expect(titles(weekRows())).toEqual(['Ringe abholen']));
    expect(store.get('task', created.id)?.done).toBe(false);
  });

  it('öffnet bei der Gästefrage die Schätzung; danach ist die Frage weg', async () => {
    await wed();
    show();
    await tap(weekRows()[0]!);
    expect(within(dialog()).getByText(t('guests.estimate.title'))).toBeTruthy();
    await fireEvent.input(within(dialog()).getByLabelText(t('guests.estimate.number')), { target: { value: '150' } });
    await fireEvent.click(within(dialog()).getByRole('button', { name: t('common.save') }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(estimate()).toMatchObject({ total: 150 });
    expect(titles(weekRows())).toEqual([t('overview.focus.askBudget')]);
  });

  it('führt bei der Geldfrage ohne Posten ins Budget', async () => {
    await wed();
    await store.create('estimate', { total: 100 }, ESTIMATE_ID);
    show();
    expect(subtitle(weekRows()[0]!)).toBe(t('overview.focus.askBudgetHint'));
    await tap(weekRows()[0]!);
    expect(nav.tab).toBe('budget');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('fragt bei vorhandenen Posten direkt nach dem Rahmen', async () => {
    await wed();
    await store.create('estimate', { total: 100 }, ESTIMATE_ID);
    await store.create('budgetItem', item({}));
    show();
    // Eine Aufteilung schlägt die App nur einem leeren Budget vor.
    expect(subtitle(weekRows()[0]!)).toBe(t('overview.focus.askFrameHint'));
    await tap(weekRows()[0]!);
    expect(within(dialog()).getByLabelText(t('budget.starter.amount'))).toBeTruthy();
    expect(nav.tab).toBe('overview');
  });
});

describe('Lagebild: Zahlung mit „Bezahlt“', () => {
  const pay = (title: string) => screen.getByRole('button', { name: t('budget.due.payItem', { title }) });

  it('trägt den offenen Betrag von heute ein und nimmt ihn mit „Rückgängig“ zurück', async () => {
    await wed();
    await answered();
    const created = await store.create('budgetItem', item({ dueDate: addDays(TODAY, 2) }));
    show();
    await fireEvent.click(pay('Saalmiete'));
    await waitFor(() => expect(weekRows()).toHaveLength(0));
    expect(store.list('payment')).toMatchObject([
      { budgetItemId: created.id, amount: 100_000, currency: 'EUR', date: TODAY, kind: 'rest' },
    ]);
    await waitFor(() =>
      expect(flat(toast.current?.text)).toBe(flat(t('budget.due.paid', { amount: format.formatMoney(100_000, 'EUR') }))),
    );
    expect(toast.current?.actionLabel).toBe(t('common.undo'));
    toast.current!.action!();
    await waitFor(() => expect(titles(weekRows())).toEqual(['Saalmiete']));
    expect(store.list('payment')).toHaveLength(0);
  });

  it('nennt und bezahlt von Raten nur die fällige', async () => {
    await wed();
    await answered();
    await store.create(
      'budgetItem',
      item({
        instalments: [
          { id: 'a', percent: 30, due: { date: addDays(TODAY, 1) } },
          { id: 'b', due: { date: '2027-09-01' } },
        ],
      }),
    );
    show();
    expect(subtitle(weekRows()[0]!)).toContain(flat(format.formatMoney(30_000, 'EUR')));
    expect(subtitle(weekRows()[0]!)).toContain(t('budget.due.part', { index: 1, count: 2 }));
    await fireEvent.click(pay(`Saalmiete, ${t('budget.due.part', { index: 1, count: 2 })}`));
    await waitFor(() => expect(weekRows()).toHaveLength(0));
    expect(store.list('payment')).toMatchObject([{ amount: 30_000, kind: 'deposit', date: TODAY }]);
    // Erst die Meldung abwarten: Sonst erschiene sie im nächsten Test.
    await waitFor(() => expect(toast.current?.actionLabel).toBe(t('common.undo')));
  });

  it('führt eine Zahlung mit künftigem Datum als geplant und zieht sie auf heute vor', async () => {
    await wed();
    await answered();
    const created = await store.create('budgetItem', item({}));
    const planned = await store.create('payment', {
      budgetItemId: created.id,
      amount: 100_000,
      currency: 'EUR',
      date: addDays(TODAY, 3),
      kind: 'rest',
    });
    show();
    expect(subtitle(weekRows()[0]!)).toContain(t('budget.due.planned'));
    await fireEvent.click(pay(`Saalmiete, ${t('budget.due.planned')}`));
    await waitFor(() => expect(weekRows()).toHaveLength(0));
    expect(store.get('payment', planned.id)?.date).toBe(TODAY);
    expect(store.list('payment')).toHaveLength(1);
    await waitFor(() => expect(toast.current?.actionLabel).toBe(t('common.undo')));
    toast.current!.action!();
    await waitFor(() => expect(store.get('payment', planned.id)?.date).toBe(addDays(TODAY, 3)));
  });
});

describe('Lagebild: „Klemmt gerade“', () => {
  const stuck = () => rowsUnder(t('overview.focus.stuck'));

  /** Ein Angebot liegt vor, und die Aufgabe „Saal buchen“ ist in 20 Tagen dran. */
  async function deciding(vendors: number) {
    await wed();
    await answered();
    const category = await store.create('category', { name: 'Saal', tpl: 'venue', order: 1 });
    for (let i = 1; i <= vendors; i += 1) {
      const created = await store.create('vendor', vendor({ name: `Saal ${i}`, categoryId: category.id, status: 'offer' }));
      await store.create('offer', offer(created.id));
    }
    await store.create('task', task({ title: '', tpl: 'venue', categoryId: category.id, due: { offsetDays: -80 } }));
    return category;
  }

  it('nennt eine offene Entscheidung und führt bei einem Angebot zu den Dienstleistern', async () => {
    await deciding(1);
    show();
    const [row] = stuck();
    expect(row!.querySelector('.title')?.textContent).toBe(t('overview.focus.decide', { category: 'Saal' }));
    expect(subtitle(row!)).toBe(flat(tn('vendors.standing.offers', 1)));
    // Die Aufgabe dazu steht nicht noch einmal unter „Danach“.
    expect(rowsUnder(t('overview.focus.later'))).toHaveLength(0);
    await tap(row!);
    expect(nav.tab).toBe('vendors');
  });

  it('führt bei zwei Angeboten in den Vergleich', async () => {
    const category = await deciding(2);
    show();
    await tap(stuck()[0]!);
    expect(page()).toMatchObject({ name: 'vendorCompare', params: { categoryId: category.id } });
  });

  it('nennt „gebucht ohne Betrag“ und führt zum Dienstleister', async () => {
    await wed();
    await answered();
    const created = await store.create('vendor', vendor({}));
    show();
    expect(stuck()[0]!.querySelector('.title')?.textContent).toBe(t('overview.focus.noAmount', { name: 'Saal Süd' }));
    await tap(stuck()[0]!);
    expect(nav.tab).toBe('vendors');
    expect(page()).toMatchObject({ name: 'vendor', params: { id: created.id } });
  });

  it('fragt bei Gebuchtem ohne Frist, wann zu zahlen ist, und führt zum Posten', async () => {
    await wed();
    await answered();
    const created = await store.create('vendor', vendor({}));
    await store.create('budgetItem', item({ title: 'Saal Süd', vendorId: created.id }), budgetIdForVendor(created.id));
    show();
    expect(stuck()[0]!.querySelector('.title')?.textContent).toBe(t('overview.focus.noDue', { title: 'Saal Süd' }));
    await tap(stuck()[0]!);
    expect(nav.tab).toBe('budget');
    expect(page()).toMatchObject({ name: 'budgetItem', params: { id: budgetIdForVendor(created.id) } });
  });
});

describe('Lagebild: „Reicht das Geld?“', () => {
  const stuck = () => titles(rowsUnder(t('overview.focus.stuck'))).map(flat);
  const shortTitle = (month: string, amount: number) =>
    flat(
      t('overview.focus.short', {
        month: format.formatMonth(month),
        amount: format.formatRoughMoney(amount, 'EUR'),
      }),
    );

  it.each(['savings', 'date', 'guests', 'rate'] as const)(
    'nennt keinen Fehlbetrag, solange „%s“ fehlt, und danach Monat und Betrag',
    async (gap) => {
      // 10 Tische × 5.000.000 ₫ bei 25.000 ₫ je Euro = 2.000 €; im Topf sind 100 €: Im August fehlen 1.900 €.
      const fill = {
        date: () => wed(),
        guests: () => store.create('estimate', { total: 100 }, ESTIMATE_ID),
        rate: () => setManualRate(25_000),
        savings: () =>
          store.create('savings', { saved: 10_000, monthly: 0, currency: 'EUR', asOf: TODAY, counted: [] }, SAVINGS_ID),
      };
      await store.create('budgetItem', item({ plan: 5_000_000, currency: 'VND', per: 'table', dueDate: '2027-08-01' }));
      for (const [name, step] of Object.entries(fill)) if (name !== gap) await step();
      show();
      expect(stuck()).not.toContain(shortTitle('2027-08', 190_000));
      expect(stuck()).toHaveLength(0);
      expect(mood()).not.toBe(t('overview.focus.mood.money'));

      await fill[gap]();
      await waitFor(() => expect(stuck()).toEqual([shortTitle('2027-08', 190_000)]));
    },
  );

  it('sagt, wenn es zum Sparen zu spät ist, weil schon im laufenden Monat Geld fehlt', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    await wed();
    await answered();
    // 400 € im Topf, 1.000 € noch im Juni fällig: 600 € fehlen, und bis dahin kommt kein Monatsbetrag mehr dazu.
    await store.create('savings', { saved: 40_000, monthly: 50_000, currency: 'EUR', asOf: TODAY, counted: [] }, SAVINGS_ID);
    await store.create('budgetItem', item({ plan: 100_000, dueDate: addDays(TODAY, 5) }));
    const view = show();
    expect(stuck()).toEqual([shortTitle('2027-06', 60_000)]);
    await tap(rowsUnder(t('overview.focus.stuck'))[0]!);
    expect(page()?.name).toBe('forecast');
    view.unmount();

    render(ForecastPage);
    expect(flat(document.querySelector('.more')!.textContent)).toBe(flat(t('budget.forecast.tooSoon')));
  });
});

describe('Gästeschätzung', () => {
  const onclose = vi.fn();
  const open = () => render(EstimateSheet, { props: { onclose } });
  const field = (label = t('guests.estimate.number')) => screen.getByLabelText(label) as HTMLInputElement;
  const type = (value: string, label?: string) => fireEvent.input(field(label), { target: { value } });
  const primary = () => screen.getByRole('button', { name: t('common.save') }) as HTMLButtonElement;
  const toggle = (name: string) => screen.getByRole('switch', { name });
  const result = () => flat(document.querySelector('.result')?.textContent);
  const tables = (count: number) => flat(tn('guests.estimate.tables', count, { n: String(count) }));

  async function save(): Promise<void> {
    onclose.mockClear();
    await fireEvent.click(primary());
    await waitFor(() => expect(onclose).toHaveBeenCalled());
  }

  it('nimmt eine Zahl an, auch aus den üblichen Größen, und rechnet die Tische vor', async () => {
    open();
    expect(primary().disabled).toBe(true);
    const chip = screen.getByRole('button', { name: '150' });
    await fireEvent.click(chip);
    expect(field().value).toBe('150');
    expect(chip.getAttribute('aria-pressed')).toBe('true');
    expect(result()).toContain(tables(15));
    await type('141');
    expect(result()).toContain(tables(15));
    await save();
    expect(estimate()).toMatchObject({ total: 141 });
  });

  it.each(['0', 'viele', '5001'])('speichert „%s“ nicht', async (value) => {
    open();
    await type(value);
    expect(primary().disabled).toBe(true);
    expect(wedding()).toBeUndefined();
  });

  it('sagt, wie viele schon in der Liste stehen und wie viele fehlen', async () => {
    await store.create('guest', guest({ companions: 63 }));
    open();
    await type('150');
    expect(result()).toContain(flat(tn('guests.estimate.missing', 86, { n: '86', listed: '64' })));
    await save();
    expect(head()).toMatchObject({ open: 64, missing: 86, expected: 150, tables: 15 });
    await type('60');
    expect(result()).toContain(flat(t('guests.estimate.reached', { n: '64' })));
  });

  it('nennt dieselbe Tischzahl wie der Rest der App, auch wenn schon jemand abgesagt hat', async () => {
    await store.create('guest', guest({ status: 'no', companions: 9 }));
    open();
    await type('100');
    await save();
    // Zehn Personen haben abgesagt: Erwartet werden die 90, die noch fehlen.
    expect(head()).toMatchObject({ expected: 90, tables: 9 });
    expect(result()).toContain(tables(9));
  });

  it('teilt nach Familien auf, zählt zusammen und behält beim Ausschalten die Summe', async () => {
    open();
    await type('151');
    await fireEvent.click(toggle(t('guests.estimate.split')));
    const bride = t('guests.estimate.sides.bride');
    expect([field(bride).value, field(t('guests.estimate.sides.groom')).value]).toEqual(['75', '76']);
    await type('90', bride);
    await type('10', t('guests.estimate.sides.both'));
    expect(screen.getByText(tn('guests.estimate.sum', 176, { n: '176' }))).toBeTruthy();
    await save();
    expect(estimate()).toMatchObject({ total: 176, split: { bride: 90, groom: 76, both: 10 } });

    await fireEvent.click(toggle(t('guests.estimate.split')));
    expect(field().value).toBe('176');
    await save();
    expect(estimate()).toMatchObject({ total: 176 });
  });

  it('beendet mit „Liste vollständig“ die Schätzung: Dann zählt nur die Liste', async () => {
    await store.create('estimate', { total: 150 }, ESTIMATE_ID);
    await store.create('guest', guest({ companions: 3 }));
    open();
    await fireEvent.click(toggle(t('guests.estimate.close')));
    await type('');
    await save();
    expect(estimate()).toMatchObject({ total: 4, closed: true });
    expect(head()).toMatchObject({ missing: 0, expected: 4, tables: 1 });
  });

  it('bietet „Liste vollständig“ erst mit Gästen an', () => {
    open();
    expect(screen.queryByRole('switch', { name: t('guests.estimate.close') })).toBeNull();
  });

  it('lässt den Anteil aus dem Budget-Start mit der Gästezahl im gleichen Verhältnis wachsen', async () => {
    const catering = templateCategoryId('catering');
    const venue = templateCategoryId('venue');
    const food = await store.create('budgetItem', item({ title: '', categoryId: catering, plan: 300_000 }));
    const hall = await store.create('budgetItem', item({ title: '', categoryId: venue, plan: 200_000 }));
    open();
    await type('100');
    await save();
    expect(store.get('budgetItem', food.id)?.forGuests).toBe(100);
    expect(store.get('budgetItem', hall.id)?.forGuests).toBeUndefined();
    await type('150');
    await save();
    const plan = (id: string) => plannedItems().find((entry) => entry.id === id)?.plan;
    expect([plan(food.id), plan(hall.id)]).toEqual([450_000, 200_000]);
  });
});

describe('Startseite: eingetragen von geschätzt', () => {
  it('nennt beide Zahlen, bis die Liste vollständig ist', async () => {
    await store.create('estimate', { total: 150 }, ESTIMATE_ID);
    await store.create('guest', guest({ companions: 63 }));
    render(OverviewScreen);
    const listed = t('overview.guestsListed', { n: '64', of: '150' });
    expect(screen.getByText(listed)).toBeTruthy();
    await store.create('estimate', { total: 64, closed: true }, ESTIMATE_ID);
    await waitFor(() => expect(screen.queryByText(listed)).toBeNull());
  });
});

describe('„Plan auffrischen“', () => {
  const offered = () => screen.queryByRole('button', { name: t('tasks.refresh.action') });

  it('verteilt Liegengebliebenes neu, lässt eigene Tage stehen und sich zurücknehmen', async () => {
    // Ein Stand von vor Phase 8: Datum, aber noch kein Planbeginn.
    await store.create('wedding', { date: addDays(TODAY, 100) }, WEDDING_ID);
    const soft = await behind('Vorschlag');
    await store.create('task', task({ title: 'Selbst gesetzt', due: { date: addDays(TODAY, -1) } }));
    render(PlanRefresh);
    expect(screen.getByRole('heading', { name: tn('tasks.refresh.title', 1, { n: '1' }) })).toBeTruthy();
    await fireEvent.click(offered()!);
    await waitFor(() => expect(offered()).toBeNull());
    expect(wedding()?.planFrom).toBe(TODAY);
    const due = () => Object.fromEntries(plannedTasks().map((entry) => [entry.title, entry.due]));
    // 100 Tage Zeit, feste letzte 50, erster Vorschlag 90 Tage vorher:
    // 50 + (200 − 50) / (548 − 50) · 40 = 62 Tage vor dem Fest, also in 38 Tagen.
    expect(due()).toEqual({ Vorschlag: { date: addDays(TODAY, 38) }, 'Selbst gesetzt': { date: addDays(TODAY, -1) } });
    expect(store.get('task', soft.id)?.due).toEqual({ offsetDays: -200 });

    await waitFor(() => expect(toast.current?.text).toBe(t('tasks.refresh.done')));
    toast.current!.action!();
    await waitFor(() => expect(offered()).toBeTruthy());
    expect(wedding()?.planFrom).toBeUndefined();
    expect(due().Vorschlag).toEqual({ date: addDays(TODAY, -100) });
  });

  it('bietet sich bei laufendem Plan erst ab fünf liegengebliebenen Vorschlägen an', async () => {
    await wed();
    for (const name of ['Eins', 'Zwei', 'Drei', 'Vier']) await behind(name);
    render(PlanRefresh);
    expect(offered()).toBeNull();
    await behind('Fünf');
    await waitFor(() => expect(offered()).toBeTruthy());
  });

  it('bietet sich ohne Planbeginn schon beim ersten liegengebliebenen Vorschlag an, vorher nicht', async () => {
    await store.create('wedding', { date: addDays(TODAY, 100) }, WEDDING_ID);
    // 30 Tage vor dem Fest liegt noch vor uns.
    await behind('Kommt noch', -30);
    render(PlanRefresh);
    expect(offered()).toBeNull();
    await behind('Vorschlag');
    await waitFor(() => expect(offered()).toBeTruthy());
  });

  it('steht auch auf der Startseite', async () => {
    await store.create('wedding', { date: addDays(TODAY, 100) }, WEDDING_ID);
    await behind('Vorschlag');
    show();
    expect(offered()).toBeTruthy();
  });

  it.each([0, -30])('bietet sich beim Abstand %i zum Fest nicht mehr an', async (offset) => {
    await store.create('wedding', { date: addDays(TODAY, offset) }, WEDDING_ID);
    await behind('Vorschlag');
    render(PlanRefresh);
    expect(offered()).toBeNull();
  });
});

describe('Neues Hochzeitsdatum aus dem Kalender', () => {
  const NEXT = '2028-03-04';

  it.each([
    { what: 'Datum und Planbeginn', before: { date: '2027-09-23', planFrom: '2027-01-01' } },
    // Ein Stand von vor Phase 8.
    { what: 'ein Datum ohne Planbeginn', before: { date: '2027-09-23', planFrom: undefined } },
    { what: 'noch kein Datum', before: { date: undefined, planFrom: undefined } },
  ])('stellt mit „Rückgängig“ den Stand von vorher wieder her: $what', async ({ before }) => {
    await store.create('wedding', { ...before }, WEDDING_ID);
    const onclose = vi.fn();
    render(AdoptSheet, { props: { day: NEXT, onclose } });
    await fireEvent.click(screen.getByRole('button', { name: t('calendar.adopt.primary') }));
    await waitFor(() => expect(onclose).toHaveBeenCalled());
    expect([weddingDate(), wedding()?.planFrom]).toEqual([NEXT, TODAY]);

    await waitFor(() => expect(toast.current?.actionLabel).toBe(t('common.undo')));
    toast.current!.action!();
    await waitFor(() => expect(weddingDate()).toBe(before.date));
    expect(wedding()?.planFrom).toBe(before.planFrom);
  });
});
