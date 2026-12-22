import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { store } from '../../src/lib/db/store.svelte';
import { clock } from '../../src/lib/clock.svelte';
import { applyLocale } from '../../src/lib/i18n/index.svelte';
import { seatId } from '../../src/lib/model/ids';
import { NO_GUEST_FILTER } from '../../src/lib/model/selectors';
import type { DataOf } from '../../src/lib/model/types';
import { currentPage, resetNav } from '../../src/lib/ui/nav.svelte';
import { toast } from '../../src/lib/ui/toast.svelte';
import GuestsScreen from '../../src/screens/guests/GuestsScreen.svelte';
import { listView } from '../../src/screens/guests/list-view.svelte';

let n = 0;

beforeEach(async () => {
  n += 1;
  await store.init({ dbName: `guests-${n}` });
  listView.filter = { ...NO_GUEST_FILTER };
  listView.grouping = undefined;
});

afterEach(() => {
  vi.restoreAllMocks();
  applyLocale('de');
});

function guest(data: Partial<DataOf<'guest'>>): DataOf<'guest'> {
  return {
    name: 'Gast Eins',
    side: 'both',
    household: '',
    status: 'open',
    companions: 0,
    note: '',
    fromGermany: false,
    ...data,
  };
}

function sheet(): HTMLElement {
  return screen.getByRole('dialog');
}

/** Die Statuszeile; auch das <output> des Zählers hat die Rolle „status“. */
function statusLine(): HTMLElement | undefined {
  return within(sheet())
    .queryAllByRole('status')
    .find((element) => element.tagName === 'P');
}

function names(): (string | null | undefined)[] {
  return screen.getAllByRole('listitem').map((row) => row.querySelector('.title')?.textContent);
}

async function openNew(): Promise<void> {
  await fireEvent.click(screen.getByRole('button', { name: 'Gast hinzufügen' }));
}

/** Ein Filter-Chip; hinter dem Status steht die Zahl der Personen. */
function chip(name: string): HTMLElement {
  return within(screen.getByRole('group', { name: 'Filter' })).getByRole('button', {
    name: (text) => text.replace(/\s*\d+$/, '') === name,
  });
}

async function tapChip(name: string): Promise<void> {
  await fireEvent.click(chip(name));
}

function row(name: string): HTMLElement {
  return screen.getAllByRole('listitem').find((entry) => entry.querySelector('.title')?.textContent === name)!;
}

function subtitleOf(name: string): string | undefined {
  // Der Trenner beginnt mit einem geschützten Leerzeichen, damit keine Zeile mit „·“ anfängt.
  return row(name).querySelector('.subtitle')?.textContent?.replace(/\u00a0/g, ' ');
}

function headings(): (string | null)[] {
  return screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent);
}

/** „Rückgängig“ im Hinweis; der Hinweis selbst gehört zur App-Hülle. */
async function undo(): Promise<void> {
  expect(toast.current?.actionLabel).toBe('Rückgängig');
  toast.current!.action!();
}

async function saveInSheet(): Promise<void> {
  await fireEvent.click(within(sheet()).getByRole('button', { name: 'Speichern' }));
}

async function search(query: string): Promise<void> {
  await fireEvent.input(screen.getByRole('searchbox'), { target: { value: query } });
}

describe('Gäste: schnelles Formular', () => {
  it('speichert bei „Fertig“ den Gast, der noch im Formular steht', async () => {
    render(GuestsScreen);
    await openNew();
    await fireEvent.input(within(sheet()).getByLabelText('Name'), { target: { value: 'Gast Letzter' } });
    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Fertig' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(store.list('guest').map((entry) => entry.name)).toEqual(['Gast Letzter']);
  });

  it('speichert drei Gäste nacheinander ohne das Formular zu schließen', async () => {
    render(GuestsScreen);
    await openNew();
    const form = within(sheet());
    await fireEvent.click(form.getByRole('radio', { name: 'Braut' }));
    await fireEvent.input(form.getByLabelText('Haushalt'), { target: { value: 'Haus Süd' } });
    await fireEvent.click(form.getByRole('radio', { name: 'Zugesagt' }));

    for (const name of ['Gast Eins', 'Gast Zwei', 'Gast Drei']) {
      const input = form.getByLabelText('Name') as HTMLInputElement;
      await fireEvent.input(input, { target: { value: name } });
      await fireEvent.input(form.getByLabelText('Notiz'), { target: { value: `Notiz ${name}` } });
      await fireEvent.click(form.getByRole('button', { name: 'Mehr' }));
      await saveInSheet();

      await waitFor(() => expect(statusLine()?.textContent).toBe(`Gespeichert: ${name}`));
      expect(screen.getByRole('dialog')).toBeTruthy();
      // Name, Begleitung und Notiz sind leer; Seite, Haushalt und Status bleiben.
      expect(input.value).toBe('');
      expect((form.getByLabelText('Notiz') as HTMLTextAreaElement).value).toBe('');
      expect(form.getByRole('group', { name: 'Begleitpersonen' }).querySelector('output')?.textContent).toBe('0');
      expect(form.getByRole('radio', { name: 'Braut' }).getAttribute('aria-checked')).toBe('true');
      expect(form.getByRole('radio', { name: 'Zugesagt' }).getAttribute('aria-checked')).toBe('true');
      expect((form.getByLabelText('Haushalt') as HTMLInputElement).value).toBe('Haus Süd');
      expect(document.activeElement).toBe(input);
    }

    const stored = store.list('guest').sort((a, b) => a.name.localeCompare(b.name));
    expect(stored.map((entry) => entry.name)).toEqual(['Gast Drei', 'Gast Eins', 'Gast Zwei']);
    for (const entry of stored) {
      expect(entry).toMatchObject({
        side: 'bride',
        household: 'Haus Süd',
        status: 'yes',
        companions: 1,
        fromGermany: false,
        note: `Notiz ${entry.name}`,
      });
    }
    expect(document.querySelector('dialog button.text-button')?.textContent?.trim()).toBe('Fertig');
  });

  it('speichert mit Enter im Namensfeld, aber nicht ohne Namen', async () => {
    render(GuestsScreen);
    await openNew();
    const input = within(sheet()).getByLabelText('Name') as HTMLInputElement;
    await fireEvent.keyDown(input, { key: 'Enter' });
    expect(store.list('guest')).toHaveLength(0);

    await fireEvent.input(input, { target: { value: 'Mẫu Ắng' } });
    await fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(statusLine()?.textContent).toBe('Gespeichert: Mẫu Ắng'));
    expect(store.list('guest').map((entry) => entry.name)).toEqual(['Mẫu Ắng']);
    expect(input.value).toBe('');
  });

  it('ignoriert Enter, das eine Tonzeichen-Eingabe bestätigt', async () => {
    render(GuestsScreen);
    await openNew();
    const input = within(sheet()).getByLabelText('Name') as HTMLInputElement;
    await fireEvent.input(input, { target: { value: 'Mẫu Ắng' } });
    // WebKit: Enter nach compositionend, isComposing ist schon false, keyCode noch 229.
    await fireEvent.keyDown(input, { key: 'Enter', keyCode: 229 });
    await fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
    expect(store.list('guest')).toHaveLength(0);
    expect(input.value).toBe('Mẫu Ắng');
  });

  it('sagt auch einen zweiten Gast mit gleichem Namen an', async () => {
    render(GuestsScreen);
    await openNew();
    const input = within(sheet()).getByLabelText('Name') as HTMLInputElement;
    const seen: string[] = [];
    const observer = new MutationObserver(() => seen.push(statusLine()?.textContent ?? ''));
    observer.observe(statusLine() as HTMLElement, { childList: true, characterData: true, subtree: true });
    for (let round = 0; round < 2; round += 1) {
      await fireEvent.input(input, { target: { value: 'Gast Eins' } });
      await fireEvent.keyDown(input, { key: 'Enter' });
      await waitFor(() => expect(store.list('guest')).toHaveLength(round + 1));
      await waitFor(() => expect(statusLine()?.textContent).toBe('Gespeichert: Gast Eins'));
    }
    await new Promise((resolve) => setTimeout(resolve, 0));
    observer.disconnect();
    // Zwischen den beiden Meldungen wird die Zeile geleert, sonst bliebe die zweite stumm.
    expect(seen).toEqual(['Gespeichert: Gast Eins', '', 'Gespeichert: Gast Eins']);
  });

  it('behält die Eingabe und meldet den Fehler, wenn das Speichern scheitert', async () => {
    render(GuestsScreen);
    await openNew();
    const form = within(sheet());
    await fireEvent.input(form.getByLabelText('Name'), { target: { value: 'Gast Eins' } });
    await fireEvent.input(form.getByLabelText('Notiz'), { target: { value: 'Notiz Eins' } });
    const increase = within(form.getByRole('group', { name: 'Begleitpersonen' })).getAllByRole('button')[1] as HTMLElement;
    await fireEvent.click(increase);
    vi.spyOn(store, 'create').mockRejectedValueOnce(new Error('Speicher voll'));
    await saveInSheet();
    await waitFor(() => expect(within(sheet()).getByRole('alert')).toBeTruthy());
    expect((form.getByLabelText('Name') as HTMLInputElement).value).toBe('Gast Eins');
    expect((form.getByLabelText('Notiz') as HTMLTextAreaElement).value).toBe('Notiz Eins');
    expect(statusLine()?.textContent).toBe('');
    expect(store.list('guest')).toHaveLength(0);
  });

  it('deaktiviert „Speichern“, solange der Name fehlt', async () => {
    render(GuestsScreen);
    await openNew();
    const form = within(sheet());
    const primary = form.getByRole('button', { name: 'Speichern' }) as HTMLButtonElement;
    expect(primary.disabled).toBe(true);
    await fireEvent.input(form.getByLabelText('Name'), { target: { value: '   ' } });
    expect(primary.disabled).toBe(true);
    await fireEvent.input(form.getByLabelText('Name'), { target: { value: 'Gast Eins' } });
    expect(primary.disabled).toBe(false);
    expect(store.list('guest')).toHaveLength(0);
  });

  it('schlägt vorhandene Haushalte vor', async () => {
    await store.create('guest', guest({ name: 'Gast Eins', household: 'Haus Süd' }));
    await store.create('guest', guest({ name: 'Gast Zwei', household: 'Saal Nord' }));
    render(GuestsScreen);
    await openNew();
    const list = sheet().querySelector('datalist');
    expect([...(list?.querySelectorAll('option') ?? [])].map((option) => option.value)).toEqual([
      'Haus Süd',
      'Saal Nord',
    ]);
    expect(sheet().querySelector('input[list]')?.getAttribute('list')).toBe(list?.id);
  });

  it('speichert Reisedaten nur bei eingeschaltetem Schalter', async () => {
    render(GuestsScreen);
    await openNew();
    const form = within(sheet());
    expect(form.queryByLabelText('Ankunft')).toBeNull();
    expect(form.queryByLabelText('Unterkunft')).toBeNull();

    // Eingegeben, dann wieder ausgeschaltet: nichts davon wird gespeichert.
    await fireEvent.input(form.getByLabelText('Name'), { target: { value: 'Gast Eins' } });
    const toggle = form.getByRole('switch', { name: 'Anreise aus Deutschland' });
    await fireEvent.click(toggle);
    await fireEvent.input(form.getByLabelText('Ankunft'), { target: { value: '2027-06-10' } });
    await fireEvent.input(form.getByLabelText('Unterkunft'), { target: { value: 'Saal Süd' } });
    await fireEvent.click(toggle);
    expect(form.queryByLabelText('Ankunft')).toBeNull();
    await saveInSheet();
    await waitFor(() => expect(store.list('guest')).toHaveLength(1));
    expect(store.list('guest')[0]).toMatchObject({ fromGermany: false, arrival: undefined, departure: undefined, lodging: undefined });

    // Eingeschaltet: alles wird gespeichert, danach ist das Formular wieder ohne Reise.
    await fireEvent.input(form.getByLabelText('Name'), { target: { value: 'Gast Zwei' } });
    await fireEvent.click(form.getByRole('switch', { name: 'Anreise aus Deutschland' }));
    await fireEvent.input(form.getByLabelText('Ankunft'), { target: { value: '2027-06-10' } });
    await fireEvent.input(form.getByLabelText('Abreise'), { target: { value: '2027-06-20' } });
    await fireEvent.input(form.getByLabelText('Unterkunft'), { target: { value: 'Saal Süd' } });
    await saveInSheet();
    await waitFor(() => expect(store.list('guest')).toHaveLength(2));
    const second = store.list('guest').find((entry) => entry.name === 'Gast Zwei');
    expect(second).toMatchObject({
      fromGermany: true,
      arrival: '2027-06-10',
      departure: '2027-06-20',
      lodging: 'Saal Süd',
    });
    expect(form.queryByLabelText('Ankunft')).toBeNull();
  });
});

describe('Gäste: Liste', () => {
  it('zeigt ohne Gäste den Leerzustand und legt über seinen Knopf einen Gast an', async () => {
    render(GuestsScreen);
    expect(screen.getByText('Noch keine Gäste')).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Hinzufügen' }));
    expect(sheet()).toBeTruthy();
  });

  it('zählt Zusagen, Offene und Absagen einschließlich Begleitung', async () => {
    await store.create('guest', guest({ name: 'A', status: 'yes', companions: 2 }));
    await store.create('guest', guest({ name: 'B', status: 'yes' }));
    await store.create('guest', guest({ name: 'C', status: 'open', companions: 1 }));
    await store.create('guest', guest({ name: 'D', status: 'no', companions: 1 }));
    const { container } = render(GuestsScreen);
    const dots = (status: string) => container.querySelectorAll(`.seats .${status}`).length;
    expect(screen.getByText('4 zugesagt')).toBeTruthy();
    expect(screen.getByText('2 offen')).toBeTruthy();
    expect(screen.getByText('2 abgesagt')).toBeTruthy();
    expect(screen.getByText('Personen erwartet').previousElementSibling?.textContent).toBe('6');
    expect([dots('yes'), dots('open'), dots('no')]).toEqual([4, 2, 2]);
    expect(screen.getByText('4 Einträge')).toBeTruthy();
    expect(chip('Zugesagt').textContent).toMatch(/4$/);

    await store.update('guest', store.list('guest').find((entry) => entry.name === 'C')!.id, { status: 'no' });
    await waitFor(() => expect(screen.getByText('4 abgesagt')).toBeTruthy());
    expect(screen.getByText('0 offen')).toBeTruthy();
    expect(screen.getByText('Personen erwartet').previousElementSibling?.textContent).toBe('4');
    expect([dots('yes'), dots('open'), dots('no')]).toEqual([4, 0, 4]);
  });

  it('zeigt höchstens zwei Angaben unter dem Namen und dämpft Absagen', async () => {
    await store.create(
      'guest',
      guest({ name: 'Voll', companions: 2, fromGermany: true, diet: 'vegan', status: 'yes', invited: '2027-12-15' }),
    );
    await store.create('guest', guest({ name: 'Eine Begleitung', companions: 1, diet: 'vegetarisch' }));
    await store.create('guest', guest({ name: 'Eingeladen', companions: 1, fromGermany: true, invited: '2027-12-15' }));
    await store.create('guest', guest({ name: 'Karg', status: 'no' }));
    render(GuestsScreen);
    expect(subtitleOf('Voll')).toBe('+2 Begleitpersonen · aus Deutschland');
    expect(subtitleOf('Eine Begleitung')).toBe('+1 Begleitperson · vegetarisch');
    // Nur solange die Antwort offen ist, zählt der Tag der Einladung.
    expect(subtitleOf('Eingeladen')).toBe('eingeladen am 15.12.27 · +1 Begleitperson');
    expect(subtitleOf('Karg')).toBeUndefined();
    expect(within(row('Voll')).getByText('Zugesagt')).toBeTruthy();
    expect(within(row('Karg')).getByText('Abgesagt')).toBeTruthy();
    expect(row('Karg').querySelector('.title')?.classList.contains('muted')).toBe(true);
    expect(row('Voll').querySelector('.title')?.classList.contains('muted')).toBe(false);
  });

  it('schaltet den Status mit einem Tippen weiter und nimmt ihn mit „Rückgängig“ zurück', async () => {
    const created = await store.create('guest', guest({ name: 'Gast Eins', household: 'Haus Süd' }));
    render(GuestsScreen);
    const tap = () => fireEvent.click(within(row('Gast Eins')).getByRole('button', { name: /Status von Gast Eins ändern/ }));
    for (const [status, word] of [
      ['yes', 'Zugesagt'],
      ['no', 'Abgesagt'],
      ['open', 'Offen'],
      ['yes', 'Zugesagt'],
    ] as const) {
      await tap();
      await waitFor(() => expect(within(row('Gast Eins')).getByText(word)).toBeTruthy());
      expect(store.get('guest', created.id)).toMatchObject({ status, household: 'Haus Süd' });
      expect(toast.current?.text).toBe(`Gast Eins: ${word}`);
    }
    expect(screen.queryByRole('dialog')).toBeNull();
    await undo();
    await waitFor(() => expect(within(row('Gast Eins')).getByText('Offen')).toBeTruthy());
    expect(toast.current).toBeUndefined();
  });

  it('gruppiert nach Haushalt, sobald einer gepflegt ist, und auf Wunsch alphabetisch', async () => {
    await store.create('guest', guest({ name: 'Zwei Muster', household: 'Haus Süd', companions: 1 }));
    await store.create('guest', guest({ name: 'Anna Muster', household: 'Saal Nord' }));
    await store.create('guest', guest({ name: 'Bodo Muster' }));
    render(GuestsScreen);
    expect(headings()).toEqual(['Haus Süd', 'Saal Nord', 'Ohne Haushalt']);
    expect(names()).toEqual(['Zwei Muster', 'Anna Muster', 'Bodo Muster']);
    expect(screen.getByText('2 Personen')).toBeTruthy();

    await fireEvent.click(screen.getByRole('radio', { name: 'A bis Z' }));
    expect(headings()).toEqual(['A', 'B', 'Z']);
    expect(names()).toEqual(['Anna Muster', 'Bodo Muster', 'Zwei Muster']);
    await fireEvent.click(screen.getByRole('radio', { name: 'Haushalte' }));
    expect(headings()).toEqual(['Haus Süd', 'Saal Nord', 'Ohne Haushalt']);
  });

  it('ordnet ohne Haushalte alphabetisch und bietet dann keine Gruppierung an', async () => {
    await store.create('guest', guest({ name: 'Bodo Muster' }));
    await store.create('guest', guest({ name: 'Anna Muster' }));
    render(GuestsScreen);
    expect(headings()).toEqual(['A', 'B']);
    expect(screen.queryByRole('radiogroup', { name: 'Gruppierung' })).toBeNull();
  });

  it('sucht ohne Groß/Klein und ohne Tonzeichen', async () => {
    await store.create('guest', guest({ name: 'Mẫu Nguyễn' }));
    await store.create('guest', guest({ name: 'Gast Zwei', household: 'Haus Süd' }));
    render(GuestsScreen);
    await search('nguyen');
    expect(names()).toEqual(['Mẫu Nguyễn']);
    await search('MAU NGUYỄN');
    expect(names()).toEqual(['Mẫu Nguyễn']);
    await search('süd');
    expect(names()).toEqual(['Gast Zwei']);
    await search('niemand');
    expect(screen.queryAllByRole('listitem')).toHaveLength(0);
    expect(screen.getByText('Keine Treffer')).toBeTruthy();
    await search('');
    expect(names()).toEqual(['Gast Zwei', 'Mẫu Nguyễn']);
  });

  it('filtert nach Seite, Status und Anreise und kombiniert die Filter', async () => {
    await store.create('guest', guest({ name: 'Braut Offen', side: 'bride' }));
    await store.create('guest', guest({ name: 'Braut Zu', side: 'bride', status: 'yes', fromGermany: true }));
    await store.create('guest', guest({ name: 'Groom Zu', side: 'groom', status: 'yes' }));
    await store.create('guest', guest({ name: 'Gemeinsam Ab', side: 'both', status: 'no', fromGermany: true }));
    render(GuestsScreen);
    expect(names()).toHaveLength(4);

    await tapChip('Braut');
    expect(chip('Braut').getAttribute('aria-pressed')).toBe('true');
    expect(names()).toEqual(['Braut Offen', 'Braut Zu']);
    // Noch einmal tippen nimmt die Seite zurück.
    await tapChip('Braut');
    expect(names()).toHaveLength(4);

    await tapChip('Zugesagt');
    expect(chip('Alle').getAttribute('aria-pressed')).toBe('false');
    expect(names()).toEqual(['Braut Zu', 'Groom Zu']);
    await tapChip('Abgesagt');
    expect(names()).toEqual(['Gemeinsam Ab']);
    await tapChip('Offen');
    expect(names()).toEqual(['Braut Offen']);
    await tapChip('Alle');

    await tapChip('aus Deutschland');
    expect(names()).toEqual(['Braut Zu', 'Gemeinsam Ab']);

    // Kombination mit der Suche
    await tapChip('Zugesagt');
    expect(names()).toEqual(['Braut Zu']);
    expect(screen.getByText('1 Eintrag')).toBeTruthy();
    await tapChip('Bräutigam');
    expect(screen.queryAllByRole('listitem')).toHaveLength(0);
    expect(screen.getByText('Keine Treffer')).toBeTruthy();
    await tapChip('Braut');
    await search('zu');
    expect(names()).toEqual(['Braut Zu']);
    // Die Zähler im Kopf zählen immer alle Gäste, nicht nur die gefilterten.
    expect(screen.getByText('2 zugesagt')).toBeTruthy();
    expect(screen.getByText('1 offen')).toBeTruthy();
    expect(screen.getByText('1 abgesagt')).toBeTruthy();
  });

  it('hebt alle Filter mit einem Tippen auf und lässt die Suche stehen', async () => {
    await store.create('guest', guest({ name: 'Braut Eins', side: 'bride', status: 'yes' }));
    await store.create('guest', guest({ name: 'Groom Eins', side: 'groom' }));
    await store.create('guest', guest({ name: 'Groom Zwei', side: 'groom' }));
    render(GuestsScreen);
    expect(screen.queryByRole('button', { name: 'Filter aufheben' })).toBeNull();
    await search('eins');
    await tapChip('Braut');
    await tapChip('Zugesagt');
    expect(names()).toEqual(['Braut Eins']);
    await fireEvent.click(screen.getByRole('button', { name: 'Filter aufheben' }));
    expect(names()).toEqual(['Braut Eins', 'Groom Eins']);
    expect((screen.getByRole('searchbox') as HTMLInputElement).value).toBe('eins');
    expect(chip('Alle').getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByRole('button', { name: 'Filter aufheben' })).toBeNull();
  });

  it('behält die Filter, wenn man vom Tischplan oder den Geschenken zurückkommt', async () => {
    await store.create('guest', guest({ name: 'Braut Eins', side: 'bride' }));
    await store.create('guest', guest({ name: 'Groom Eins', side: 'groom' }));
    const first = render(GuestsScreen);
    await tapChip('Braut');
    first.unmount();
    render(GuestsScreen);
    expect(names()).toEqual(['Braut Eins']);
    expect(chip('Braut').getAttribute('aria-pressed')).toBe('true');
  });

  it('bearbeitet einen Gast und speichert mit Schließen', async () => {
    const created = await store.create('guest', guest({ name: 'Gast Eins', household: 'Haus Süd', companions: 1 }));
    render(GuestsScreen);
    await fireEvent.click(screen.getByText('Gast Eins'));
    const form = within(sheet());
    expect((form.getByLabelText('Name') as HTMLInputElement).value).toBe('Gast Eins');
    expect((form.getByLabelText('Haushalt') as HTMLInputElement).value).toBe('Haus Süd');
    expect(form.getByRole('group', { name: 'Begleitpersonen' }).querySelector('output')?.textContent).toBe('1');
    expect(statusLine()).toBeUndefined();
    await fireEvent.input(form.getByLabelText('Name'), { target: { value: 'Mẫu Ắng' } });
    await fireEvent.click(form.getByRole('radio', { name: 'Bräutigam' }));
    await fireEvent.click(form.getByRole('radio', { name: 'Abgesagt' }));
    await saveInSheet();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    expect(store.list('guest')).toHaveLength(1);
    expect(store.get('guest', created.id)).toMatchObject({
      name: 'Mẫu Ắng',
      side: 'groom',
      status: 'no',
      household: 'Haus Süd',
      companions: 1,
    });
    expect(screen.getByText('Mẫu Ắng')).toBeTruthy();
  });

  it('zeigt Reisedaten beim Bearbeiten und löscht sie beim Ausschalten des Schalters', async () => {
    const created = await store.create(
      'guest',
      guest({ name: 'Gast Eins', fromGermany: true, arrival: '2027-06-10', departure: '2027-06-20', lodging: 'Saal Süd' }),
    );
    render(GuestsScreen);
    await fireEvent.click(screen.getByText('Gast Eins'));
    const form = within(sheet());
    expect((form.getByRole('switch', { name: 'Anreise aus Deutschland' }) as HTMLInputElement).checked).toBe(true);
    expect((form.getByLabelText('Ankunft') as HTMLInputElement).value).toBe('2027-06-10');
    expect((form.getByLabelText('Abreise') as HTMLInputElement).value).toBe('2027-06-20');
    expect((form.getByLabelText('Unterkunft') as HTMLInputElement).value).toBe('Saal Süd');

    await fireEvent.click(form.getByRole('switch', { name: 'Anreise aus Deutschland' }));
    expect(form.queryByLabelText('Ankunft')).toBeNull();
    await saveInSheet();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const stored = store.get('guest', created.id);
    expect(stored).toMatchObject({ fromGermany: false });
    expect(stored?.arrival).toBeUndefined();
    expect(stored?.departure).toBeUndefined();
    expect(stored?.lodging).toBeUndefined();
  });

  it('löscht sofort und holt den Gast mit „Rückgängig“ vollständig zurück', async () => {
    const created = await store.create('guest', guest({ name: 'Gast Eins', household: 'Haus Süd', companions: 2, diet: 'vegan' }));
    const confirm = vi.spyOn(window, 'confirm');
    render(GuestsScreen);
    await fireEvent.click(screen.getByText('Gast Eins'));
    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Löschen' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(confirm).not.toHaveBeenCalled();
    expect(store.list('guest')).toHaveLength(0);
    expect(screen.getByText('Noch keine Gäste')).toBeTruthy();

    await undo();
    await waitFor(() => expect(names()).toEqual(['Gast Eins']));
    expect(store.get('guest', created.id)).toMatchObject({ household: 'Haus Süd', companions: 2, diet: 'vegan' });
  });

  it('zeigt 300 Gäste als 300 Zeilen', async () => {
    const records = Array.from({ length: 300 }, (_, i) => guest({ name: `Gast ${String(i + 1).padStart(3, '0')}` }));
    for (const record of records) await store.create('guest', record);
    render(GuestsScreen);
    expect(screen.getAllByRole('listitem')).toHaveLength(300);
    expect(screen.getByText('300 Einträge')).toBeTruthy();
    await search('gast 150');
    expect(names()).toEqual(['Gast 150']);
  }, 30_000);
});

describe('Gäste: Angaben im Formular', () => {
  it('speichert Telefon, Ernährung und Einladung und leert sie für den nächsten Gast', async () => {
    render(GuestsScreen);
    await openNew();
    const form = within(sheet());
    const field = (label: string) => form.getByLabelText(label) as HTMLInputElement;
    expect(field('Telefon').type).toBe('tel');
    await fireEvent.input(field('Name'), { target: { value: 'Gast Eins' } });
    await fireEvent.input(field('Telefon'), { target: { value: ' 000 111 ' } });
    await fireEvent.input(field('Ernährung'), { target: { value: 'kein Koriander' } });
    await fireEvent.click(form.getByRole('switch', { name: 'Einladung verschickt' }));
    await saveInSheet();
    await waitFor(() => expect(store.list('guest')).toHaveLength(1));
    expect(store.list('guest')[0]).toMatchObject({ phone: '000 111', diet: 'kein Koriander', invited: clock.today });
    expect(field('Telefon').value).toBe('');
    expect(field('Ernährung').value).toBe('');
    expect((form.getByRole('switch', { name: 'Einladung verschickt' }) as HTMLInputElement).checked).toBe(false);
  });

  it('setzt die Ernährung über Vorschläge', async () => {
    render(GuestsScreen);
    await openNew();
    const form = within(sheet());
    const field = form.getByLabelText('Ernährung') as HTMLInputElement;
    const vegan = form.getByRole('button', { name: 'vegan' });
    await fireEvent.click(form.getByRole('button', { name: 'vegetarisch' }));
    expect(field.value).toBe('vegetarisch');
    await fireEvent.click(vegan);
    expect(field.value).toBe('vegan');
    expect(vegan.getAttribute('aria-pressed')).toBe('true');
    await fireEvent.click(form.getByRole('button', { name: 'Allergie …' }));
    expect(field.value).toBe('vegan, Allergie gegen ');
    expect(document.activeElement).toBe(field);
    await fireEvent.click(vegan);
    expect(field.value).toBe('Allergie gegen');
  });

  it('findet über das Suchfeld die Ernährung, wie sie in der Zeile steht', async () => {
    await store.create('guest', guest({ name: 'Gast Eins', diet: 'vegetarisch' }));
    await store.create('guest', guest({ name: 'Gast Zwei' }));
    applyLocale('vi');
    render(GuestsScreen);
    expect(subtitleOf('Gast Eins')).toBe('ăn chay');
    await fireEvent.input(screen.getByRole('searchbox'), { target: { value: 'ăn chay' } });
    await waitFor(() => expect(names()).toEqual(['Gast Eins']));
  });

  it('zeigt einen Vorschlag aus der anderen Sprache in der eigenen und schreibt ihn nur bei Änderung um', async () => {
    const created = await store.create('guest', guest({ name: 'Gast Eins', diet: 'ăn chay' }));
    render(GuestsScreen);
    expect(subtitleOf('Gast Eins')).toBe('vegetarisch');
    await fireEvent.click(screen.getByText('Gast Eins'));
    let form = within(sheet());
    expect((form.getByLabelText('Ernährung') as HTMLInputElement).value).toBe('vegetarisch');
    expect(form.getByRole('button', { name: 'vegetarisch' }).getAttribute('aria-pressed')).toBe('true');
    await fireEvent.input(form.getByLabelText('Name'), { target: { value: 'Mẫu Ắng' } });
    await saveInSheet();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(store.get('guest', created.id)).toMatchObject({ name: 'Mẫu Ắng', diet: 'ăn chay' });

    await fireEvent.click(screen.getByText('Mẫu Ắng'));
    form = within(sheet());
    await fireEvent.click(form.getByRole('button', { name: 'vegan' }));
    await saveInSheet();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(store.get('guest', created.id)?.diet).toBe('vegan');
  });

  it('fragt erst mit Begleitung und Ernährung, für wie viele Personen die Angabe gilt', async () => {
    render(GuestsScreen);
    await openNew();
    const form = within(sheet());
    const count = () => form.queryByRole('group', { name: 'Gilt für so viele Personen' });
    const companions = within(form.getByRole('group', { name: 'Begleitpersonen' }));
    await fireEvent.input(form.getByLabelText('Name'), { target: { value: 'Gast Eins' } });
    await fireEvent.input(form.getByLabelText('Ernährung'), { target: { value: 'vegan' } });
    expect(count()).toBeNull();
    for (let i = 0; i < 2; i += 1) await fireEvent.click(companions.getByRole('button', { name: 'Mehr' }));
    const stepper = within(count()!);
    expect(count()!.querySelector('output')?.textContent).toBe('1');
    for (let i = 0; i < 5; i += 1) await fireEvent.click(stepper.getByRole('button', { name: 'Mehr' }));
    // Höchstens der Gast und seine Begleitung.
    expect(count()!.querySelector('output')?.textContent).toBe('3');
    await saveInSheet();
    await waitFor(() => expect(store.list('guest')).toHaveLength(1));
    expect(store.list('guest')[0]).toMatchObject({ companions: 2, diet: 'vegan', dietCount: 3 });

    // Für den nächsten Gast beginnt die Zahl wieder bei einer Person.
    await fireEvent.input(form.getByLabelText('Name'), { target: { value: 'Gast Zwei' } });
    await fireEvent.input(form.getByLabelText('Ernährung'), { target: { value: 'vegan' } });
    await fireEvent.click(companions.getByRole('button', { name: 'Mehr' }));
    expect(count()!.querySelector('output')?.textContent).toBe('1');
    await saveInSheet();
    await waitFor(() => expect(store.list('guest')).toHaveLength(2));
    expect(store.list('guest').find((entry) => entry.name === 'Gast Zwei')?.dietCount).toBeUndefined();
  });

  it('kürzt die Zahl mit der Begleitung und verwirft sie ohne Ernährung', async () => {
    const created = await store.create('guest', guest({ name: 'Gast Eins', companions: 3, diet: 'vegan', dietCount: 4 }));
    render(GuestsScreen);
    const edit = async () => {
      await fireEvent.click(screen.getByText('Gast Eins'));
      return within(sheet());
    };
    const save = async () => {
      await saveInSheet();
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    };
    let form = await edit();
    const fewer = within(form.getByRole('group', { name: 'Begleitpersonen' })).getByRole('button', { name: 'Weniger' });
    await fireEvent.click(fewer);
    await fireEvent.click(fewer);
    await save();
    expect(store.get('guest', created.id)).toMatchObject({ companions: 1, dietCount: 2 });

    form = await edit();
    await fireEvent.input(form.getByLabelText('Ernährung'), { target: { value: '' } });
    await save();
    expect(store.get('guest', created.id)?.dietCount).toBeUndefined();
  });

  it('nimmt den Tag der Einladung beim Ausschalten wieder heraus', async () => {
    const created = await store.create('guest', guest({ name: 'Gast Eins', invited: '2027-12-15' }));
    render(GuestsScreen);
    await fireEvent.click(screen.getByText('Gast Eins'));
    expect(within(sheet()).getByText('eingeladen am 15. Dezember 2027')).toBeTruthy();
    await fireEvent.click(within(sheet()).getByRole('switch', { name: 'Einladung verschickt' }));
    await saveInSheet();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(store.get('guest', created.id)?.invited).toBeUndefined();
  });

  it('bietet Anruf und Zalo nur mit Nummer an und nennt den Tisch', async () => {
    const table = await store.create('table', { name: 'Tisch Lotus', seats: 10, order: 1 });
    const created = await store.create('guest', guest({ name: 'Gast Eins' }));
    await store.create('seat', { guestId: created.id, tableId: table.id }, seatId(created.id));
    render(GuestsScreen);
    await fireEvent.click(screen.getByText('Gast Eins'));
    const form = within(sheet());
    expect(form.getByText('Tisch: Tisch Lotus')).toBeTruthy();
    expect(form.queryByRole('link')).toBeNull();
    await fireEvent.input(form.getByLabelText('Telefon'), { target: { value: '+00 000 111 222' } });
    expect(form.getByRole('link', { name: 'Anrufen' }).getAttribute('href')).toBe('tel:+00000111222');
    expect(form.getByRole('link', { name: 'Zalo' }).getAttribute('href')).toBe('https://zalo.me/00000111222');
  });

  it('öffnet die Einladung des Gasts und sichert vorher, was im Formular steht', async () => {
    const created = await store.create('guest', guest({ name: 'Gast Eins' }));
    render(GuestsScreen);
    await fireEvent.click(screen.getByText('Gast Eins'));
    await fireEvent.input(within(sheet()).getByLabelText('Name'), { target: { value: 'Mẫu Ắng' } });
    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Einladung erstellen' }));
    await waitFor(() => expect(currentPage()).toMatchObject({ name: 'cards', params: { guest: created.id } }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(store.get('guest', created.id)?.name).toBe('Mẫu Ắng');
  });
});

describe('Gäste: mehrere einfügen', () => {
  async function paste(text: string): Promise<void> {
    await fireEvent.click(screen.getByRole('button', { name: 'Mehrere einfügen' }));
    await fireEvent.input(within(sheet()).getByLabelText('Namen, einer je Zeile'), { target: { value: text } });
  }

  it('zeigt eine Vorschau, legt nur neue Gäste an und nimmt genau diese zurück', async () => {
    const known = await store.create('guest', guest({ name: 'Gast Eins', side: 'bride' }));
    render(GuestsScreen);
    await paste('1. Gast Eins\n2. Gast Zwei +2\n\n- Mẫu Ắng\tHaus Nord');
    const form = within(sheet());
    const preview = form.getAllByRole('listitem').map((entry) => entry.textContent?.replace(/\s+/g, ' ').trim());
    expect(preview).toHaveLength(3);
    expect(preview[0]).toContain('schon vorhanden');
    expect(preview[1]).toContain('+2 Begleitpersonen');
    expect(preview[2]).toContain('Haus Nord');

    await fireEvent.click(form.getByRole('radio', { name: 'Bräutigam' }));
    await fireEvent.input(form.getByLabelText('Haushalt'), { target: { value: 'Haus Süd' } });
    await fireEvent.click(form.getByRole('switch', { name: 'Anreise aus Deutschland' }));
    await fireEvent.click(form.getByRole('button', { name: '2 Gäste anlegen' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    const byName = (name: string) => store.list('guest').find((entry) => entry.name === name);
    expect(store.list('guest')).toHaveLength(3);
    expect(byName('Gast Zwei')).toMatchObject({
      side: 'groom',
      household: 'Haus Süd',
      status: 'open',
      companions: 2,
      fromGermany: true,
    });
    // Ein Haushalt in der Zeile geht dem gemeinsamen vor.
    expect(byName('Mẫu Ắng')).toMatchObject({ household: 'Haus Nord', companions: 0 });
    expect(byName('Gast Eins')).toMatchObject({ side: 'bride', household: '' });
    // Neue Gäste warten wie jede Eingabe auf den Abgleich.
    expect(store.isPending(byName('Gast Zwei')!.id)).toBe(true);

    expect(toast.current?.text).toBe('2 Gäste angelegt');
    await undo();
    await waitFor(() => expect(store.list('guest').map((entry) => entry.id)).toEqual([known.id]));
  });

  it('nennt über der Vorschau neben den Einträgen die Personen', async () => {
    render(GuestsScreen);
    await paste('Bên nội:\nFamilie Gast (4)\nCô Mẫu Ắng + chồng\nGast Eins');
    expect(within(sheet()).getByRole('heading', { name: '3 Einträge · 7 Personen' })).toBeTruthy();
    await fireEvent.click(within(sheet()).getByRole('button', { name: '3 Gäste anlegen' }));
    await waitFor(() => expect(store.list('guest').map((entry) => entry.companions).sort()).toEqual([0, 1, 3]));
  });

  it('erkennt Telefonnummern und Kinder, zeigt sie in der Vorschau und speichert sie', async () => {
    render(GuestsScreen);
    await paste('Gast Eins 0900 000 000\nGast Zwei + 2 Kinder\nGast Drei\t+00 900 000 001\tHaus Nord\nMẫu Ắng + chồng + 2 con');
    const preview = within(sheet())
      .getAllByRole('listitem')
      .map((entry) => entry.textContent?.replace(/\s+/g, ' ').trim());
    expect(preview[0]).toContain('0900 000 000');
    expect(preview[1]).toContain('+2 Begleitpersonen');
    expect(within(sheet()).getByRole('heading', { name: '4 Einträge · 9 Personen' })).toBeTruthy();
    await fireEvent.click(within(sheet()).getByRole('button', { name: '4 Gäste anlegen' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    const byName = (name: string) => store.list('guest').find((entry) => entry.name === name);
    expect(byName('Gast Eins')).toMatchObject({ phone: '0900 000 000', companions: 0, household: '' });
    expect(byName('Gast Zwei')).toMatchObject({ companions: 2 });
    expect(byName('Gast Zwei')?.phone).toBeUndefined();
    expect(byName('Gast Drei')).toMatchObject({ phone: '+00 900 000 001', household: 'Haus Nord' });
    expect(byName('Mẫu Ắng')).toMatchObject({ companions: 3 });
  });

  it('legt nichts an, wenn alle schon in der Liste stehen', async () => {
    await store.create('guest', guest({ name: 'Gast Eins' }));
    render(GuestsScreen);
    await paste('gast eins');
    expect((within(sheet()).getByRole('button', { name: '0 Gäste anlegen' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('steht auch im leeren Zustand bereit', async () => {
    render(GuestsScreen);
    await paste('Gast Eins');
    await fireEvent.click(within(sheet()).getByRole('button', { name: '1 Gast anlegen' }));
    await waitFor(() => expect(names()).toEqual(['Gast Eins']));
  });
});

describe('Gäste: Wege und Sprache', () => {
  it('führt zu Tischplan, Geschenken, Anreise und Einladungen, auch ohne Gäste', async () => {
    render(GuestsScreen);
    for (const [label, page] of [
      ['Tischplan', 'seating'],
      ['Geschenke', 'gifts'],
      ['Anreise', 'travel'],
      ['Einladungen', 'cards'],
    ] as const) {
      await fireEvent.click(screen.getByRole('button', { name: label }));
      expect(currentPage()?.name).toBe(page);
      resetNav();
    }
  });

  it('bietet die Schätzung schon ohne Gäste an und nennt danach, wie viele eingetragen sind', async () => {
    render(GuestsScreen);
    await fireEvent.click(screen.getByRole('button', { name: 'Gästezahl schätzen' }));
    await fireEvent.input(within(sheet()).getByLabelText('Gäste ungefähr'), { target: { value: '150' } });
    await saveInSheet();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('button', { name: '0 von etwa 150 eingetragen' })).toBeTruthy();
    await store.create('guest', guest({ companions: 63 }));
    await waitFor(() => expect(screen.getByRole('button', { name: '64 von etwa 150 eingetragen' })).toBeTruthy());
    // Die große Zahl im Kopf ist die, mit der geplant wird: 64 eingetragen und 86, die noch fehlen.
    expect(document.querySelector('.expected .number')?.textContent).toBe('150');

    await fireEvent.click(screen.getByRole('button', { name: '64 von etwa 150 eingetragen' }));
    await fireEvent.click(within(sheet()).getByRole('switch', { name: 'Unsere Gästeliste ist vollständig' }));
    await saveInSheet();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Liste vollständig' })).toBeTruthy());
    expect(document.querySelector('.expected .number')?.textContent).toBe('64');
  });

  it('zeigt die Texte auf Vietnamesisch', async () => {
    await store.create('guest', guest({ name: 'Mẫu Ắng', status: 'yes', household: 'Nhà Mẫu' }));
    applyLocale('vi');
    render(GuestsScreen);
    expect(screen.getByText('1 sẽ đến')).toBeTruthy();
    expect(screen.getByText('0 chưa trả lời')).toBeTruthy();
    expect(screen.getByText('0 không đến')).toBeTruthy();
    expect(screen.getByRole('radiogroup', { name: 'Cách sắp xếp' })).toBeTruthy();
  });
});
