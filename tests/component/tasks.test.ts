import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clock } from '../../src/lib/clock.svelte';
import { setProfileName, setWeddingDate, taskTitle } from '../../src/lib/data.svelte';
import { store } from '../../src/lib/db/store.svelte';
import { formatOffset } from '../../src/lib/i18n/format';
import { MAX_LENGTH, type DataOf } from '../../src/lib/model/types';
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
  vi.restoreAllMocks();
});

function task(data: Partial<DataOf<'task'>>): DataOf<'task'> {
  return { title: 'Aufgabe', assignee: 'both', done: false, note: '', ...data };
}

function sheet(): HTMLElement {
  return screen.getByRole('dialog');
}

function rows(): HTMLElement[] {
  return screen.getAllByRole('listitem');
}

async function openNew(): Promise<void> {
  await fireEvent.click(screen.getByRole('button', { name: 'Aufgabe hinzufügen' }));
}

async function save(): Promise<void> {
  await fireEvent.click(within(sheet()).getByRole('button', { name: 'Speichern' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
}

describe('Aufgaben: Formular', () => {
  it('legt eine Aufgabe mit den eingegebenen Feldern an, Zuständigkeit standardmäßig „Beide“', async () => {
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
      assignee: 'both',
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

  it('speichert die gewählte Zuständigkeit', async () => {
    await setProfileName('b', 'Mẫu Ắng');
    render(TasksScreen);
    await openNew();
    const form = within(sheet());
    await fireEvent.input(form.getByLabelText('Titel'), { target: { value: 'Ringe holen' } });
    await fireEvent.click(form.getByRole('radio', { name: 'Mẫu Ắng' }));
    await save();
    expect(store.list('task')[0]?.assignee).toBe('b');
  });
});

describe('Aufgaben: Liste', () => {
  it('sortiert nach Frist mit überfälligen oben und zeigt das Überfällig-Zeichen', async () => {
    await setWeddingDate('2027-06-15');
    await store.create('task', task({ title: 'Ohne Frist' }));
    await store.create('task', task({ title: 'Relativ', due: { offsetDays: -180 } }));
    await store.create('task', task({ title: 'Später', due: { date: '2026-09-01' } }));
    await store.create('task', task({ title: 'Erledigt Eins', done: true, due: { date: '2026-05-01' } }));
    await store.create('task', task({ title: 'Überfällig', due: { date: '2026-06-01' } }));
    render(TasksScreen);

    const titles = rows().map((row) => row.querySelector('.title')?.textContent);
    expect(titles).toEqual(['Überfällig', 'Später', 'Relativ', 'Ohne Frist', 'Erledigt Eins']);

    const badge = within(rows()[0]!).getByText('überfällig');
    expect(badge.classList.contains('danger')).toBe(true);
    expect(screen.getAllByText('überfällig')).toHaveLength(1);
    expect(screen.getByRole('heading', { name: 'Erledigt (1)' })).toBeTruthy();
    expect(within(rows()[4]!).getByRole('button', { name: 'als offen markieren' })).toBeTruthy();
  });

  it('zeigt Frist, Kategorie und Zuständigkeit im Untertitel und lässt Leeres weg', async () => {
    const category = await store.create('category', { name: 'Saal Süd', order: 1 });
    await store.create('task', task({ title: 'Voll', due: { date: '2026-09-01' }, categoryId: category.id, assignee: 'a' }));
    await store.create('task', task({ title: 'Karg' }));
    render(TasksScreen);
    const subtitles = new Map(rows().map((row) => [row.querySelector('.title')?.textContent, row.querySelector('.subtitle')?.textContent]));
    expect(subtitles.get('Voll')).toMatch(/2026.*\u00a0· Saal Süd\u00a0· Profil A$/);
    expect(subtitles.get('Karg')).toBe('Beide');
  });

  it('filtert nach Zuständigkeit', async () => {
    await setProfileName('a', 'Gast Eins');
    await setProfileName('b', 'Mẫu Ắng');
    await store.create('task', task({ title: 'Nur A', assignee: 'a' }));
    await store.create('task', task({ title: 'Nur B', assignee: 'b' }));
    await store.create('task', task({ title: 'Gemeinsam', assignee: 'both' }));
    render(TasksScreen);
    const filter = within(screen.getByRole('radiogroup', { name: 'Nach Zuständigkeit filtern' }));
    const shown = () => rows().map((row) => row.querySelector('.title')?.textContent).sort();

    expect(shown()).toEqual(['Gemeinsam', 'Nur A', 'Nur B']);
    await fireEvent.click(filter.getByRole('radio', { name: 'Gast Eins' }));
    expect(shown()).toEqual(['Gemeinsam', 'Nur A']);
    await fireEvent.click(filter.getByRole('radio', { name: 'Mẫu Ắng' }));
    expect(shown()).toEqual(['Gemeinsam', 'Nur B']);
    await fireEvent.click(filter.getByRole('radio', { name: 'Beide' }));
    expect(shown()).toEqual(['Gemeinsam']);
    await fireEvent.click(filter.getByRole('radio', { name: 'Alle' }));
    expect(shown()).toHaveLength(3);
  });

  it('verschiebt eine erledigte Aufgabe in die Erledigt-Liste und speichert das', async () => {
    const created = await store.create('task', task({ title: 'Einladungen drucken' }));
    render(TasksScreen);
    expect(screen.queryByRole('heading', { name: /^Erledigt/ })).toBeNull();

    await fireEvent.click(within(rows()[0]!).getByRole('button', { name: 'als erledigt markieren' }));
    await waitFor(() => expect(store.get('task', created.id)?.done).toBe(true));
    // Aus der Datenbank neu geladen: die Änderung ist wirklich gespeichert.
    await store.init({ dbName: `tasks-${n}` });
    expect(store.get('task', created.id)?.done).toBe(true);
    expect(screen.getByRole('heading', { name: 'Erledigt (1)' })).toBeTruthy();
    expect(within(rows()[0]!).getByRole('button', { name: 'als offen markieren' })).toBeTruthy();

    await fireEvent.click(within(rows()[0]!).getByRole('button', { name: 'als offen markieren' }));
    await waitFor(() => expect(store.get('task', created.id)?.done).toBe(false));
    expect(screen.queryByRole('heading', { name: /^Erledigt/ })).toBeNull();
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
    await store.applyRemote([{ ...created, done: true, assignee: 'a', updatedAt: created.updatedAt + 1 }]);
    await fireEvent.input(within(sheet()).getByLabelText('Notiz'), { target: { value: 'neu' } });
    await save();
    expect(store.get('task', created.id)).toMatchObject({ note: 'neu', done: true, assignee: 'a', title: 'Saal Süd anfragen' });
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

  it('ersetzt eine relative Frist durch das gewählte Datum', async () => {
    const created = await store.create('task', task({ title: 'Relativ', due: { offsetDays: -90 } }));
    render(TasksScreen);
    await fireEvent.click(screen.getByText('Relativ'));
    await fireEvent.input(within(sheet()).getByLabelText('Frist'), { target: { value: '2026-10-05' } });
    await save();
    expect(store.get('task', created.id)?.due).toEqual({ date: '2026-10-05' });
  });

  it('entfernt die Frist mit „Frist entfernen“', async () => {
    const created = await store.create('task', task({ title: 'Relativ', due: { offsetDays: -90 } }));
    render(TasksScreen);
    await fireEvent.click(screen.getByText('Relativ'));
    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Frist entfernen' }));
    expect(within(sheet()).queryByText(/Aus der Vorlage/)).toBeNull();
    expect(within(sheet()).queryByRole('button', { name: 'Frist entfernen' })).toBeNull();
    await save();
    expect(store.get('task', created.id)?.due).toBeUndefined();
  });

  it('zeigt „Frist entfernen“ nur bei Aufgaben mit Frist', async () => {
    await store.create('task', task({ title: 'Ohne' }));
    render(TasksScreen);
    await fireEvent.click(screen.getByText('Ohne'));
    expect(within(sheet()).queryByRole('button', { name: 'Frist entfernen' })).toBeNull();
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

  it('löscht nach Rückfrage und setzt die Löschmarke', async () => {
    const created = await store.create('task', task({ title: 'Weg damit' }));
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(TasksScreen);
    await fireEvent.click(screen.getByText('Weg damit'));

    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Löschen' }));
    expect(confirm).toHaveBeenCalledOnce();
    expect(store.get('task', created.id)).toBeDefined();

    confirm.mockReturnValue(true);
    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Löschen' }));
    await waitFor(() => expect(store.peek(created.id)?.deleted).toBe(true));
    expect(store.list('task')).toHaveLength(0);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});
