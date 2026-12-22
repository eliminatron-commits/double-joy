import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clock } from '../../src/lib/clock.svelte';
import { categories, setWeddingDate, taskTitle, updateWedding, weddingDate } from '../../src/lib/data.svelte';
import { store } from '../../src/lib/db/store.svelte';
import * as format from '../../src/lib/i18n/format';
import { applyLocale, t, tn } from '../../src/lib/i18n/index.svelte';
import { addDays } from '../../src/lib/model/dates';
import { budgetIdForStart, templateCategoryId, templateTaskId } from '../../src/lib/model/ids';
import { countGuests, countTasks, summarizeBudget } from '../../src/lib/model/selectors';
import { formatCode, generateCode } from '../../src/lib/sync/code';
import { sync } from '../../src/lib/sync/engine.svelte';
import type { DataOf } from '../../src/lib/model/types';
import { currentRate } from '../../src/lib/rates/rates.svelte';
import { applyTemplate, declineTemplate } from '../../src/lib/template/apply';
import { TEMPLATE_CATEGORIES, TEMPLATE_TASKS } from '../../src/lib/template/template';
import { nav, resetNav } from '../../src/lib/ui/nav.svelte';
import { toast } from '../../src/lib/ui/toast.svelte';
import BudgetScreen from '../../src/screens/budget/BudgetScreen.svelte';
import OverviewScreen from '../../src/screens/overview/OverviewScreen.svelte';
import { pageNamed } from '../../src/screens/registry';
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
  sync.available = false;
  vi.restoreAllMocks();
});

const task = (data: Partial<DataOf<'task'>>): DataOf<'task'> => ({
  title: 'Aufgabe',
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

/** Der Zugang im Abschnitt „Wo ihr steht“, dessen Beschriftung den Text trägt. */
const glance = (label: string): HTMLElement =>
  screen.getByText(label, { selector: '.glance .label' }).closest('button') as HTMLElement;

/** Die Dinge dieser Woche: die einzige Liste des Lagebilds ohne Überschrift. */
const weekRows = (): HTMLElement[] => {
  const list = [...document.querySelectorAll<HTMLElement>('.focus > section')].find((entry) => !entry.querySelector('h2'));
  return list ? within(list).getAllByRole('listitem') : [];
};
/** Die Zeilen unter „Danach“; nach der Feier steht darüber eine eigene Zeile zum Zählen. */
const laterRows = (): HTMLElement[] => {
  const heading = screen.queryByRole('heading', { name: t('overview.focus.later') });
  return heading ? within(heading.closest('section') as HTMLElement).getAllByRole('listitem') : [];
};
const titlesOf = (rows: HTMLElement[]) => rows.map((row) => row.querySelector('.title')?.textContent);
const QUESTIONS = () => [t('overview.focus.askGuests'), t('overview.focus.askBudget')];

/** Der Countdown als gesprochener Satz; sichtbar stehen Zahl und Einheit getrennt. */
const spokenCountdown = () => screen.getByTestId('countdown').textContent;

describe('Startseite: Festtag', () => {
  const event = (title: string, start: string, end: string, offsetDays = 0): DataOf<'event'> => ({
    title, on: { offsetDays }, start, end, place: '', dress: '', note: '',
  });

  afterEach(() => vi.useRealTimers());

  it('zeigt am Festtag den laufenden und die nächsten Punkte und führt ins Programm', async () => {
    await setWeddingDate(TODAY);
    for (const [title, start, end] of [['Früh', '07:00', '08:00'], ['Tee', '09:00', '10:00'], ['Foto', '10:00', '11:00'], ['Essen', '11:00', '12:00'], ['Tanz', '20:00', '21:00']] as const) {
      await store.create('event', event(title, start, end));
    }
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${TODAY}T09:30:00`) });
    render(OverviewScreen);
    const block = within(screen.getByTestId('fest-day'));
    const items = block.getAllByRole('listitem');
    expect(items.map((item) => item.querySelector('.title')?.textContent)).toEqual(['Tee', 'Foto', 'Essen']);
    expect(items[0]!.getAttribute('aria-current')).toBe('time');
    await fireEvent.click(block.getByRole('button', { name: t('overview.wholeProgram') }));
    expect(nav.stacks.overview.at(-1)?.name).toBe('program');
  });

  it('nennt unter „Danach“ keine Programmpunkte von heute mit Uhrzeit, auch nicht nach dem letzten', async () => {
    await setWeddingDate(TODAY);
    for (const hour of ['05', '06', '07', '08', '09', '10']) {
      await store.create('event', event(`Punkt ${hour}`, `${hour}:00`, `${hour}:30`));
    }
    await store.create('event', { title: 'Irgendwann heute', on: { offsetDays: 0 }, place: '', dress: '', note: '' });
    await store.create('task', task({ title: 'Heute noch', due: { date: TODAY } }));
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${TODAY}T23:45:00`) });
    render(OverviewScreen);
    expect(screen.queryByTestId('fest-day')).toBeNull();
    expect(titlesOf(weekRows())).toEqual(['Heute noch']);
    expect(titlesOf(laterRows())).toEqual(['Irgendwann heute']);
  });

  it('nennt einen Termin mit Dienstleistern von heute unter den Dingen der Woche, denn der Festtag-Block zeigt ihn nicht', async () => {
    await setWeddingDate(TODAY);
    await store.create('event', event('Tee', '09:00', '10:00'));
    await store.create('event', { ...event('Schlüssel abholen', '11:00', '11:30'), appointment: true });
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${TODAY}T08:30:00`) });
    render(OverviewScreen);
    expect(titlesOf(weekRows())).toEqual(['Schlüssel abholen']);
    expect(laterRows()).toHaveLength(0);
    // Zum Festprogramm zählt er ebenfalls nicht.
    expect(screen.getByRole('button', { name: /Festprogramm/ }).textContent).toContain(tn('overview.facts.program', 1));
  });

  it('fehlt an gewöhnlichen Tagen', async () => {
    await setWeddingDate(addDays(TODAY, 1));
    await store.create('event', event('Tee', '09:00', '10:00'));
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${TODAY}T09:30:00`) });
    render(OverviewScreen);
    expect(screen.queryByTestId('fest-day')).toBeNull();
  });
});

describe('Startseite: Countdown', () => {
  it('zählt vor dem Hochzeitstag die Tage herunter und zeigt das Datum darunter', async () => {
    const date = addDays(TODAY, 10);
    await setWeddingDate(date);
    render(OverviewScreen);
    expect(spokenCountdown()).toBe('Noch 10 Tage');
    expect(screen.getByText(flat(format.formatDay(date, 'full')))).toBeTruthy();
  });

  it('benutzt die Einzahl bei einem Tag', async () => {
    await setWeddingDate(addDays(TODAY, 1));
    render(OverviewScreen);
    expect(spokenCountdown()).toBe('Noch 1 Tag');
  });

  it('ruft am Hochzeitstag „Heute!“ aus', async () => {
    await setWeddingDate(TODAY);
    render(OverviewScreen);
    expect(spokenCountdown()).toBe('Heute!');
  });

  it('zählt danach die vergangenen Tage', async () => {
    await setWeddingDate(addDays(TODAY, -5));
    render(OverviewScreen);
    expect(spokenCountdown()).toBe('Vor 5 Tagen');
    // Sichtbar steht nicht nur eine nackte Zahl, sondern was sie zählt.
    const shown = flat(screen.getByRole('button', { name: 'Zählweise wechseln' }).querySelector('.part')?.textContent ?? '').trim();
    expect(shown).toBe('5 Tage verheiratet');
  });

  it('zeigt den Countdown in der Sprache des Geräts', async () => {
    await setWeddingDate(addDays(TODAY, 10));
    applyLocale('vi');
    render(OverviewScreen);
    expect(spokenCountdown()).toBe('Còn 10 ngày');
  });

  it('wechselt beim Tippen zwischen Tagen, Wochen und Monaten', async () => {
    await setWeddingDate('2027-08-20');
    render(OverviewScreen);
    const button = screen.getByRole('button', { name: 'Zählweise wechseln' });
    const read = () => [...button.querySelectorAll('.part')].map((part) => flat(part.textContent ?? '').trim()).join(' ');
    expect(read()).toBe('66 Tage');
    await fireEvent.click(button);
    expect(read()).toBe('9 Wochen 3 Tage');
    await fireEvent.click(button);
    expect(read()).toBe('2 Monate 5 Tage');
    await fireEvent.click(button);
    expect(read()).toBe('66 Tage');
  });

  it('fragt ohne Datum danach und nimmt es gleich an', async () => {
    render(OverviewScreen);
    expect(screen.queryByTestId('countdown')).toBeNull();
    await fireEvent.click(screen.getByRole('button', { name: 'Hochzeitsdatum festlegen' }));
    const date = addDays(TODAY, 30);
    await fireEvent.input(screen.getByLabelText('Hochzeitsdatum'), { target: { value: date } });
    await fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(weddingDate()).toBe(date));
    await waitFor(() => expect(spokenCountdown()).toBe('Noch 30 Tage'));
  });
});

describe('Startseite: Stand der Planung', () => {
  async function seed() {
    await setWeddingDate(addDays(TODAY, 100));
    // Geplant wird schon länger als die anderthalb Jahre der Vorlage: Ihre Abstände gelten unverändert.
    await updateWedding({ planFrom: addDays(TODAY, -600) });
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
    });
    await store.create('payment', {
      budgetItemId: flowers.id,
      amount: 3_000_000,
      currency: 'VND',
      date: '2027-03-02',
      kind: 'rest',
      fixedRate: 25_000,
    });
    await store.setMeta('rate', { rate: RATE, sourceDate: new Date().toISOString().slice(0, 10), fetchedAt: Date.now(), source: 'frankfurter' });
    await store.create('guest', guest({ name: 'Gast Eins', status: 'yes', companions: 2 }));
    await store.create('guest', guest({ name: 'Gast Zwei', status: 'open', companions: 1 }));
    await store.create('guest', guest({ name: 'Gast Drei', status: 'no' }));
    await store.create('guest', guest({ name: 'Gast Vier', status: 'yes' }));
  }

  it('nennt Überfälliges zuerst, dann die offenen Fragen; Späteres steht unter „Danach“, Erledigtes und Fristloses nirgends', async () => {
    await seed();
    render(OverviewScreen);
    expect(titlesOf(weekRows())).toEqual(['Überfällige Aufgabe', ...QUESTIONS()]);
    expect(titlesOf(laterRows())).toEqual(['Nächste Aufgabe']);
    expect(within(weekRows()[0]!).getByText('überfällig')).toBeTruthy();
    expect(within(laterRows()[0]!).queryByText('überfällig')).toBeNull();
  });

  it('nennt eine überfällige Zahlung, auch wenn viele Aufgaben überfällig sind', async () => {
    const day = addDays(TODAY, -1);
    await store.create('budgetItem', { title: 'Saalmiete', plan: 200_000, currency: 'EUR', note: '', dueDate: day });
    const { unmount } = render(OverviewScreen);
    expect(titlesOf(weekRows())).toEqual(['Saalmiete', ...QUESTIONS()]);
    expect(within(weekRows()[0]!).getByText('überfällig')).toBeTruthy();
    expect(screen.queryByText(t('overview.focus.quiet'))).toBeNull();
    unmount();

    for (let i = 1; i <= 7; i += 1) await store.create('task', task({ title: `Versäumt ${i}`, due: { date: addDays(TODAY, -i) } }));
    render(OverviewScreen);
    expect(titlesOf(weekRows())).toContain('Saalmiete');
  });

  it('zeigt höchstens drei Dinge der Woche und drei danach und sagt, wie viele es sind', async () => {
    for (let i = 1; i <= 10; i += 1) await store.create('task', task({ title: `Aufgabe ${i}`, due: { date: addDays(TODAY, i) } }));
    for (let i = 1; i <= 7; i += 1) await store.create('task', task({ title: `Versäumt ${i}`, due: { date: addDays(TODAY, -i) } }));
    render(OverviewScreen);
    expect(titlesOf(weekRows())).toEqual(['Versäumt 7', 'Versäumt 6', 'Versäumt 5']);
    expect(titlesOf(laterRows())).toEqual(['Aufgabe 7', 'Aufgabe 8', 'Aufgabe 9']);
    // 7 versäumte, 6 in den nächsten sechs Tagen und die 2 Grundfragen.
    expect(screen.getByText(flat(tn('overview.focus.first', 15, { n: '15' })))).toBeTruthy();
  });

  it('das Lackbild folgt Datum, Aufgaben und Mond: Boote nähern sich, je erledigter Aufgabe eine Laterne, Mondschatten je Tag', async () => {
    const scene = () => {
      const { container } = render(OverviewScreen);
      const boats = [...container.querySelectorAll<HTMLElement>('.lane')].map((lane) => Number(lane.style.getPropertyValue('--p')));
      const drawn = { boats, lanterns: container.querySelectorAll('.lantern').length, moon: container.querySelector('.moon-button path')!.getAttribute('d') };
      cleanup();
      return drawn;
    };
    await setWeddingDate(addDays(TODAY, 400));
    for (const done of [true, true, false]) await store.create('task', task({ done }));
    const before = scene();
    expect(before.boats).toHaveLength(2);
    expect(before.boats[0]).toBe(before.boats[1]);
    expect(before.lanterns).toBe(2);

    await setWeddingDate(addDays(TODAY, 100));
    const closer = scene();
    expect(closer.boats[0]).toBeGreaterThan(before.boats[0]!);
    expect(closer.moon).toBe(before.moon);

    await setWeddingDate(TODAY);
    expect(scene().boats).toEqual([1, 1]);

    clock.today = addDays(TODAY, 7);
    expect(scene().moon).not.toBe(before.moon);
  });

  it('zündet für jede erledigte Aufgabe eine Laterne an; Rückgängig löscht sie wieder', async () => {
    await seed();
    render(OverviewScreen);
    const { open } = countTasks(store.list('task'), weddingDate(), TODAY);
    const done = store.list('task').length - open;
    expect(screen.getByText(flat(tn('overview.lanterns', done)))).toBeTruthy();
    const next = store.list('task').find((entry) => entry.title === 'Nächste Aufgabe')!;
    // In dieser Woche dran: So steht sie mit ihrer Laterne auf der Startseite.
    await store.update('task', next.id, { due: { date: addDays(TODAY, 2) } });
    await waitFor(() => expect(titlesOf(weekRows())).toContain('Nächste Aufgabe'));
    const row = weekRows().find((entry) => entry.querySelector('.title')?.textContent === 'Nächste Aufgabe')!;
    await fireEvent.click(within(row).getByRole('button', { name: 'Nächste Aufgabe: ' + t('tasks.markDone') }));
    await waitFor(() => expect(store.get('task', next.id)?.done).toBe(true));
    expect(await screen.findByText(flat(tn('overview.lanterns', done + 1)))).toBeTruthy();
    await waitFor(() => expect(toast.current?.actionLabel).toBe(t('common.undo')));
    toast.current!.action!();
    await waitFor(() => expect(store.get('task', next.id)?.done).toBe(false));
    expect(await screen.findByText(flat(tn('overview.lanterns', done)))).toBeTruthy();
  });

  it('zeigt Plan und Bezahltes aus derselben Rechnung wie der Budget-Bildschirm', async () => {
    await seed();
    const summary = summarizeBudget(store.list('budgetItem'), store.list('payment'), categories(), currentRate());
    const plan = formatMoney(summary.plan.total!.EUR, 'EUR');
    const paid = formatMoney(summary.actual.total!.EUR, 'EUR');
    // Plan und Bezahltes müssen sich unterscheiden, sonst bewiese der Vergleich nichts.
    expect(plan).not.toBe(paid);
    render(OverviewScreen);
    const budget = glance('Budget');
    expect(budget.querySelector('.value')?.textContent).toSatisfy((text: string) => flat(text) === paid);
    expect(within(budget).getByText(`bezahlt von ${plan}`)).toBeTruthy();
  });

  it('nennt ohne Kurs beide Währungen, statt eine zu verschweigen', async () => {
    await store.create('budgetItem', { title: 'Saalmiete', plan: 200_000, currency: 'EUR', note: '' });
    await store.create('budgetItem', { title: 'Blumen', plan: 15_000_000, currency: 'VND', note: '' });
    render(OverviewScreen);
    const both = `${formatMoney(200_000, 'EUR')} + ${formatMoney(15_000_000, 'VND')}`;
    expect(within(glance('Budget')).getByText(`bezahlt von ${both}`)).toBeTruthy();
  });

  it('zeigt den Satz des Tages in der Sprache, die man lernt', () => {
    const shown = () => {
      const strip = screen.getByRole('region', { name: t('overview.phrase') });
      return { learn: strip.querySelector('.learn')!, say: strip.querySelector('.say') };
    };
    const german = render(OverviewScreen);
    expect(shown().learn.getAttribute('lang')).toBe('vi');
    expect(shown().say).not.toBeNull();
    german.unmount();
    applyLocale('vi');
    render(OverviewScreen);
    expect(shown().learn.getAttribute('lang')).toBe('de');
    // Die Aussprachehilfe gilt nur für vietnamesische Sätze.
    expect(shown().say).toBeNull();
  });

  it('zeigt Zusagen, Offene und Absagen als Personen samt Begleitung', async () => {
    await seed();
    const counts = countGuests(store.list('guest'));
    expect(counts.confirmed).not.toBe(store.list('guest').filter((g) => g.status === 'yes').length);
    render(OverviewScreen);
    const guests = within(glance('Gäste'));
    expect(guests.getByText(`${counts.confirmed} zugesagt`)).toBeTruthy();
    expect(guests.getByText(`${counts.open} offen`)).toBeTruthy();
    expect(guests.getByText(`${counts.declined} abgesagt`)).toBeTruthy();
  });

  it('führt in die Tabs und Einstellungen', async () => {
    await seed();
    render(OverviewScreen);
    await fireEvent.click(screen.getByRole('button', { name: 'Alle Aufgaben' }));
    expect(nav.tab).toBe('tasks');
    resetNav();
    await fireEvent.click(glance('Budget'));
    expect(nav.tab).toBe('budget');
    resetNav();
    await fireEvent.click(glance('Gäste'));
    expect(nav.tab).toBe('guests');
    resetNav();
    await fireEvent.click(screen.getByRole('button', { name: 'Einstellungen öffnen' }));
    expect(nav.stacks.overview.at(-1)?.name).toBe('settings');
  });

  it('öffnet jeden Bereich ohne eigenen Tab als Seite', async () => {
    const pages = ['program', 'calendar', 'cards', 'lists', 'seating', 'travel', 'gifts', 'culture'];
    const { container } = render(OverviewScreen);
    const tools = [...container.querySelectorAll<HTMLElement>('.tool')];
    expect(tools).toHaveLength(pages.length);
    for (const [index, tool] of tools.entries()) {
      resetNav();
      await fireEvent.click(tool);
      expect(nav.stacks.overview.at(-1)?.name).toBe(pages[index]);
      // Ohne angemeldeten Bildschirm bliebe die Seite leer.
      expect(pageNamed(pages[index]!)).toBeTruthy();
    }
  });

  it('legt über „Hinzufügen“ von hier aus einen Budgetposten an', async () => {
    render(OverviewScreen);
    await fireEvent.click(screen.getByRole('button', { name: 'Schnell hinzufügen' }));
    await fireEvent.click(await screen.findByRole('button', { name: 'Budgetposten' }));
    await fireEvent.input(await screen.findByLabelText('Titel'), { target: { value: 'Ringe' } });
    await fireEvent.input(screen.getByLabelText('Planbetrag'), { target: { value: '1.200' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(store.list('budgetItem')).toMatchObject([{ title: 'Ringe', plan: 1200_00 }]));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('fügt über „Hinzufügen“ von hier aus eine Aufgabe an', async () => {
    render(OverviewScreen);
    await fireEvent.click(screen.getByRole('button', { name: 'Schnell hinzufügen' }));
    await fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Aufgabe' }));
    await fireEvent.input(await screen.findByLabelText('Titel'), { target: { value: 'Schnell notiert' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(store.list('task').map((entry) => entry.title)).toEqual(['Schnell notiert']));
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
    // Die beiden frühesten Vorschläge (Rahmen, Gästeliste) stehen als Fragen da; als Aufgabe folgt der Saal.
    const first = store.get('task', templateTaskId('venue'))!;
    const german = taskTitle(first);
    expect(screen.getByText(german)).toBeTruthy();
    applyLocale('vi');
    expect(taskTitle(first)).not.toBe(german);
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
  });

  it('steht nicht im leeren Budget: Dort legt der Einstieg die Kategorien mit an', async () => {
    render(BudgetScreen);
    expect(screen.queryByRole('button', { name: 'Vorlage laden' })).toBeNull();
    expect(screen.getAllByRole('switch')).toHaveLength(TEMPLATE_CATEGORIES.length);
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

  it('bleibt nach dem Budget-Start im Angebot und stellt einen dabei ausgelassenen Saal an seinen Platz', async () => {
    for (const { key, order } of TEMPLATE_CATEGORIES.slice(1)) {
      const id = templateCategoryId(key);
      await store.createIfAbsent([{ id, type: 'category', data: { name: '', tpl: key, order } }]);
      await store.create('budgetItem', { title: '', plan: 100, currency: 'EUR', note: '', categoryId: id }, budgetIdForStart(id));
    }
    render(OverviewScreen);
    await fireEvent.click(screen.getByRole('button', { name: 'Vorlage laden' }));
    await waitFor(() => expect(store.list('task').length).toBeGreaterThan(0));
    expect(categories().map((entry) => entry.tpl)).toEqual(TEMPLATE_CATEGORIES.map(({ key }) => key));
  });

  it('wird in Aufgaben nicht mehr angeboten, sobald Aufgaben bestehen', async () => {
    await store.create('task', task({}));
    render(TasksScreen);
    expect(screen.queryByRole('button', { name: 'Vorlage laden' })).toBeNull();
  });
});

describe('Startseite: zweites iPhone', () => {
  const PROMPT = 'Auf dem anderen iPhone schon begonnen?';
  const scan = () => screen.queryByRole('button', { name: 'Code scannen' });

  it('bietet auf einem frischen Gerät das Koppeln vor der Vorlage an', async () => {
    sync.available = true;
    render(OverviewScreen);
    const prompt = screen.getByText(PROMPT);
    const load = screen.getByRole('button', { name: 'Vorlage laden' });
    expect(prompt.compareDocumentPosition(load) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await fireEvent.click(scan()!);
    expect(within(screen.getByRole('dialog')).getByLabelText(t('sync.join.codeLabel'))).toBeTruthy();
  });

  it('lässt das Formular nach dem Koppeln offen, obwohl das Angebot dann verschwindet', async () => {
    sync.available = true;
    const code = generateCode();
    // Wie der Abgleich selbst: Mit dem Beitritt ist auch die Vorlage entschieden.
    vi.spyOn(sync, 'join').mockImplementation(async () => {
      await store.setMeta('pairing', { code });
      await store.setMeta('onboarded', true);
      return 'ok';
    });
    render(OverviewScreen);
    await fireEvent.click(scan()!);
    const form = within(screen.getByRole('dialog'));
    await fireEvent.input(form.getByLabelText(t('sync.join.codeLabel')), { target: { value: formatCode(code) } });
    await fireEvent.click(form.getByRole('button', { name: t('sync.join.action') }));
    expect(await screen.findByText(t('sync.join.success'))).toBeTruthy();
    expect(screen.queryByText(PROMPT)).toBeNull();
  });

  it('zeigt den Weg weder gekoppelt noch ohne Server', async () => {
    const without = render(OverviewScreen);
    expect(screen.queryByText(PROMPT)).toBeNull();
    expect(screen.queryByRole('button', { name: 'iPhones koppeln' })).toBeNull();
    without.unmount();
    sync.available = true;
    await store.setMeta('pairing', { code: generateCode() });
    render(OverviewScreen);
    expect(screen.queryByText(PROMPT)).toBeNull();
    expect(screen.queryByRole('button', { name: 'iPhones koppeln' })).toBeNull();
  });

  it('führt auch später vom Zustand des Abgleichs zum Koppeln', async () => {
    sync.available = true;
    await store.setMeta('onboarded', true);
    render(OverviewScreen);
    expect(screen.queryByText(PROMPT)).toBeNull();
    await fireEvent.click(screen.getByRole('button', { name: 'iPhones koppeln' }));
    expect(nav.stacks.overview.at(-1)?.name).toBe('settings');
  });
});

describe('Startseite: Umschläge zählen', () => {
  const row = () => screen.queryByRole('button', { name: /^Umschläge zählen/ });

  it('steht vom Hochzeitstag an vierzehn Tage lang über dem Lagebild und führt zu den Geschenken', async () => {
    for (const [offset, shown] of [[1, false], [0, true], [-14, true], [-15, false]] as const) {
      await setWeddingDate(addDays(TODAY, offset));
      render(OverviewScreen);
      expect(row() !== null, `Abstand ${offset}`).toBe(shown);
      cleanup();
    }
    await setWeddingDate(addDays(TODAY, -1));
    const giver = await store.create('guest', guest({}));
    await store.create('gift', { guestId: giver.id, amount: 5_000, currency: 'EUR', note: '' });
    render(OverviewScreen);
    expect(row()!.textContent).toContain(tn('overview.facts.gifts', 1));
    const heading = screen.getByRole('heading', { name: t('overview.focus.mood.after') });
    expect(row()!.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await fireEvent.click(row()!);
    expect(nav.stacks.overview.at(-1)?.name).toBe('gifts');
  });

  it('bietet im Blatt „Schnell hinzufügen“ ab dem Hochzeitstag zuerst den Umschlag an', async () => {
    const entries = async () => {
      render(OverviewScreen);
      await fireEvent.click(screen.getByRole('button', { name: 'Schnell hinzufügen' }));
      return within(screen.getByRole('dialog'))
        .getAllByRole('listitem')
        .map((item) => item.querySelector('.title')?.textContent);
    };
    await setWeddingDate(addDays(TODAY, 1));
    expect(await entries()).not.toContain('Umschlag');
    cleanup();
    // Auch lange nach der Feier: Das Blatt behält den Eintrag, nur die Zeile der Startseite endet.
    await setWeddingDate(addDays(TODAY, -60));
    expect((await entries())[0]).toBe('Umschlag');
    await fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Umschlag' }));
    expect(await screen.findByRole('group', { name: t('gifts.guest') })).toBeTruthy();
  });
});

describe('Startseite: Darstellung', () => {
  it('zeichnet die Laternen nach den Booten, damit sie vor Rumpf und Spiegelung schwimmen', async () => {
    await store.create('task', task({ done: true }));
    const { container } = render(OverviewScreen);
    const lantern = container.querySelector('.lantern')!;
    for (const lane of container.querySelectorAll('.lane')) {
      expect(lane.compareDocumentPosition(lantern) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    expect(lantern.compareDocumentPosition(container.querySelector('.dusk')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('legt Budget und Gäste gemeinsam in eine Bahn', () => {
    render(OverviewScreen);
    const band = glance('Budget').parentElement!;
    expect(band.classList.contains('band')).toBe(true);
    expect(glance('Gäste').parentElement).toBe(band);
  });

  it('gibt nur der Datumszeile mehr Breite', async () => {
    const first = render(OverviewScreen);
    expect(first.container.querySelector('.when.date')).toBeNull();
    first.unmount();
    await setWeddingDate(addDays(TODAY, 10));
    const { container } = render(OverviewScreen);
    expect(container.querySelector('.when.date')).not.toBeNull();
  });

  it('benennt auf Vietnamesisch dieselbe Sache wie die Bereiche selbst', async () => {
    await store.create('budgetItem', { title: 'Blumen', plan: 100, currency: 'EUR', note: '' });
    await store.create('guest', guest({ name: 'Gast Eins', status: 'yes' }));
    await store.create('task', task({ done: true }));
    applyLocale('vi');
    render(OverviewScreen);
    // Nicht „trên {plan}“: Allein in der Zeile hieße das „über diesen Betrag hinaus bezahlt“.
    expect(within(glance('Ngân sách')).getByText(/^đã trả, dự kiến /)).toBeTruthy();
    expect(within(glance('Khách mời')).getByText('1 sẽ đến')).toBeTruthy();
    expect(within(glance('Khách mời')).getByText('0 không đến')).toBeTruthy();
    expect(screen.getByText('1 chiếc hoa đăng, mỗi chiếc là một việc đã xong')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Tất cả mẫu câu' })).toBeTruthy();
  });
});
