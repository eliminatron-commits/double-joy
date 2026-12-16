import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { store } from '../../src/lib/db/store.svelte';
import { applyLocale } from '../../src/lib/i18n/index.svelte';
import type { DataOf } from '../../src/lib/model/types';
import GuestsScreen from '../../src/screens/guests/GuestsScreen.svelte';

let n = 0;

beforeEach(async () => {
  n += 1;
  await store.init({ dbName: `guests-${n}` });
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

async function pick(group: string, option: string): Promise<void> {
  // Die Filter der Liste liegen hinter dem Knopf „Filter“.
  if (!screen.queryByRole('radiogroup', { name: group })) {
    await fireEvent.click(screen.getByRole('button', { name: /^Filter/ }));
  }
  await fireEvent.click(within(screen.getByRole('radiogroup', { name: group })).getByRole('radio', { name: option }));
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
    render(GuestsScreen);
    expect(screen.getByText('Zusagen: 4 · Offen: 2 · Abgesagt: 2 · Einträge: 4')).toBeTruthy();

    await store.update('guest', store.list('guest').find((entry) => entry.name === 'C')!.id, { status: 'yes' });
    await waitFor(() => expect(screen.getByText('Zusagen: 6 · Offen: 0 · Abgesagt: 2 · Einträge: 4')).toBeTruthy());
  });

  it('zeigt Seite, Haushalt, Begleitung und Anreise im Untertitel und dämpft Absagen', async () => {
    await store.create(
      'guest',
      guest({ name: 'Voll', side: 'groom', household: 'Haus Süd', companions: 2, fromGermany: true, status: 'yes' }),
    );
    await store.create('guest', guest({ name: 'Eine Begleitung', companions: 1 }));
    await store.create('guest', guest({ name: 'Karg', status: 'no' }));
    render(GuestsScreen);
    const rows = new Map(
      screen.getAllByRole('listitem').map((row) => [row.querySelector('.title')?.textContent, row]),
    );
    // Vor dem Trenner steht ein geschütztes Leerzeichen, damit keine Zeile mit „·“ beginnt.
    expect(rows.get('Voll')?.querySelector('.subtitle')?.textContent).toBe(
      'Bräutigam\u00a0· Haus Süd\u00a0· +2 Begleitpersonen\u00a0· aus Deutschland',
    );
    expect(within(rows.get('Voll')!).getByText('Zugesagt')).toBeTruthy();
    expect(rows.get('Eine Begleitung')?.querySelector('.subtitle')?.textContent).toBe('Gemeinsam\u00a0· +1 Begleitperson');
    expect(rows.get('Karg')?.querySelector('.subtitle')?.textContent).toBe('Gemeinsam');
    expect(rows.get('Karg')?.querySelector('.title')?.classList.contains('muted')).toBe(true);
    expect(rows.get('Voll')?.querySelector('.title')?.classList.contains('muted')).toBe(false);
    expect(within(rows.get('Karg')!).getByText('Abgesagt')).toBeTruthy();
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

    await pick('Seite', 'Braut');
    expect(names()).toEqual(['Braut Offen', 'Braut Zu']);
    await pick('Seite', 'Alle');

    await pick('Status', 'Zugesagt');
    expect(names()).toEqual(['Braut Zu', 'Groom Zu']);
    await pick('Status', 'Abgesagt');
    expect(names()).toEqual(['Gemeinsam Ab']);
    await pick('Status', 'Offen');
    expect(names()).toEqual(['Braut Offen']);
    await pick('Status', 'Alle');

    await pick('Anreise aus Deutschland', 'Ja');
    expect(names()).toEqual(['Braut Zu', 'Gemeinsam Ab']);
    await pick('Anreise aus Deutschland', 'Nein');
    expect(names()).toEqual(['Braut Offen', 'Groom Zu']);

    // Kombination mit der Suche
    await pick('Anreise aus Deutschland', 'Ja');
    await pick('Status', 'Zugesagt');
    expect(names()).toEqual(['Braut Zu']);
    await pick('Seite', 'Bräutigam');
    expect(screen.queryAllByRole('listitem')).toHaveLength(0);
    expect(screen.getByText('Keine Treffer')).toBeTruthy();
    await pick('Seite', 'Braut');
    await search('zu');
    expect(names()).toEqual(['Braut Zu']);
    // Die Zähler zählen immer alle Gäste, nicht nur die gefilterten.
    expect(screen.getByText('Zusagen: 2 · Offen: 1 · Abgesagt: 1 · Einträge: 4')).toBeTruthy();
  });

  it('zeigt die Filter erst auf Tippen und nennt am Knopf, wie viele wirken', async () => {
    await store.create('guest', guest({ name: 'Braut Eins', side: 'bride', status: 'yes' }));
    render(GuestsScreen);
    const toggle = screen.getByRole('button', { name: 'Filter' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('radiogroup', { name: 'Seite' })).toBeNull();

    await fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    await pick('Seite', 'Braut');
    await pick('Status', 'Zugesagt');
    expect(screen.getByRole('button', { name: 'Filter (2 aktiv)' })).toBeTruthy();

    await fireEvent.click(screen.getByRole('button', { name: 'Filter (2 aktiv)' }));
    expect(screen.queryByRole('radiogroup', { name: 'Seite' })).toBeNull();
    // Eingeklappt wirken die Filter weiter.
    expect(names()).toEqual(['Braut Eins']);
  });

  it('behält die Filter beim Wechsel der Ansicht', async () => {
    await store.create('guest', guest({ name: 'Braut Eins', side: 'bride' }));
    await store.create('guest', guest({ name: 'Groom Eins', side: 'groom' }));
    render(GuestsScreen);
    await pick('Seite', 'Braut');
    await pick('Ansicht', 'Geschenke');
    await pick('Ansicht', 'Liste');
    expect(names()).toEqual(['Braut Eins']);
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

  it('löscht erst nach Rückfrage', async () => {
    await store.create('guest', guest({ name: 'Gast Eins' }));
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    render(GuestsScreen);
    await fireEvent.click(screen.getByText('Gast Eins'));
    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Löschen' }));
    expect(store.list('guest')).toHaveLength(1);
    expect(screen.getByRole('dialog')).toBeTruthy();

    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Löschen' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(store.list('guest')).toHaveLength(0);
    expect(screen.getByText('Noch keine Gäste')).toBeTruthy();
  });

  it('zeigt 300 Gäste als 300 Zeilen', async () => {
    const records = Array.from({ length: 300 }, (_, i) => guest({ name: `Gast ${String(i + 1).padStart(3, '0')}` }));
    for (const record of records) await store.create('guest', record);
    render(GuestsScreen);
    expect(screen.getAllByRole('listitem')).toHaveLength(300);
    expect(screen.getByText(/Einträge: 300$/)).toBeTruthy();
    await search('gast 150');
    expect(names()).toEqual(['Gast 150']);
  }, 30_000);
});

describe('Gäste: Ansichten und Sprache', () => {
  it('blendet das Plus im Tischplan aus und fügt in der Geschenk-Ansicht ein Geschenk hinzu', async () => {
    await store.create('guest', guest({ name: 'Gast Eins' }));
    render(GuestsScreen);
    expect(screen.getByRole('button', { name: 'Gast hinzufügen' })).toBeTruthy();
    await pick('Ansicht', 'Tischplan');
    expect(screen.queryByRole('button', { name: 'Gast hinzufügen' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Geschenk hinzufügen' })).toBeNull();
    await pick('Ansicht', 'Geschenke');
    await fireEvent.click(screen.getByRole('button', { name: 'Geschenk hinzufügen' }));
    expect(within(sheet()).getByLabelText('Gast')).toBeTruthy();
  });

  it('zeigt die Texte auf Vietnamesisch', async () => {
    await store.create('guest', guest({ name: 'Mẫu Ắng', status: 'yes' }));
    applyLocale('vi');
    render(GuestsScreen);
    expect(screen.getByText('Sẽ đến: 1 · Chưa trả lời: 0 · Không đến: 0 · Số mục: 1')).toBeTruthy();
    expect(screen.getByRole('radiogroup', { name: 'Chế độ xem' })).toBeTruthy();
  });
});
