import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { store } from '../../src/lib/db/store.svelte';
import { applyLocale } from '../../src/lib/i18n/index.svelte';
import { seatId } from '../../src/lib/model/ids';
import { currentPage, push } from '../../src/lib/ui/nav.svelte';
import { toast } from '../../src/lib/ui/toast.svelte';
import { MAX_LENGTH, type DataOf, type GuestRecord, type SeatRecord } from '../../src/lib/model/types';
import { seatGuest } from '../../src/screens/guests/seating/seat';
import SeatingPage from '../../src/screens/guests/seating/SeatingPage.svelte';

// Schriften lädt der nachgeladene Block über das Netz; das PDF selbst prüft tests/unit/pdf.test.ts.
const { pdfFile } = vi.hoisted(() => ({ pdfFile: vi.fn<(scope?: 'all' | 'seating') => Promise<File>>() }));
vi.mock('../../src/lib/pdf/pdf', () => ({ pdfFile }));

let n = 0;

beforeEach(async () => {
  n += 1;
  await store.init({ dbName: `seating-${n}` });
});

afterEach(() => {
  vi.restoreAllMocks();
  applyLocale('de');
  // jsdom kennt elementFromPoint nicht; einzelne Tests ersetzen es.
  delete (document as { elementFromPoint?: unknown }).elementFromPoint;
});

function guestData(data: Partial<DataOf<'guest'>>): DataOf<'guest'> {
  return {
    name: 'Gast Eins',
    side: 'both',
    household: '',
    status: 'yes',
    companions: 0,
    note: '',
    fromGermany: false,
    ...data,
  };
}

async function addGuest(data: Partial<DataOf<'guest'>>): Promise<GuestRecord> {
  return store.create('guest', guestData(data));
}

async function addTable(id: string, name: string, seats = 10, order = 1): Promise<void> {
  await store.create('table', { name, seats, order }, id);
}

async function seat(guestId: string, tableId: string | undefined): Promise<void> {
  await store.create('seat', { guestId, tableId }, seatId(guestId));
}

function sheet(): HTMLElement {
  return screen.getByRole('dialog');
}

function table(name: string): HTMLElement {
  return screen.getByRole('button', { name: new RegExp(`^${name}:`) });
}

function guestButton(name: string, scope: HTMLElement = document.body): HTMLElement {
  return within(scope).getByRole('button', { name: new RegExp(`^${name}\\b`) });
}

/** Der Abschnitt „Ohne Tisch“ bzw. die Gruppe eines Tisches in der Hauptansicht. */
function dropArea(id: string): HTMLElement {
  const area = document.querySelector<HTMLElement>(`section[data-drop-id="${id}"]`);
  if (!area) throw new Error(`kein Bereich ${id}`);
  return area;
}

function seats(): SeatRecord[] {
  return store.list('seat');
}

/** Der Kopfbereich als ein Text: „5 von 6 Personen haben einen Platz …“. */
function hero(): string {
  return document.querySelector('.hero')?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
}

/** Tippt „Rückgängig“ im Hinweis; ihn zeigt die App, nicht der Bildschirm. */
function undo(): void {
  expect(toast.current?.actionLabel).toBe('Rückgängig');
  toast.current!.action!();
}

/** Wer an welchem Tisch sitzt, ohne Zeitstempel; so vergleicht sich der Stand vor und nach dem Zurücknehmen. */
function seatState(): Record<string, unknown>[] {
  return seats()
    .map(({ updatedAt: _updatedAt, ...rest }) => ({ ...rest }))
    .sort((a, b) => a.id.localeCompare(b.id));
}

describe('Tischplan: Tische', () => {
  it('legt Tische an, ändert und löscht sie; der Name ist Pflicht', async () => {
    render(SeatingPage);
    expect(screen.getByText('Noch keine Tische')).toBeTruthy();
    expect(screen.getByText('Legt Tische an und setzt eure Gäste.')).toBeTruthy();

    await fireEvent.click(screen.getByRole('button', { name: 'Tisch hinzufügen' }));
    let form = within(sheet());
    expect(sheet().getAttribute('aria-label')).toBe('Neuer Tisch');
    const name = form.getByLabelText('Name des Tisches') as HTMLInputElement;
    expect(name.value).toBe('Tisch 1');
    expect(name.maxLength).toBe(MAX_LENGTH.name);
    const seatsGroup = form.getByRole('group', { name: 'Plätze' });
    expect(seatsGroup.querySelector('output')?.textContent).toBe('10');

    await fireEvent.input(name, { target: { value: '  ' } });
    expect((form.getByRole('button', { name: 'Speichern' }) as HTMLButtonElement).disabled).toBe(true);
    await fireEvent.input(name, { target: { value: 'Tisch Eins' } });
    await fireEvent.click(within(seatsGroup).getByRole('button', { name: 'Mehr' }));
    await fireEvent.click(within(seatsGroup).getByRole('button', { name: 'Mehr' }));
    await fireEvent.click(form.getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    expect(store.list('table')).toMatchObject([{ name: 'Tisch Eins', seats: 12, order: 1 }]);
    expect(screen.getByRole('button', { name: 'Tisch Eins: 0 von 12 Plätzen belegt' })).toBeTruthy();
    expect(table('Tisch Eins').textContent).toContain('0/12');

    // Der zweite Tisch kommt hinter den ersten und bekommt den nächsten Vorschlag.
    await fireEvent.click(screen.getByRole('button', { name: 'Tisch hinzufügen' }));
    expect((within(sheet()).getByLabelText('Name des Tisches') as HTMLInputElement).value).toBe('Tisch 2');
    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(store.list('table').map((entry) => [entry.name, entry.order]).sort()).toEqual([
      ['Tisch 2', 2],
      ['Tisch Eins', 1],
    ]);

    // Ändern über das Tisch-Sheet.
    await fireEvent.click(table('Tisch Eins'));
    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Tisch bearbeiten' }));
    form = within(sheet());
    expect(sheet().getAttribute('aria-label')).toBe('Tisch bearbeiten');
    await fireEvent.click(within(form.getByRole('group', { name: 'Plätze' })).getByRole('button', { name: 'Weniger' }));
    await fireEvent.input(form.getByLabelText('Name des Tisches'), { target: { value: 'Tisch Mẫu Ắng' } });
    await fireEvent.click(form.getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('button', { name: 'Tisch Mẫu Ắng: 0 von 11 Plätzen belegt' })).toBeTruthy();

    // Löschen geschieht sofort und lässt sich zurücknehmen.
    const guest = await addGuest({ name: 'Gast Eins' });
    const second = store.list('table').find((entry) => entry.name === 'Tisch 2')!;
    await seat(guest.id, second.id);
    await waitFor(() => expect(within(dropArea(second.id)).getByText('Gast Eins')).toBeTruthy());
    await fireEvent.click(table('Tisch 2'));
    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Tisch bearbeiten' }));
    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Löschen' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(store.list('table').map((entry) => entry.name)).toEqual(['Tisch Mẫu Ắng']);
    expect(screen.queryByRole('button', { name: /^Tisch 2:/ })).toBeNull();
    expect(within(dropArea('none')).getByText('Gast Eins')).toBeTruthy();

    undo();
    await waitFor(() => expect(table('Tisch 2')).toBeTruthy());
    expect(store.get('table', second.id)).toMatchObject({ name: 'Tisch 2', seats: 10, order: 2 });
    expect(within(dropArea(second.id)).getByText('Gast Eins')).toBeTruthy();
  });

  it('ändert beim Speichern nur die geänderten Felder und lässt eine Umbenennung des Partners stehen', async () => {
    await addTable('t1', 'Tisch Eins');
    render(SeatingPage);

    await fireEvent.click(table('Tisch Eins'));
    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Tisch bearbeiten' }));
    const current = store.get('table', 't1')!;
    await store.applyRemote([{ ...current, name: 'Tisch Mẫu', updatedAt: current.updatedAt + 10 }]);
    await fireEvent.click(
      within(within(sheet()).getByRole('group', { name: 'Plätze' })).getByRole('button', { name: 'Weniger' }),
    );
    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(store.get('table', 't1')).toMatchObject({ name: 'Tisch Mẫu', seats: 9 });
  });

  it('schreibt beim Speichern ohne Änderung nichts', async () => {
    await addTable('t1', 'Tisch Eins');
    const before = store.get('table', 't1')!;
    render(SeatingPage);

    await fireEvent.click(table('Tisch Eins'));
    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Tisch bearbeiten' }));
    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(store.get('table', 't1')).toEqual(before);
  });

  it('schlägt nach dem Löschen eines Tisches keinen Namen vor, der schon vergeben ist', async () => {
    await addTable('t1', 'Tisch 1', 10, 1);
    await addTable('t2', 'Tisch 2', 10, 2);
    await addTable('t3', 'Tisch 3', 10, 3);
    await store.remove('t2');
    render(SeatingPage);

    await fireEvent.click(screen.getByRole('button', { name: 'Tisch hinzufügen' }));
    const suggestion = (within(sheet()).getByLabelText('Name des Tisches') as HTMLInputElement).value;
    expect(suggestion).toMatch(/^Tisch \d+$/);
    expect(store.list('table').map((entry) => entry.name)).not.toContain(suggestion);
  });

  it('legt mehrere Tische auf einmal an, hinter den vorhandenen und mit freien Namen', async () => {
    await addTable('t1', 'Tisch 3', 8, 5);
    render(SeatingPage);

    await fireEvent.click(screen.getByRole('button', { name: 'Tisch hinzufügen' }));
    const more = (group: string) => within(within(sheet()).getByRole('group', { name: group })).getByRole('button', { name: 'Mehr' });
    await fireEvent.click(more('Anzahl der Tische'));
    await fireEvent.click(more('Anzahl der Tische'));
    await fireEvent.click(more('Plätze'));
    // Die Namen vergibt die App; ein einzelnes Namensfeld ergäbe keinen Sinn.
    expect(within(sheet()).queryByLabelText('Name des Tisches')).toBeNull();
    expect(within(sheet()).getByText('Sie heißen Tisch 2 bis Tisch 5.')).toBeTruthy();
    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    const created = store.list('table').filter((entry) => entry.id !== 't1').sort((a, b) => a.order - b.order);
    expect(created.map(({ name, seats: places, order }) => [name, places, order])).toEqual([
      ['Tisch 2', 11, 6],
      ['Tisch 4', 11, 7],
      ['Tisch 5', 11, 8],
    ]);
  });
});

describe('Tischplan: Belegung', () => {
  it('zählt die Begleitung mit, markiert Überbelegung mit Text und zeigt die nicht Zugeordneten', async () => {
    await addTable('t1', 'Tisch Eins', 4);
    await addTable('t2', 'Tisch Zwei', 10, 2);
    const a = await addGuest({ name: 'Gast Eins', companions: 2, side: 'bride' });
    const b = await addGuest({ name: 'Gast Zwei', companions: 1, side: 'groom' });
    await addGuest({ name: 'Gast Drei', status: 'open' });
    await addGuest({ name: 'Gast Abgesagt', status: 'no' });
    await seat(a.id, 't1');
    await seat(b.id, 't1');
    render(SeatingPage);

    expect(screen.getByRole('button', { name: 'Tisch Eins: 5 von 4 Plätzen belegt · +1 zu viel' })).toBeTruthy();
    expect(table('Tisch Eins').textContent).toContain('5/4');
    // Nicht nur Farbe: ein sichtbarer Text im Kreis.
    expect(within(table('Tisch Eins')).getByText('+1 zu viel')).toBeTruthy();
    expect(within(table('Tisch Zwei')).queryByText(/zu viel/)).toBeNull();
    // Der überbelegte Tisch nimmt dem anderen keine freien Plätze weg.
    expect(hero()).toBe('5 von 6 Personen haben einen Platz Noch 10 Plätze frei');

    const unassigned = dropArea('none');
    expect(within(unassigned).getByRole('heading', { name: 'Ohne Platz' })).toBeTruthy();
    expect(within(unassigned).getByText('1 Person')).toBeTruthy();
    expect(guestButton('Gast Drei', unassigned).textContent).toContain('Gemeinsam');
    // Die Gäste am Tisch stehen gruppiert unter dem Tisch, mit Seite und Begleitung.
    const group = dropArea('t1');
    expect(guestButton('Gast Eins', group).textContent).toContain('Braut');
    expect(guestButton('Gast Eins', group).textContent).toContain('+2 Begleitpersonen');
    expect(guestButton('Gast Zwei', group).textContent).toContain('Bräutigam');
    expect(group.textContent).toContain('+1 zu viel');
    // Jede Zeile hat einen Griff zum Ziehen.
    expect(group.querySelectorAll('[data-drag-handle]')).toHaveLength(2);
    // Legende mit Seitennamen.
    const legend = screen.getByRole('list', { name: 'Zeichen der Seiten' });
    expect(legend.textContent).toBe('BrautBräutigamGemeinsam');
    // Abgesagte Gäste brauchen keinen Platz und erscheinen nirgends.
    expect(screen.queryByText('Gast Abgesagt')).toBeNull();
  });

  it('zeigt die Gäste eines gelöschten Tisches ohne Tisch, ohne ihre Sitzplätze zu ändern', async () => {
    await addTable('t1', 'Tisch Eins');
    const a = await addGuest({ name: 'Gast Eins' });
    await seat(a.id, 't1');
    const before = store.peek(seatId(a.id));
    render(SeatingPage);
    expect(within(dropArea('t1')).getByText('Gast Eins')).toBeTruthy();

    await store.remove('t1');
    await waitFor(() => expect(screen.getByText('Noch keine Tische')).toBeTruthy());
    await addTable('t2', 'Tisch Zwei');
    await waitFor(() => expect(within(dropArea('none')).getByText('Gast Eins')).toBeTruthy());
    expect(store.peek(seatId(a.id))).toEqual(before);
  });

  it('zählt im Kopf und über „Ohne Platz“ Personen samt Begleitung', async () => {
    await addTable('t1', 'Tisch Eins', 10);
    await addGuest({ name: 'Gast Eins', companions: 2 });
    await addGuest({ name: 'Gast Zwei', companions: 0 });
    render(SeatingPage);

    expect(hero()).toBe('0 von 4 Personen haben einen Platz Noch 10 Plätze frei');
    expect(within(dropArea('none')).getByText('4 Personen')).toBeTruthy();
    expect(dropArea('none').querySelectorAll('[data-drag-id]')).toHaveLength(2);
  });

  it('nennt im Kopf, für wie viele Personen ein Stuhl fehlt', async () => {
    await addTable('t1', 'Tisch Eins', 4);
    await addGuest({ name: 'Gast Eins', companions: 4 });
    await addGuest({ name: 'Gast Zwei' });
    render(SeatingPage);
    expect(hero()).toBe('0 von 6 Personen haben einen Platz Noch 4 Plätze frei, für alle Gäste fehlen 2');
    expect(document.querySelector('.hero .free')?.classList.contains('short')).toBe(true);

    // Genau ein Stuhl zu wenig, und keiner mehr frei.
    await addTable('t2', 'Tisch Zwei', 1, 2);
    await seat(store.list('guest').find((entry) => entry.name === 'Gast Eins')!.id, 't1');
    await seat(store.list('guest').find((entry) => entry.name === 'Gast Zwei')!.id, 't2');
    await addGuest({ name: 'Gast Drei' });
    // Fünf Personen am Vierertisch: Auch wer dort zu viel sitzt, braucht einen Stuhl.
    await waitFor(() => expect(hero()).toContain('Alle Plätze sind belegt, für alle Gäste fehlen 2'));

    // Reichen die Stühle, bleibt es beim alten Satz.
    await addTable('t3', 'Tisch Drei', 4, 3);
    await waitFor(() => expect(hero()).toContain('Noch 4 Plätze frei'));
    expect(hero()).not.toContain('für alle Gäste');
    expect(document.querySelector('.hero .free')?.classList.contains('short')).toBe(false);
  });

  it('zählt Überbelegung als fehlende Stühle, auch wenn alle sitzen', async () => {
    await addTable('t1', 'Tisch Eins', 4);
    const a = await addGuest({ name: 'Gast Eins', companions: 4 });
    await seat(a.id, 't1');
    render(SeatingPage);
    expect(hero()).toBe('5 von 5 Personen haben einen Platz Alle Plätze sind belegt, für alle Gäste fehlt 1');
    expect(document.querySelector('.hero .free')?.classList.contains('short')).toBe(true);
  });

  it('rechnet Wartende, Überbelegung und freie Plätze zusammen', async () => {
    await addTable('t1', 'Tisch Eins', 4);
    await addTable('t2', 'Tisch Zwei', 4, 2);
    const a = await addGuest({ name: 'Gast Eins', companions: 5 });
    const b = await addGuest({ name: 'Gast Zwei', companions: 1 });
    await addGuest({ name: 'Gast Drei', companions: 2 });
    await seat(a.id, 't1');
    await seat(b.id, 't2');
    render(SeatingPage);
    // Elf Personen auf acht Stühlen.
    expect(hero()).toBe('8 von 11 Personen haben einen Platz Noch 2 Plätze frei, für alle Gäste fehlen 3');
  });

  it('dreht die Quadrate nicht mit dem Stuhl – gekippt wären sie das Zeichen für „Gemeinsam“', async () => {
    await addTable('t1', 'Tisch Eins', 8);
    const a = await addGuest({ name: 'Gast Eins', companions: 2, side: 'groom' });
    await seat(a.id, 't1');
    render(SeatingPage);
    const squares = [...table('Tisch Eins').querySelectorAll('.chair.groom rect')];
    expect(squares).toHaveLength(3);
    expect(squares.map((square) => square.getAttribute('transform'))).toEqual([null, null, null]);
  });

  it('`params.table` öffnet den Tisch gleich, aber nicht noch einmal bei der Rückkehr auf die Seite', async () => {
    const table = await store.create('table', { name: 'Tisch Eins', seats: 10, order: 1 });
    push('seating', { table: table.id });
    const first = render(SeatingPage, { params: currentPage()!.params });
    expect(within(screen.getByRole('dialog')).getByRole('heading', { name: 'Tisch Eins' })).toBeTruthy();
    first.unmount();
    render(SeatingPage, { params: currentPage()!.params });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('zeigt die Texte auf Vietnamesisch', async () => {
    await addTable('t1', 'Bàn Một', 2);
    const a = await addGuest({ name: 'Mẫu Ắng', companions: 2 });
    await addGuest({ name: 'Gast Zwei' });
    await seat(a.id, 't1');
    applyLocale('vi');
    render(SeatingPage);
    expect(hero()).toBe('3 trong số 4 người đã có chỗ Các bàn đã kín chỗ, còn thiếu 2 chỗ cho đủ khách');
    expect(within(dropArea('none')).getByRole('heading', { name: 'Chưa có chỗ' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Bàn Một: Đã xếp 3/2 chỗ · Quá 1 chỗ' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Thêm bàn' })).toBeTruthy();
  });
});

describe('Tischplan: Zuweisen per Tippen', () => {
  it('wählt einen Gast, zeigt die Anweisung und setzt ihn mit dem nächsten Tippen an den Tisch', async () => {
    await addTable('t1', 'Tisch Eins', 1);
    const a = await addGuest({ name: 'Gast Eins' });
    const b = await addGuest({ name: 'Gast Zwei' });
    await seat(b.id, 't1');
    render(SeatingPage);

    const row = guestButton('Gast Eins', dropArea('none'));
    await fireEvent.click(row);
    expect(row.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('status').textContent).toContain('Tisch antippen, um Gast Eins zu setzen');

    // Nochmals tippen hebt die Auswahl auf, „Abbrechen“ ebenso.
    await fireEvent.click(row);
    expect(row.getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByRole('status').textContent).not.toContain('Gast Eins');
    await fireEvent.click(row);
    await fireEvent.click(within(screen.getByRole('status')).getByRole('button', { name: 'Abbrechen' }));
    expect(row.getAttribute('aria-pressed')).toBe('false');

    // Setzen ist auch erlaubt, wenn es überbelegt – der Tisch zeigt es dann.
    await fireEvent.click(row);
    await fireEvent.click(table('Tisch Eins'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(store.get('seat', seatId(a.id))).toMatchObject({ guestId: a.id, tableId: 't1' });
    expect(seats()).toHaveLength(2);
    await waitFor(() => expect(within(dropArea('t1')).getByText('Gast Eins')).toBeTruthy());
    expect(within(dropArea('none')).getByText('Alle Gäste sind an einem Tisch.')).toBeTruthy();
    expect(within(table('Tisch Eins')).getByText('+1 zu viel')).toBeTruthy();
    expect(screen.getByRole('status').textContent).not.toContain('Gast Eins');
  });

  it('setzt im Tisch-Sheet um und entfernt; es bleibt ein Sitzplatz je Gast', async () => {
    await addTable('t1', 'Tisch Eins');
    await addTable('t2', 'Tisch Zwei', 10, 2);
    const a = await addGuest({ name: 'Gast Eins', companions: 1 });
    const b = await addGuest({ name: 'Gast Zwei' });
    await seat(a.id, 't1');
    await seat(b.id, 't1');
    render(SeatingPage);

    await fireEvent.click(table('Tisch Eins'));
    let detail = within(sheet());
    expect(sheet().getAttribute('aria-label')).toBe('Tisch Eins');
    expect(detail.getByText('3 von 10 Plätzen belegt')).toBeTruthy();
    expect(detail.getByText('Gast Eins')).toBeTruthy();
    expect(detail.getByText('+1 Begleitperson')).toBeTruthy();

    await fireEvent.click(detail.getByRole('button', { name: 'Gast Eins umsetzen' }));
    detail = within(sheet());
    expect(detail.getByText('Gast Eins umsetzen nach …')).toBeTruthy();
    // Der eigene Tisch steht nicht zur Wahl.
    expect(detail.queryByRole('button', { name: /^Tisch Eins/ })).toBeNull();
    await fireEvent.click(detail.getByRole('button', { name: /^Tisch Zwei/ }));
    expect(store.get('seat', seatId(a.id))?.tableId).toBe('t2');
    await waitFor(() => expect(within(sheet()).queryByText('Gast Eins')).toBeNull());
    expect(within(sheet()).getByText('1 von 10 Plätzen belegt')).toBeTruthy();

    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Gast Zwei vom Tisch entfernen' }));
    expect(store.get('seat', seatId(b.id))?.tableId).toBeUndefined();
    await waitFor(() => expect(within(sheet()).getByText('An diesem Tisch sitzt noch niemand.')).toBeTruthy());
    expect(seats().map((entry) => entry.id).sort()).toEqual([seatId(a.id), seatId(b.id)].sort());

    // „Ohne Tisch“ als Ziel beim Umsetzen.
    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Fertig' }));
    await fireEvent.click(table('Tisch Zwei'));
    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Gast Eins umsetzen' }));
    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Ohne Tisch' }));
    expect(store.get('seat', seatId(a.id))?.tableId).toBeUndefined();
    expect(seats()).toHaveLength(2);
  });

  it('setzt Wartende direkt aus dem Tisch-Sheet, es bleibt offen und der Fokus wandert weiter', async () => {
    await addTable('t1', 'Tisch Eins', 3);
    const a = await addGuest({ name: 'Gast Eins', companions: 1, household: 'Haus Süd', side: 'bride' });
    const b = await addGuest({ name: 'Gast Zwei' });
    render(SeatingPage);
    await fireEvent.click(table('Tisch Eins'));
    const waiting = () => within(within(sheet()).getByRole('heading', { name: 'Hierher setzen' }).closest('section')!);
    const first = waiting().getByRole('button', { name: /^Gast Eins/ });
    expect(first.querySelector('.subtitle')?.textContent).toBe('Braut\u00a0· Haus Süd');
    expect(first.textContent).toContain('+1 Begleitperson');
    // Bei wenigen Wartenden braucht es keine Suche.
    expect(within(sheet()).queryByRole('searchbox')).toBeNull();

    await fireEvent.click(first);
    expect(store.get('seat', seatId(a.id))).toMatchObject({ guestId: a.id, tableId: 't1' });
    await waitFor(() => expect(document.activeElement).toBe(waiting().getByRole('button', { name: /^Gast Zwei/ })));
    expect(within(sheet()).getByRole('status').textContent?.trim()).toBe('2 von 3 Plätzen belegt');

    await fireEvent.click(waiting().getByRole('button', { name: /^Gast Zwei/ }));
    expect(store.get('seat', seatId(b.id))?.tableId).toBe('t1');
    await waitFor(() => expect(within(sheet()).queryByRole('heading', { name: 'Hierher setzen' })).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(within(sheet()).getByRole('status')));
    expect(sheet().getAttribute('aria-label')).toBe('Tisch Eins');
  });

  it('sucht im Tisch-Sheet ohne Tonzeichen, sobald mehr als acht warten', async () => {
    await addTable('t1', 'Tisch Eins', 10);
    for (let i = 1; i <= 8; i += 1) await addGuest({ name: `Gast Nr ${i}` });
    await addGuest({ name: 'Mẫu Ắng' });
    render(SeatingPage);
    await fireEvent.click(table('Tisch Eins'));
    const search = within(sheet()).getByRole('searchbox', { name: 'Gäste suchen' });
    const offered = () => within(sheet()).queryAllByRole('listitem').map((row) => row.querySelector('.title')?.textContent);
    await fireEvent.input(search, { target: { value: 'niemand' } });
    expect(offered()).toEqual([]);
    expect(within(sheet()).getByText('Keine Treffer')).toBeTruthy();
    await fireEvent.input(search, { target: { value: 'mau ang' } });
    expect(offered()).toEqual(['Mẫu Ắng']);

    await fireEvent.click(within(sheet()).getByRole('button', { name: /^Mẫu Ắng/ }));
    // Acht warten noch: Das Suchfeld geht, und nichts bleibt unsichtbar gefiltert.
    await waitFor(() => expect(within(sheet()).queryByRole('searchbox')).toBeNull());
    const section = within(sheet()).getByRole('heading', { name: 'Hierher setzen' }).closest('section')!;
    expect(within(section).getAllByRole('listitem')).toHaveLength(8);
  });

  it('hebt die Auswahl auf, wenn der gewählte Gast inzwischen abgesagt hat, und schreibt keinen Sitzplatz', async () => {
    await addTable('t1', 'Tisch Eins');
    const a = await addGuest({ name: 'Gast Eins' });
    render(SeatingPage);

    await fireEvent.click(guestButton('Gast Eins', dropArea('none')));
    expect(screen.getByRole('status').textContent).toContain('Tisch antippen, um Gast Eins zu setzen');
    // Auf dem anderen Gerät sagt der Gast ab.
    await store.update('guest', a.id, { status: 'no' });
    await waitFor(() => expect(screen.getByRole('status').textContent).not.toContain('Gast Eins'));
    expect(screen.queryByText('Gast Eins')).toBeNull();

    // Das nächste Tippen auf den Tisch öffnet wieder die Tisch-Details.
    await fireEvent.click(table('Tisch Eins'));
    expect(sheet().getAttribute('aria-label')).toBe('Tisch Eins');
    expect(seats()).toEqual([]);
  });

  it('zwei Geräte setzen denselben Gast um: es bleibt genau ein Sitzplatz, der spätere gewinnt', async () => {
    await addTable('t1', 'Tisch Eins');
    await addTable('t2', 'Tisch Zwei', 10, 2);
    const a = await addGuest({ name: 'Gast Eins' });
    render(SeatingPage);

    // Dieses Gerät setzt den Gast per Tippen an Tisch Eins.
    await fireEvent.click(guestButton('Gast Eins', dropArea('none')));
    await fireEvent.click(table('Tisch Eins'));
    expect(seats()).toEqual([expect.objectContaining({ id: seatId(a.id), guestId: a.id, tableId: 't1' })]);
    const local = seats()[0]!;

    // Das andere Gerät hat denselben Gast etwas später an Tisch Zwei gesetzt – unter derselben Kennung.
    await store.applyRemote([{ ...local, tableId: 't2', updatedAt: local.updatedAt + 5 }]);
    expect(seats()).toHaveLength(1);
    await waitFor(() => expect(within(dropArea('t2')).getByText('Gast Eins')).toBeTruthy());
    expect(document.querySelector('section[data-drop-id="t1"]')).toBeNull();

    // Wieder hier umgesetzt: Es bleibt derselbe eine Datensatz.
    await fireEvent.click(table('Tisch Zwei'));
    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Gast Eins umsetzen' }));
    await fireEvent.click(within(sheet()).getByRole('button', { name: /^Tisch Eins/ }));
    expect(seats()).toEqual([expect.objectContaining({ id: seatId(a.id), tableId: 't1' })]);
  });
});

describe('Tischplan: Sitzplatz ändern', () => {
  it('ändert einen vorhandenen Sitzplatz und lässt unbekannte Felder stehen, auch bei „ohne Tisch“', async () => {
    await addTable('t1', 'Tisch Eins');
    await addTable('t2', 'Tisch Zwei', 10, 2);
    const a = await addGuest({ name: 'Gast Eins' });
    await store.create('seat', { guestId: a.id, tableId: 't1', fromNewerApp: 'bleibt' } as DataOf<'seat'>, seatId(a.id));

    seatGuest(a.id, 't2');
    await waitFor(() => expect(store.get('seat', seatId(a.id))?.tableId).toBe('t2'));
    expect(store.get('seat', seatId(a.id))).toMatchObject({ fromNewerApp: 'bleibt' });

    seatGuest(a.id, undefined);
    await waitFor(() => expect(store.get('seat', seatId(a.id))?.tableId).toBeUndefined());
    expect(store.get('seat', seatId(a.id))).toMatchObject({ guestId: a.id, fromNewerApp: 'bleibt' });
    expect(seats()).toHaveLength(1);
  });
});

describe('Tischplan: Ziehen', () => {
  function pointer(type: string, target: Element, x = 10, y = 10): void {
    target.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        pointerId: 7,
        pointerType: 'touch',
        isPrimary: true,
        button: type === 'pointermove' ? -1 : 0,
        clientX: x,
        clientY: y,
      }),
    );
  }

  function pointAt(target: () => Element | null): void {
    Object.defineProperty(document, 'elementFromPoint', { value: () => target(), configurable: true });
  }

  function handleOf(name: string): Element {
    return guestButton(name).closest('[data-drag-id]')!.querySelector('[data-drag-handle]')!;
  }

  it('setzt per Ziehen an einen Tisch, von Tisch zu Tisch und zurück auf „Ohne Tisch“', async () => {
    await addTable('t1', 'Tisch Eins');
    await addTable('t2', 'Tisch Zwei', 10, 2);
    const a = await addGuest({ name: 'Gast Eins' });
    const { container } = render(SeatingPage);
    const root = container.querySelector('[data-drag-state]')!;

    let over: Element | null = null;
    pointAt(() => over);
    pointer('pointerdown', handleOf('Gast Eins'));
    await waitFor(() => expect(root.getAttribute('data-drag-state')).toBe('dragging'));
    expect(document.querySelector('.drag-chip')?.textContent).toBe('Gast Eins');
    over = table('Tisch Eins');
    pointer('pointermove', handleOf('Gast Eins'), 50, 50);
    pointer('pointerup', handleOf('Gast Eins'), 50, 50);
    expect(store.get('seat', seatId(a.id))?.tableId).toBe('t1');
    expect(document.querySelector('.drag-chip')).toBeNull();
    await waitFor(() => expect(root.getAttribute('data-drag-state')).toBe('idle'));
    await waitFor(() => expect(within(dropArea('t1')).getByText('Gast Eins')).toBeTruthy());

    pointer('pointerdown', handleOf('Gast Eins'));
    over = table('Tisch Zwei');
    pointer('pointerup', handleOf('Gast Eins'), 60, 60);
    expect(store.get('seat', seatId(a.id))?.tableId).toBe('t2');
    await waitFor(() => expect(within(dropArea('t2')).getByText('Gast Eins')).toBeTruthy());

    pointer('pointerdown', handleOf('Gast Eins'));
    over = dropArea('none').querySelector('h2');
    pointer('pointerup', handleOf('Gast Eins'), 70, 70);
    expect(store.get('seat', seatId(a.id))?.tableId).toBeUndefined();
    expect(seats()).toHaveLength(1);
  });

  it('bricht bei pointercancel und beim Verlassen der App ab, und Loslassen neben einem Ziel schreibt nichts', async () => {
    await addTable('t1', 'Tisch Eins');
    const a = await addGuest({ name: 'Gast Eins' });
    const { container } = render(SeatingPage);
    const root = container.querySelector('[data-drag-state]')!;
    pointAt(() => table('Tisch Eins'));

    pointer('pointerdown', handleOf('Gast Eins'));
    pointer('pointercancel', handleOf('Gast Eins'));
    await waitFor(() => expect(root.getAttribute('data-drag-state')).toBe('idle'));

    pointer('pointerdown', handleOf('Gast Eins'));
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    delete (document as { hidden?: boolean }).hidden;
    await waitFor(() => expect(root.getAttribute('data-drag-state')).toBe('idle'));
    expect(document.querySelector('.drag-chip')).toBeNull();

    pointAt(() => document.body);
    pointer('pointerdown', handleOf('Gast Eins'));
    pointer('pointerup', handleOf('Gast Eins'));
    expect(store.get('seat', seatId(a.id))).toBeUndefined();
    // Das Loslassen löst kein Tippen aus: Die Zeile wird nicht gewählt.
    await fireEvent.click(guestButton('Gast Eins'));
    expect(guestButton('Gast Eins').getAttribute('aria-pressed')).toBe('false');
  });

  it('behandelt das Ablegen auf dem Ursprung als Abbruch, auch wenn der Partner den Gast währenddessen umgesetzt hat', async () => {
    await addTable('t1', 'Tisch Eins');
    await addTable('t2', 'Tisch Zwei', 10, 2);
    const a = await addGuest({ name: 'Gast Eins' });
    await seat(a.id, 't1');
    const { container } = render(SeatingPage);
    const root = container.querySelector('[data-drag-state]')!;
    const origin = dropArea('t1');
    pointAt(() => origin);

    // Nur angetippt: Der Griff wird auf dem Ursprung losgelassen.
    const before = store.get('seat', seatId(a.id));
    pointer('pointerdown', handleOf('Gast Eins'));
    pointer('pointerup', handleOf('Gast Eins'));
    await waitFor(() => expect(root.getAttribute('data-drag-state')).toBe('idle'));
    expect(store.get('seat', seatId(a.id))).toEqual(before);

    // Der Partner setzt den Gast während des Ziehens an Tisch Zwei; das Zurücklegen schreibt nichts.
    pointer('pointerdown', handleOf('Gast Eins'));
    await waitFor(() => expect(root.getAttribute('data-drag-state')).toBe('dragging'));
    const current = store.get('seat', seatId(a.id))!;
    await store.applyRemote([{ ...current, tableId: 't2', updatedAt: current.updatedAt + 10 }]);
    pointer('pointerup', handleOf('Gast Eins'));
    await waitFor(() => expect(root.getAttribute('data-drag-state')).toBe('idle'));
    expect(store.get('seat', seatId(a.id))).toMatchObject({ tableId: 't2', updatedAt: current.updatedAt + 10 });
  });

  it('legt nichts ab, wenn der Tisch während des Ziehens auf dem anderen Gerät gelöscht wurde', async () => {
    await addTable('t1', 'Tisch Eins');
    await addTable('t2', 'Tisch Zwei', 10, 2);
    const a = await addGuest({ name: 'Gast Eins' });
    const { container } = render(SeatingPage);
    const root = container.querySelector('[data-drag-state]')!;

    pointer('pointerdown', handleOf('Gast Eins'));
    await waitFor(() => expect(root.getAttribute('data-drag-state')).toBe('dragging'));
    await store.remove('t1');
    // Die Ansicht zeigt weiter den Stand vom Beginn (V24); der Finger landet auf dem gelöschten Tisch.
    const target = table('Tisch Eins');
    pointAt(() => target);
    pointer('pointermove', handleOf('Gast Eins'), 30, 30);
    pointer('pointerup', handleOf('Gast Eins'), 30, 30);

    expect(seats()).toEqual([]);
    await waitFor(() => expect(root.getAttribute('data-drag-state')).toBe('idle'));
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Tisch Eins:/ })).toBeNull());
    expect(within(dropArea('none')).getByText('Gast Eins')).toBeTruthy();
    expect(store.get('seat', seatId(a.id))).toBeUndefined();
  });

  it('zeigt während des Ziehens den Stand vom Beginn und übernimmt eingehende Änderungen nach dem Loslassen (V24)', async () => {
    await addTable('t1', 'Tisch Eins');
    await addTable('t2', 'Tisch Zwei', 10, 2);
    const a = await addGuest({ name: 'Gast Eins' });
    const b = await addGuest({ name: 'Gast Zwei' });
    render(SeatingPage);
    pointAt(() => table('Tisch Eins'));

    pointer('pointerdown', handleOf('Gast Eins'));
    // Das andere Gerät setzt beide Gäste an Tisch Zwei, während hier gezogen wird.
    const remote = (guestId: string): SeatRecord => ({
      id: seatId(guestId),
      type: 'seat',
      updatedAt: Date.now() - 1000,
      deleted: false,
      guestId,
      tableId: 't2',
    });
    await store.applyRemote([remote(a.id), remote(b.id)]);
    await Promise.resolve();
    expect(within(dropArea('none')).getByText('Gast Eins')).toBeTruthy();
    expect(within(dropArea('none')).getByText('Gast Zwei')).toBeTruthy();
    expect(document.querySelector('section[data-drop-id="t2"]')).toBeNull();

    pointer('pointerup', handleOf('Gast Eins'), 40, 40);
    // Das Ablegen ist die spätere Änderung; der andere Gast erscheint jetzt an Tisch Zwei.
    expect(store.get('seat', seatId(a.id))?.tableId).toBe('t1');
    await waitFor(() => expect(within(dropArea('t2')).getByText('Gast Zwei')).toBeTruthy());
    expect(within(dropArea('t1')).getByText('Gast Eins')).toBeTruthy();
  });
});

describe('Tischplan: Sitzvorschlag', () => {
  async function openSuggestion(): Promise<ReturnType<typeof within>> {
    await fireEvent.click(screen.getByRole('button', { name: 'Sitzplan vorschlagen' }));
    return within(sheet());
  }

  /** Vorschau als Zeilen: Tisch, neue Gäste, Belegung danach. */
  function preview(): (string | undefined)[][] {
    return within(sheet())
      .queryAllByRole('listitem')
      .map((row) => [
        row.querySelector('.title')?.textContent ?? undefined,
        row.querySelector('.subtitle')?.textContent?.trim(),
        row.querySelector('.occupancy [aria-hidden]')?.textContent ?? undefined,
      ]);
  }

  it('zeigt die Vorschau, legt fehlende Tische mit an und nimmt alles wieder zurück', async () => {
    await addTable('t1', 'Tisch 1', 4);
    const seated = await addGuest({ name: 'Gast Gesetzt' });
    const family = await addGuest({ name: 'Gast Eins', household: 'Haus Eins', companions: 1 });
    const cousin = await addGuest({ name: 'Gast Zwei', household: 'Haus Eins' });
    const group = await addGuest({ name: 'Gast Drei', companions: 7 });
    await seat(seated.id, 't1');
    // Saß schon einmal irgendwo: Der Datensatz besteht, ohne Tisch und mit einem Feld einer neueren App.
    await store.create('seat', { guestId: family.id, fromNewerApp: 'bleibt' } as DataOf<'seat'>, seatId(family.id));
    const before = seatState();
    render(SeatingPage);

    const form = await openSuggestion();
    expect(form.getByText('Für 8 Personen fehlen noch Plätze.')).toBeTruthy();
    expect((form.getByRole('switch', { name: '1 Tisch anlegen' }) as HTMLInputElement).checked).toBe(true);
    expect(preview()).toEqual([
      ['Tisch 1', 'Gast Eins (+1), Gast Zwei', '4/4'],
      ['Tisch 2', 'Gast Drei (+7)', '8/10'],
    ]);
    // Bis zum Übernehmen ist nichts geschrieben.
    expect(store.list('table')).toHaveLength(1);
    expect(seatState()).toEqual(before);

    await fireEvent.click(form.getByRole('button', { name: 'Übernehmen' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const added = store.list('table').find((entry) => entry.id !== 't1')!;
    expect(added).toMatchObject({ name: 'Tisch 2', seats: 10, order: 2 });
    expect(store.get('seat', seatId(seated.id))?.tableId).toBe('t1');
    expect(store.get('seat', seatId(family.id))).toMatchObject({ tableId: 't1', fromNewerApp: 'bleibt' });
    expect(store.get('seat', seatId(cousin.id))?.tableId).toBe('t1');
    expect(store.get('seat', seatId(group.id))?.tableId).toBe(added.id);
    expect(toast.current?.text).toBe('11 Personen haben jetzt einen Platz.');
    await waitFor(() => expect(hero()).toContain('12 von 12 Personen'));
    // Alle sitzen: Es gibt nichts mehr vorzuschlagen.
    expect(screen.queryByRole('button', { name: 'Sitzplan vorschlagen' })).toBeNull();

    undo();
    await waitFor(() => expect(store.list('table').map((entry) => entry.id)).toEqual(['t1']));
    expect(seatState()).toEqual(before.map((entry) => ({ ...entry, ...(entry.id === seatId(family.id) && { tableId: undefined }) })));
    await waitFor(() => expect(hero()).toContain('1 von 12 Personen'));
  });

  it('nutzt ohne neue Tische nur die vorhandenen und nennt, wer ohne Platz bleibt', async () => {
    await addTable('t1', 'Tisch 1', 4);
    await addGuest({ name: 'Gast Eins' });
    await addGuest({ name: 'Gast Drei', companions: 7 });
    render(SeatingPage);

    const form = await openSuggestion();
    await fireEvent.click(form.getByRole('switch'));
    expect(preview()).toEqual([['Tisch 1', 'Gast Eins', '1/4']]);
    expect(form.getByRole('heading', { name: 'Bleiben ohne Platz' })).toBeTruthy();
    expect(form.getByText('Gast Drei (+7)')).toBeTruthy();
    expect(form.queryByText(/reicht dafür nicht/)).toBeNull();
    await fireEvent.click(form.getByRole('button', { name: 'Übernehmen' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(store.list('table')).toHaveLength(1);
    expect(seats()).toHaveLength(1);
  });

  it('beginnt auch ohne einen einzigen Tisch und sagt, wer für jeden neuen Tisch zu viele ist', async () => {
    await addGuest({ name: 'Gast Eins' });
    await addGuest({ name: 'Gast Viele', companions: 11 });
    render(SeatingPage);
    expect(screen.getByText('Noch keine Tische')).toBeTruthy();

    const form = await openSuggestion();
    expect(preview()).toEqual([['Tisch 1', 'Gast Eins', '1/10']]);
    expect(form.getByText('Gast Viele (+11)')).toBeTruthy();
    expect(form.getByText('Ein neuer Tisch mit 10 Plätzen reicht dafür nicht.')).toBeTruthy();
  });
});

describe('Tischplan: PDF', () => {
  const pdf = new File(['x'], 'uebersicht.pdf', { type: 'application/pdf' });

  function stubShare(share: () => Promise<void>): void {
    Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true });
    Object.defineProperty(navigator, 'share', { value: share, configurable: true });
  }

  afterEach(() => {
    delete (navigator as { share?: unknown }).share;
    delete (navigator as { canShare?: unknown }).canShare;
  });

  it('gibt das PDF an das Teilen-Menü; ist die Geste abgelaufen, genügt ein weiterer Tipp', async () => {
    pdfFile.mockResolvedValue(pdf);
    const share = vi
      .fn<() => Promise<void>>()
      // DOMException ist in jsdom kein Error, im Browser schon.
      .mockRejectedValueOnce(Object.assign(new Error('abgelaufen'), { name: 'NotAllowedError' }))
      .mockResolvedValue(undefined);
    stubShare(share);
    await addTable('t1', 'Tisch Eins');
    render(SeatingPage);

    await fireEvent.click(screen.getByRole('button', { name: 'PDF mit Tischplan teilen' }));
    await waitFor(() => expect(toast.current?.actionLabel).toBe('Jetzt teilen'));
    // Es geht an den Saal und die Familien: ohne Budget (P8-A10).
    expect(pdfFile).toHaveBeenLastCalledWith('seating');
    toast.current!.action!();
    await waitFor(() => expect(share).toHaveBeenCalledTimes(2));
    expect(share).toHaveBeenLastCalledWith({ files: [pdf] });
    await waitFor(() => expect(toast.current).toBeUndefined());
  });

  it('meldet, wenn sich das PDF nicht erzeugen lässt', async () => {
    pdfFile.mockRejectedValue(new Error('Schrift fehlt'));
    await addTable('t1', 'Tisch Eins');
    render(SeatingPage);
    await fireEvent.click(screen.getByRole('button', { name: 'PDF mit Tischplan teilen' }));
    await waitFor(() => expect(toast.current?.text).toBe('Die Datei konnte nicht erzeugt werden.'));
    expect((screen.getByRole('button', { name: 'PDF mit Tischplan teilen' }) as HTMLButtonElement).disabled).toBe(false);
  });
});
