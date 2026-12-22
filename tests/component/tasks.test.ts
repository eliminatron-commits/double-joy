import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clock } from '../../src/lib/clock.svelte';
import { setWeddingDate, taskTitle, updateWedding, weddingDate } from '../../src/lib/data.svelte';
import { store } from '../../src/lib/db/store.svelte';
import { formatDay, formatOffset } from '../../src/lib/i18n/format';
import { t, tn } from '../../src/lib/i18n/index.svelte';
import { formatLunar } from '../../src/lib/lunar/format';
import { addDays } from '../../src/lib/model/dates';
import { ESTIMATE_ID } from '../../src/lib/model/ids';
import { MAX_LENGTH, type DataOf } from '../../src/lib/model/types';
import { applyTemplate } from '../../src/lib/template/apply';
import { nav, resetNav } from '../../src/lib/ui/nav.svelte';
import { toast } from '../../src/lib/ui/toast.svelte';
import TaskSheet from '../../src/screens/tasks/TaskSheet.svelte';
import TasksScreen from '../../src/screens/tasks/TasksScreen.svelte';

let n = 0;
const realToday = clock.today;

beforeEach(async () => {
  n += 1;
  await store.init({ dbName: `tasks-${n}` });
  clock.today = '2026-06-15';
});

afterEach(() => {
  clock.today = realToday;
  vi.unstubAllGlobals();
  resetNav();
  delete (Element.prototype as Partial<Element>).animate;
});

function task(data: Partial<DataOf<'task'>>): DataOf<'task'> {
  return { title: 'Aufgabe', done: false, note: '', ...data };
}

function sheet(): HTMLElement {
  return screen.getByRole('dialog');
}

function rows(): HTMLElement[] {
  return screen.getAllByRole('listitem');
}

function titles(): (string | null | undefined)[] {
  return rows().map((row) => row.querySelector('.title')?.textContent);
}

function headings(): (string | null)[] {
  return screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent);
}

/** Die Laterne einer Zeile; ihr Name beginnt mit dem Titel der Aufgabe. */
function check(row: HTMLElement, action: 'als erledigt markieren' | 'als offen markieren'): HTMLElement {
  return within(row).getByRole('button', { name: new RegExp(`${action}$`) });
}

function lit(container: HTMLElement): number {
  return container.querySelectorAll('.chain .lit').length;
}

/** Helligkeit der ganzen Kette: die Summe über alle Laternen. */
function glow(container: HTMLElement): number {
  return [...container.querySelectorAll<SVGElement>('.chain .lantern')].reduce(
    (sum, lantern) => sum + Number(lantern.style.getPropertyValue('--glow')),
    0,
  );
}

async function openNew(): Promise<void> {
  await fireEvent.click(screen.getByRole('button', { name: 'Aufgabe hinzufügen' }));
}

async function save(): Promise<void> {
  await fireEvent.click(within(sheet()).getByRole('button', { name: 'Speichern' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
}

describe('Aufgaben: Formular', () => {
  it('legt eine Aufgabe mit den eingegebenen Feldern an', async () => {
    const category = await store.create('category', { name: 'Saal Süd', order: 1 });
    render(TasksScreen);
    await openNew();
    const form = within(sheet());
    await fireEvent.input(form.getByLabelText('Titel'), { target: { value: 'Gast Eins einladen' } });
    await fireEvent.input(form.getByLabelText('Frist'), { target: { value: '2026-08-01' } });
    await fireEvent.change(form.getByLabelText('Kategorie'), { target: { value: category.id } });
    await fireEvent.input(form.getByLabelText('Notiz'), { target: { value: 'Mẫu Ắng fragen' } });
    await save();

    const stored = store.list('task');
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      title: 'Gast Eins einladen',
      due: { date: '2026-08-01' },
      categoryId: category.id,
      note: 'Mẫu Ắng fragen',
      done: false,
    });
    expect(screen.getByText('Gast Eins einladen')).toBeTruthy();
  });

  it('deaktiviert den Hauptknopf, solange der Titel fehlt', async () => {
    render(TasksScreen);
    await openNew();
    const form = within(sheet());
    const primary = form.getByRole('button', { name: 'Speichern' }) as HTMLButtonElement;
    expect(primary.disabled).toBe(true);
    await fireEvent.input(form.getByLabelText('Titel'), { target: { value: '   ' } });
    expect(primary.disabled).toBe(true);
    await fireEvent.input(form.getByLabelText('Titel'), { target: { value: 'Saal Süd besichtigen' } });
    expect(primary.disabled).toBe(false);
    expect(store.list('task')).toHaveLength(0);
  });

  it('bietet keine Zuständigkeit mehr an', async () => {
    render(TasksScreen);
    await openNew();
    expect(within(sheet()).queryByRole('radiogroup')).toBeNull();
  });
});

describe('Aufgaben: Zeitstrahl', () => {
  it('sortiert nach Frist mit überfälligen oben, zeigt das Überfällig-Zeichen und klappt Erledigte ein', async () => {
    await setWeddingDate('2027-06-15');
    // Geplant wird schon länger als die anderthalb Jahre der Vorlage: Ihre Abstände gelten unverändert.
    await updateWedding({ planFrom: '2025-12-01' });
    await store.create('task', task({ title: 'Ohne Frist gemerkt' }));
    await store.create('task', task({ title: 'Relativ', due: { offsetDays: -180 } }));
    await store.create('task', task({ title: 'Später', due: { date: '2026-09-01' } }));
    await store.create('task', task({ title: 'Erledigt Eins', done: true, due: { date: '2026-05-01' } }));
    await store.create('task', task({ title: 'Zu spät', due: { date: '2026-06-01' } }));
    render(TasksScreen);

    expect(titles()).toEqual(['Zu spät', 'Später', 'Relativ', 'Ohne Frist gemerkt']);
    expect(headings()).toEqual(['Überfällig', 'September 2026', 'Dezember 2026', 'Eure Hochzeit', 'Ohne Frist']);
    expect(screen.getByText('9 Monate vorher')).toBeTruthy();

    const flag = within(rows()[0]!).getByText('überfällig');
    expect(flag.classList.contains('danger')).toBe(true);
    expect(screen.getAllByText('überfällig')).toHaveLength(1);

    const toggle = screen.getByRole('button', { name: '1 erledigte Aufgabe anzeigen' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    await fireEvent.click(toggle);
    expect(titles().at(-1)).toBe('Erledigt Eins');
    expect(check(rows().at(-1)!, 'als offen markieren')).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Erledigte ausblenden' }));
    expect(titles()).not.toContain('Erledigt Eins');
  });

  it('nennt den Hochzeitstag mit Datum und Monddatum', async () => {
    await setWeddingDate('2028-03-04');
    await store.create('task', task({ title: 'Eins' }));
    render(TasksScreen);
    expect(screen.getByText('Samstag, 4. März 2028')).toBeTruthy();
    expect(screen.getByText(formatLunar('2028-03-04', 'long'))).toBeTruthy();
  });

  it('gruppiert ohne Hochzeitsdatum nach dem Abstand', async () => {
    await store.create('task', task({ title: 'Eins', due: { offsetDays: -545 } }));
    await store.create('task', task({ title: 'Zwei', due: { offsetDays: -90 } }));
    render(TasksScreen);
    expect(headings()).toEqual([formatOffset(-545), formatOffset(-90)]);
    expect(screen.queryByText('Eure Hochzeit')).toBeNull();
  });

  it('zeigt links den Tag und in der Unterzeile nur die Kategorie', async () => {
    const category = await store.create('category', { name: 'Saal Süd', order: 1 });
    await store.create('task', task({ title: 'Voll', due: { date: '2026-09-01' }, categoryId: category.id }));
    await store.create('task', task({ title: 'Karg' }));
    render(TasksScreen);
    const [full, plain] = rows();
    expect(full!.querySelector('.leaf .day')?.textContent).toBe('1');
    expect(full!.querySelector('.subtitle')?.textContent?.trim()).toBe('Saal Süd');
    expect(plain!.querySelector('.leaf')).toBeNull();
    expect(plain!.querySelector('.subtitle')).toBeNull();
  });

  it('verschiebt eine erledigte Aufgabe zu den Erledigten, speichert das und lässt es zurücknehmen', async () => {
    const created = await store.create('task', task({ title: 'Einladungen drucken' }));
    render(TasksScreen);
    expect(screen.queryByRole('button', { name: /erledigte/ })).toBeNull();

    await fireEvent.click(check(rows()[0]!, 'als erledigt markieren'));
    await waitFor(() => expect(store.get('task', created.id)?.done).toBe(true));
    // Aus der Datenbank neu geladen: die Änderung ist wirklich gespeichert.
    await store.init({ dbName: `tasks-${n}` });
    expect(store.get('task', created.id)?.done).toBe(true);
    expect(screen.queryAllByRole('listitem')).toHaveLength(0);
    await fireEvent.click(screen.getByRole('button', { name: '1 erledigte Aufgabe anzeigen' }));

    await fireEvent.click(check(rows()[0]!, 'als offen markieren'));
    await waitFor(() => expect(store.get('task', created.id)?.done).toBe(false));
    expect(screen.queryByRole('button', { name: /erledigte/i })).toBeNull();

    // Und über den Hinweis am unteren Rand.
    await fireEvent.click(check(rows()[0]!, 'als erledigt markieren'));
    await waitFor(() => expect(store.get('task', created.id)?.done).toBe(true));
    expect(toast.current?.actionLabel).toBe('Rückgängig');
    toast.current?.action?.();
    await waitFor(() => expect(store.get('task', created.id)?.done).toBe(false));
  });

  it('lässt die abgehakte Zeile kurz mit leuchtender Laterne stehen, wenn Bewegung erlaubt ist', async () => {
    Element.prototype.animate = () => ({ finished: Promise.resolve() }) as unknown as Animation;
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const created = await store.create('task', task({ title: 'Einladungen drucken' }));
    render(TasksScreen);
    await fireEvent.click(check(rows()[0]!, 'als erledigt markieren'));
    await waitFor(() => expect(store.get('task', created.id)?.done).toBe(true));
    expect(check(rows()[0]!, 'als offen markieren')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /anzeigen$/ })).toBeNull();
    await waitFor(() => expect(screen.queryAllByRole('listitem')).toHaveLength(0), { timeout: 2000 });
    expect(screen.getByRole('button', { name: '1 erledigte Aufgabe anzeigen' })).toBeTruthy();
  });

  it('zeigt im Kopf offene, erledigte und überfällige Aufgaben und zündet die Laternen an', async () => {
    await store.create('task', task({ title: 'Eins', due: { date: '2026-06-01' } }));
    const second = await store.create('task', task({ title: 'Zwei' }));
    await store.create('task', task({ title: 'Drei', done: true }));
    const { container } = render(TasksScreen);
    expect(container.querySelector('.standing .open')?.textContent?.trim()).toMatch(/^2\s+offen$/);
    expect(screen.getByText('1 von 3 erledigt')).toBeTruthy();
    expect(screen.getByText('1 ist überfällig.')).toBeTruthy();
    expect(lit(container)).toBe(4);

    await store.update('task', second.id, { done: true });
    await waitFor(() => expect(lit(container)).toBe(8));
    expect(screen.getByText('2 von 3 erledigt')).toBeTruthy();
  });

  it('lässt die Kette auch dann heller werden, wenn keine ganze Laterne dazukommt', async () => {
    // Von 32 Aufgaben sind 4 erledigt: 1,5 Laternen. Die fünfte macht daraus 1,9.
    const open: string[] = [];
    for (let i = 0; i < 32; i++) {
      const created = await store.create('task', task({ title: `Aufgabe ${i}`, done: i < 4 }));
      if (i >= 4) open.push(created.id);
    }
    const { container } = render(TasksScreen);
    const before = glow(container);
    expect(lit(container)).toBe(1);
    await store.update('task', open[0]!, { done: true });
    await waitFor(() => expect(glow(container)).toBeGreaterThan(before));
    expect(lit(container)).toBe(1);
  });

  it('filtert nach Kategorie und bietet nur Kategorien mit offenen Aufgaben an', async () => {
    const [one, two, three] = await Promise.all(
      ['Saal Süd', 'Mẫu Ắng', 'Leer'].map((name, order) => store.create('category', { name, order })),
    );
    await store.create('task', task({ title: 'Eins', categoryId: one!.id }));
    await store.create('task', task({ title: 'Zwei', categoryId: one!.id }));
    await store.create('task', task({ title: 'Drei', categoryId: two!.id }));
    await store.create('task', task({ title: 'Vier' }));
    await store.create('task', task({ title: 'Fünf', categoryId: three!.id, done: true }));
    render(TasksScreen);

    const bar = within(screen.getByRole('group', { name: 'Nach Kategorie filtern' }));
    expect(bar.getAllByRole('button').map((chip) => chip.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
      'Alle',
      'Saal Süd 2',
      'Mẫu Ắng 1',
    ]);
    const chip = bar.getByRole('button', { name: /^Mẫu Ắng/ });
    await fireEvent.click(chip);
    expect(chip.getAttribute('aria-pressed')).toBe('true');
    expect(titles()).toEqual(['Drei']);

    // Die letzte offene Aufgabe der Kategorie abgehakt: Die Auswahl springt nicht weg.
    await fireEvent.click(check(rows()[0]!, 'als erledigt markieren'));
    expect(await screen.findByText('Hier ist alles erledigt.')).toBeTruthy();
    expect(chip.getAttribute('aria-pressed')).toBe('true');

    await fireEvent.click(bar.getByRole('button', { name: 'Alle' }));
    expect(titles().sort()).toEqual(['Eins', 'Vier', 'Zwei']);
  });

  it('zeigt den Leerzustand mit „Hinzufügen“, das das Formular öffnet', async () => {
    render(TasksScreen);
    expect(screen.getByText('Noch keine Aufgaben')).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Hinzufügen' }));
    expect(within(sheet()).getByLabelText('Titel')).toBeTruthy();
  });
});

describe('Aufgaben: Bearbeiten', () => {
  it('überschreibt beim Speichern nicht, was das andere Gerät inzwischen an anderen Feldern geändert hat', async () => {
    const created = await store.create('task', task({ title: 'Saal Süd anfragen', note: 'alt' }));
    render(TasksScreen);
    await fireEvent.click(screen.getByText('Saal Süd anfragen'));
    // Während das Formular offen ist, hakt das andere Gerät die Aufgabe ab.
    await store.applyRemote([{ ...created, done: true, updatedAt: created.updatedAt + 1 }]);
    await fireEvent.input(within(sheet()).getByLabelText('Notiz'), { target: { value: 'neu' } });
    await save();
    expect(store.get('task', created.id)).toMatchObject({ note: 'neu', done: true, title: 'Saal Süd anfragen' });
  });

  it('schreibt nichts, wenn im Formular nichts geändert wurde', async () => {
    const created = await store.create('task', task({ title: 'Saal Süd anfragen' }));
    render(TasksScreen);
    await fireEvent.click(screen.getByText('Saal Süd anfragen'));
    await save();
    expect(store.get('task', created.id)?.updatedAt).toBe(created.updatedAt);
    expect(store.isPending(created.id)).toBe(true); // nur der ursprüngliche Eintrag wartet
  });

  it('legt bei doppeltem Tippen auf „Speichern“ nur eine Aufgabe an', async () => {
    render(TasksScreen);
    await openNew();
    await fireEvent.input(within(sheet()).getByLabelText('Titel'), { target: { value: 'Nur einmal' } });
    const button = within(sheet()).getByRole('button', { name: 'Speichern' });
    button.click();
    button.click();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(store.list('task')).toHaveLength(1);
  });

  it('begrenzt die Notiz auf die Höchstlänge', async () => {
    render(TasksScreen);
    await openNew();
    // Der Browser begrenzt die Eingabe selbst; nichts wird beim Speichern stillschweigend gekappt.
    const note = within(sheet()).getByLabelText('Notiz') as HTMLTextAreaElement;
    expect(note.maxLength).toBe(MAX_LENGTH.note);
  });

  it('behält eine relative Frist, solange das Datumsfeld leer bleibt', async () => {
    const created = await store.create('task', task({ title: 'Relativ', due: { offsetDays: -90 } }));
    render(TasksScreen);
    await fireEvent.click(screen.getByText('Relativ'));
    const form = within(sheet());
    expect(form.getByText(`Aus der Vorlage: ${formatOffset(-90)}`)).toBeTruthy();
    await fireEvent.input(form.getByLabelText('Notiz'), { target: { value: 'Mẫu Ắng fragen' } });
    await save();
    expect(store.get('task', created.id)).toMatchObject({ due: { offsetDays: -90 }, note: 'Mẫu Ắng fragen' });
  });

  it('entfernt eine berechnete Frist, wenn sie im Datumsfeld geleert wird', async () => {
    await setWeddingDate('2028-03-04');
    const created = await store.create('task', task({ title: 'Relativ', due: { offsetDays: -90 } }));
    render(TasksScreen);
    await fireEvent.click(screen.getByText('Relativ'));
    const input = sheet().querySelector<HTMLInputElement>('input[type="date"]')!;
    expect(input.value).toBe('2027-12-05');
    // „Zurücksetzen“ in der Datumsauswahl des iPhones meldet ein leeres Feld.
    await fireEvent.input(input, { target: { value: '' } });
    expect(input.value).toBe('');
    expect(within(sheet()).getByText('Kein Datum')).toBeTruthy();
    await save();
    expect(store.get('task', created.id)?.due).toBeUndefined();
  });

  it('zeigt mit Hochzeitsdatum den berechneten Tag im Feld und speichert weiter den Abstand', async () => {
    await setWeddingDate('2027-06-15');
    const created = await store.create('task', task({ title: 'Relativ', due: { offsetDays: -90 } }));
    render(TasksScreen);
    await fireEvent.click(screen.getByText('Relativ'));
    const form = within(sheet());
    const field = form.getByLabelText('Frist') as HTMLInputElement;
    expect(field.value).toBe('2027-03-17');
    expect(form.getByText(formatDay('2027-03-17', 'long'))).toBeTruthy();
    expect(form.queryByText('Kein Datum')).toBeNull();
    // Erst das Feld, darunter die Herkunft der Frist, dann die Schnellwahl.
    const hint = form.getByText(`Aus der Vorlage: ${formatOffset(-90)}`);
    const quick = form.getByRole('group', { name: 'Frist schnell wählen' });
    expect(field.compareDocumentPosition(hint) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(hint.compareDocumentPosition(quick) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await fireEvent.input(form.getByLabelText('Notiz'), { target: { value: 'Notiz' } });
    await save();
    expect(store.get('task', created.id)?.due).toEqual({ offsetDays: -90 });
  });

  it('ersetzt eine relative Frist durch das gewählte Datum', async () => {
    const created = await store.create('task', task({ title: 'Relativ', due: { offsetDays: -90 } }));
    render(TasksScreen);
    await fireEvent.click(screen.getByText('Relativ'));
    await fireEvent.input(within(sheet()).getByLabelText('Frist'), { target: { value: '2026-10-05' } });
    await save();
    expect(store.get('task', created.id)?.due).toEqual({ date: '2026-10-05' });
  });

  it('entfernt die Frist mit „Ohne Frist“', async () => {
    const created = await store.create('task', task({ title: 'Relativ', due: { offsetDays: -90 } }));
    render(TasksScreen);
    await fireEvent.click(screen.getByText('Relativ'));
    const none = within(sheet()).getByRole('button', { name: 'Ohne Frist' });
    expect(none.getAttribute('aria-pressed')).toBe('false');
    await fireEvent.click(none);
    expect(none.getAttribute('aria-pressed')).toBe('true');
    expect(within(sheet()).queryByText(/Aus der Vorlage/)).toBeNull();
    await save();
    expect(store.get('task', created.id)?.due).toBeUndefined();
  });

  it('zeigt „Ohne Frist“ als gewählt, solange eine Aufgabe keine Frist hat', async () => {
    await store.create('task', task({ title: 'Ohne' }));
    render(TasksScreen);
    await fireEvent.click(screen.getByText('Ohne'));
    expect(within(sheet()).getByRole('button', { name: 'Ohne Frist' }).getAttribute('aria-pressed')).toBe('true');
  });

  it.each([
    ['Heute', '2026-06-15'],
    ['In einer Woche', '2026-06-22'],
    ['In einem Monat', '2026-07-15'],
  ])('setzt die Frist mit „%s“', async (label, date) => {
    render(TasksScreen);
    await openNew();
    const form = within(sheet());
    await fireEvent.input(form.getByLabelText('Titel'), { target: { value: 'Eins' } });
    const chip = form.getByRole('button', { name: label });
    await fireEvent.click(chip);
    expect(chip.getAttribute('aria-pressed')).toBe('true');
    expect((form.getByLabelText('Frist') as HTMLInputElement).value).toBe(date);
    await save();
    expect(store.list('task')[0]?.due).toEqual({ date });
  });

  it('legt mit „Speichern und weitere“ mehrere Aufgaben an und leert dazwischen das Formular', async () => {
    const category = await store.create('category', { name: 'Saal Süd', order: 1 });
    render(TasksScreen);
    await openNew();
    const form = within(sheet());
    const next = form.getByRole('button', { name: 'Speichern und weitere' }) as HTMLButtonElement;
    expect(next.disabled).toBe(true);
    const title = form.getByLabelText('Titel') as HTMLInputElement;
    await fireEvent.input(title, { target: { value: 'Eins' } });
    await fireEvent.click(form.getByRole('button', { name: 'Heute' }));
    await fireEvent.change(form.getByLabelText('Kategorie'), { target: { value: category.id } });
    await fireEvent.input(form.getByLabelText('Notiz'), { target: { value: 'Notiz' } });
    next.click();
    next.click();
    await waitFor(() => expect(form.getByRole('status').textContent).toBe('Gespeichert: Eins'));
    expect(title.value).toBe('');
    expect((form.getByLabelText('Frist') as HTMLInputElement).value).toBe('');
    expect((form.getByLabelText('Kategorie') as HTMLSelectElement).value).toBe('');
    expect((form.getByLabelText('Notiz') as HTMLTextAreaElement).value).toBe('');

    await fireEvent.input(title, { target: { value: 'Zwei' } });
    await save();
    const stored = new Map(store.list('task').map((entry) => [entry.title, entry]));
    expect(stored.size).toBe(2);
    expect(store.list('task')).toHaveLength(2);
    expect(stored.get('Eins')).toMatchObject({ due: { date: '2026-06-15' }, categoryId: category.id, note: 'Notiz' });
    expect(stored.get('Zwei')?.due).toBeUndefined();
  });

  it('setzt „Erledigt“ im Formular', async () => {
    const created = await store.create('task', task({ title: 'Offen' }));
    render(TasksScreen);
    await fireEvent.click(screen.getByText('Offen'));
    await fireEvent.click(within(sheet()).getByRole('switch', { name: 'Erledigt' }));
    await save();
    expect(store.get('task', created.id)?.done).toBe(true);
  });

  it('lässt den Titel einer Vorlagen-Aufgabe leer, solange der Text unverändert bleibt', async () => {
    const created = await store.create('task', task({ title: '', tpl: 'venue', due: { offsetDays: -90 } }));
    const localized = taskTitle(created);
    render(TasksScreen);
    await fireEvent.click(screen.getByText(localized));
    const form = within(sheet());
    expect((form.getByLabelText('Titel') as HTMLInputElement).value).toBe(localized);
    await fireEvent.input(form.getByLabelText('Notiz'), { target: { value: 'Notiz' } });
    await save();
    expect(store.get('task', created.id)).toMatchObject({ title: '', tpl: 'venue', note: 'Notiz' });
  });

  it('speichert einen geänderten Titel einer Vorlagen-Aufgabe als eigenen Text', async () => {
    const created = await store.create('task', task({ title: '', tpl: 'venue' }));
    render(TasksScreen);
    await fireEvent.click(screen.getByText(taskTitle(created)));
    await fireEvent.input(within(sheet()).getByLabelText('Titel'), { target: { value: 'Saal Süd buchen' } });
    await save();
    expect(store.get('task', created.id)).toMatchObject({ title: 'Saal Süd buchen', tpl: 'venue' });
  });

  it('löscht sofort und holt die Aufgabe mit „Rückgängig“ zurück', async () => {
    const created = await store.create('task', task({ title: 'Weg damit', note: 'Notiz' }));
    render(TasksScreen);
    await fireEvent.click(screen.getByText('Weg damit'));
    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Löschen' }));
    await waitFor(() => expect(store.peek(created.id)?.deleted).toBe(true));
    expect(store.list('task')).toHaveLength(0);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    expect(toast.current?.actionLabel).toBe('Rückgängig');
    toast.current?.action?.();
    await waitFor(() => expect(store.get('task', created.id)).toMatchObject({ title: 'Weg damit', note: 'Notiz' }));
  });
});

describe('Aufgaben: Weg in den Bereich', () => {
  const link = () => within(sheet()).queryByRole('button', { name: /^Weiter zu:/ });

  it('speichert erst und öffnet dann die Seite, auf der man die Aufgabe erledigt', async () => {
    const created = await store.create('task', task({ title: '', tpl: 'seatingPlan' }));
    render(TasksScreen);
    await fireEvent.click(screen.getByText(taskTitle(created)));
    await fireEvent.input(within(sheet()).getByLabelText('Notiz'), { target: { value: 'Runde Tische' } });
    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Weiter zu: Tischplan' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(nav.stacks[nav.tab].at(-1)?.name).toBe('seating');
    expect(store.get('task', created.id)).toMatchObject({ title: '', note: 'Runde Tische' });
  });

  it('wechselt bei einer Kategorie, in der man bucht, zu den Dienstleistern – auch mit eben getippter Kategorie', async () => {
    const category = await store.create('category', { name: '', tpl: 'photoVideo', order: 1 });
    const created = await store.create('task', task({ title: 'Studio anfragen' }));
    render(TasksScreen);
    await fireEvent.click(screen.getByText('Studio anfragen'));
    expect(link()).toBeNull();
    await fireEvent.change(within(sheet()).getByLabelText('Kategorie'), { target: { value: category.id } });
    await fireEvent.click(link()!);
    await waitFor(() => expect(nav.tab).toBe('vendors'));
    expect(store.get('task', created.id)?.categoryId).toBe(category.id);
  });

  it('führt zur Startseite des Bereichs, auch wenn dort noch eine Unterseite offen ist', async () => {
    const category = await store.create('category', { name: '', tpl: 'photoVideo', order: 1 });
    await store.create('task', task({ title: 'Studio anfragen', categoryId: category.id }));
    nav.stacks.vendors = [{ name: 'vendor', params: { id: 'x' } }];
    render(TasksScreen);
    await fireEvent.click(screen.getByText('Studio anfragen'));
    await fireEvent.click(link()!);
    await waitFor(() => expect(nav.tab).toBe('vendors'));
    expect(nav.stacks.vendors).toEqual([]);
  });

  it('sperrt den Weg, solange der Titel leer ist', async () => {
    const created = await store.create('task', task({ title: '', tpl: 'seatingPlan' }));
    render(TasksScreen);
    await fireEvent.click(screen.getByText(taskTitle(created)));
    await fireEvent.input(within(sheet()).getByLabelText('Titel'), { target: { value: ' ' } });
    expect(within(sheet()).getByText('Weiter zu: Tischplan')).toBeTruthy();
    expect(link()).toBeNull();
  });

  it('zeigt bei einer neuen Aufgabe keinen Weg', async () => {
    await store.create('category', { name: '', tpl: 'venue', order: 1 });
    render(TasksScreen);
    await openNew();
    const select = within(sheet()).getByLabelText('Kategorie') as HTMLSelectElement;
    await fireEvent.change(select, { target: { value: select.options[1]!.value } });
    expect(link()).toBeNull();
  });
});

describe('Aufgaben: Vorschläge der Vorlage', () => {
  it('nennt einen Vorschlag nach seinem Tag „jetzt dran“ und nicht überfällig', async () => {
    await setWeddingDate('2027-06-15');
    await updateWedding({ planFrom: '2025-12-01' });
    // 400 Tage vor dem 15.6.2027 ist der 11.5.2026, also vor heute (15.6.2026).
    await store.create('task', task({ title: 'Vorschlag', due: { offsetDays: -400 } }));
    await store.create('task', task({ title: 'Selbst gesetzt', due: { date: '2026-06-01' } }));
    render(TasksScreen);
    expect(headings().slice(0, 2)).toEqual([t('tasks.overdueHeading'), t('tasks.nowHeading')]);
    expect(within(rows()[1]!).queryByText(t('tasks.overdue'))).toBeNull();
    expect(screen.getByText(tn('tasks.overdueCount', 1))).toBeTruthy();
  });

  it.each([1, 30, 100, 400])(
    'legt beim Laden der Vorlage %i Tage vor dem Fest nichts in die Vergangenheit',
    async (days) => {
      await setWeddingDate(addDays(clock.today, days));
      await applyTemplate();
      render(TasksScreen);
      expect(headings()).not.toContain(t('tasks.overdueHeading'));
      expect(headings()).not.toContain(t('tasks.nowHeading'));
      expect(screen.queryByRole('button', { name: t('tasks.refresh.action') })).toBeNull();
      expect(weddingDate()).toBe(addDays(clock.today, days));
    },
  );

  it('bietet „Plan auffrischen“ an und räumt damit „Jetzt dran“ ab', async () => {
    await setWeddingDate('2026-09-23');
    await updateWedding({ planFrom: '2025-01-01' });
    for (const name of ['Eins', 'Zwei', 'Drei', 'Vier', 'Fünf']) {
      await store.create('task', task({ title: name, due: { offsetDays: -200 } }));
    }
    render(TasksScreen);
    expect(headings()).toContain(t('tasks.nowHeading'));
    await fireEvent.click(screen.getByRole('button', { name: t('tasks.refresh.action') }));
    await waitFor(() => expect(headings()).not.toContain(t('tasks.nowHeading')));
    await waitFor(() => expect(toast.current?.actionLabel).toBe(t('common.undo')));
    toast.current!.action!();
    await waitFor(() => expect(headings()).toContain(t('tasks.nowHeading')));
  });
});

describe('Aufgaben: hakt sich selbst ab', () => {
  async function venueTask() {
    const category = await store.create('category', { name: '', tpl: 'venue', order: 1 });
    const created = await store.create('task', task({ title: '', tpl: 'venue', categoryId: category.id }));
    const hall = await store.create('vendor', {
      name: 'Saal Süd',
      categoryId: category.id,
      phone: '',
      zalo: '',
      email: '',
      address: '',
      status: 'booked',
      notes: '',
    });
    return { created, hall };
  }

  const booked = () => t('tasks.standing.booked', { n: '0', of: '0', name: 'Saal Süd' });
  const subtitle = () => rows()[0]!.querySelector('.subtitle')!.textContent!;
  const showDone = () => fireEvent.click(screen.getByRole('button', { name: tn('tasks.showDone', 1) }));

  it('ist mit dem gebuchten Saal erledigt, nennt den Grund und ist ohne Buchung wieder offen', async () => {
    const { created, hall } = await venueTask();
    render(TasksScreen);
    await showDone();
    expect(subtitle()).toContain(booked());
    expect(check(rows()[0]!, 'als offen markieren')).toBeTruthy();
    // Abgeleitet, nie gespeichert.
    expect(store.get('task', created.id)).toMatchObject({ done: false, updatedAt: created.updatedAt });

    await store.update('vendor', hall.id, { status: 'requested' });
    await waitFor(() => expect(check(rows()[0]!, 'als erledigt markieren')).toBeTruthy());
    expect(subtitle()).toContain(t('tasks.standing.requested'));
  });

  it('bleibt offen, wenn man sie von Hand öffnet, bis man sie wieder abhakt', async () => {
    const { created } = await venueTask();
    render(TasksScreen);
    await showDone();
    await fireEvent.click(check(rows()[0]!, 'als offen markieren'));
    await waitFor(() => expect(store.get('task', created.id)).toMatchObject({ done: false, own: true }));
    // Auch nach dem Neuladen aus der Datenbank.
    await store.init({ dbName: `tasks-${n}` });
    await waitFor(() => expect(check(rows()[0]!, 'als erledigt markieren')).toBeTruthy());
    expect(subtitle()).toContain(booked());
    expect(screen.queryByRole('button', { name: tn('tasks.showDone', 1) })).toBeNull();

    await fireEvent.click(check(rows()[0]!, 'als erledigt markieren'));
    await waitFor(() => expect(store.get('task', created.id)?.done).toBe(true));
    expect(store.get('task', created.id)?.own).toBeUndefined();
    toast.current!.action!();
    await waitFor(() => expect(store.get('task', created.id)).toMatchObject({ done: false, own: true }));
  });

  it('zeigt den Grund im Formular und schreibt den abgeleiteten Haken nicht fest', async () => {
    const { created } = await venueTask();
    render(TasksScreen);
    await showDone();
    await fireEvent.click(screen.getByText(taskTitle(created)));
    const form = within(sheet());
    expect(form.getByText(booked())).toBeTruthy();
    expect((form.getByRole('switch', { name: 'Erledigt' }) as HTMLInputElement).checked).toBe(true);
    await fireEvent.input(form.getByLabelText('Notiz'), { target: { value: 'Mẫu Ắng fragen' } });
    await save();
    expect(store.get('task', created.id)).toMatchObject({ note: 'Mẫu Ắng fragen', done: false });
    expect(store.get('task', created.id)?.own).toBeUndefined();
  });

  it('merkt sich das Ausschalten von „Erledigt“ im Formular', async () => {
    const { created } = await venueTask();
    render(TasksScreen);
    await showDone();
    await fireEvent.click(screen.getByText(taskTitle(created)));
    await fireEvent.click(within(sheet()).getByRole('switch', { name: 'Erledigt' }));
    await save();
    expect(store.get('task', created.id)).toMatchObject({ done: false, own: true });
    await waitFor(() => expect(check(rows()[0]!, 'als erledigt markieren')).toBeTruthy());
  });

  it.each([
    { what: 'offen, Liste noch nicht vollständig', done: false, closed: false, waits: true },
    { what: 'von Hand erledigt', done: true, closed: false, waits: false },
    { what: 'mit vollständiger Liste von selbst erledigt', done: false, closed: true, waits: false },
  ])('sagt nur bei offener Aufgabe, dass sie auf die Gästeliste wartet ($what)', async ({ done, closed, waits }) => {
    // Alle eingetragenen Gäste sind eingeladen; die Schätzung nennt mehr Personen als die Liste.
    await store.create('estimate', { total: 150, ...(closed && { closed }) }, ESTIMATE_ID);
    await store.create('guest', {
      name: 'Gast Eins',
      side: 'both',
      household: '',
      status: 'open',
      companions: 0,
      note: '',
      fromGermany: false,
      invited: '2026-06-01',
    });
    const { id } = await store.create('task', task({ title: '', tpl: 'invitationsSend', done }));
    render(TaskSheet, { props: { taskId: id, onclose: vi.fn() } });
    expect(within(sheet()).getByText(t('tasks.standing.invited', { n: '1', of: '1' }), { exact: false })).toBeTruthy();
    expect(within(sheet()).queryByText(t('tasks.waitsForList')) !== null).toBe(waits);
    expect(within(sheet()).queryByText(t('tasks.byItself'))).toBeNull();
    expect((within(sheet()).getByRole('switch', { name: 'Erledigt' }) as HTMLInputElement).checked).toBe(!waits);
  });

  it('sagt bei einer offenen Aufgabe, was fehlt, und dass sie sich selbst abhakt', async () => {
    await store.create('estimate', { total: 150 }, ESTIMATE_ID);
    await store.create('task', task({ title: '', tpl: 'guestListDraft' }));
    render(TasksScreen);
    const reason = t('tasks.standing.listed', { n: '0', of: '150', name: '' });
    expect(subtitle()).toContain(reason);
    await fireEvent.click(screen.getByText(taskTitle(store.list('task')[0]!)));
    expect(within(sheet()).getByText(reason, { exact: false })).toBeTruthy();
    expect(within(sheet()).getByText(t('tasks.byItself'))).toBeTruthy();
  });
});
