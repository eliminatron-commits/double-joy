import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { beforeEach, describe, expect, it } from 'vitest';
import { store } from '../../src/lib/db/store.svelte';
import { formatMoney } from '../../src/lib/i18n/format';
import { headcount } from '../../src/lib/model/headcount';
import { RATE_ID } from '../../src/lib/model/ids';
import { openPayments } from '../../src/lib/model/instalments';
import { sumGifts } from '../../src/lib/model/selectors';
import type { DataOf } from '../../src/lib/model/types';
import { toast } from '../../src/lib/ui/toast.svelte';
import GiftsPage from '../../src/screens/guests/GiftsPage.svelte';

let n = 0;

beforeEach(async () => {
  n += 1;
  await store.init({ dbName: `gifts-${n}` });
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

function openGifts(): void {
  render(GiftsPage);
}

/** Die Zeilen des Kopfbereichs; Intl setzt geschützte Leerzeichen, der Vergleich nimmt gewöhnliche. */
function hero(): string[] {
  return [...document.querySelectorAll('.hero p')].map((line) => plain(line.textContent ?? ''));
}

const plain = (text: string): string => text.replace(/\s+/g, ' ').trim();

/** Gast in der Auswahl des Formulars antippen. */
async function pickGuest(name: string): Promise<void> {
  await fireEvent.click(within(sheet()).getByRole('button', { name: new RegExp(`^${name}\\b`) }));
}

const pickerNames = (): (string | null | undefined)[] =>
  within(sheet()).queryAllByRole('listitem').map((row) => row.querySelector('.title')?.textContent);

/** Zellen der Summentabelle als Zeilen (Seite, EUR, VND). Die Tabelle, wie sie vorgelesen wird: Ein leeres Feld zeigt einen Strich, genannt wird die Null. */
function summaryRows(): string[][] {
  return [...document.querySelectorAll('table tbody tr')].map((row) =>
    [...row.querySelectorAll('th, td')].map((cell) => {
      const copy = cell.cloneNode(true) as Element;
      for (const hidden of copy.querySelectorAll('[aria-hidden="true"]')) hidden.remove();
      return copy.textContent?.trim() ?? '';
    }),
  );
}

function giftRows(): { title: string | null | undefined; subtitle: string | null | undefined; amount: string | undefined }[] {
  return screen.queryAllByRole('listitem').map((row) => ({
    title: row.querySelector('.title')?.textContent,
    subtitle: row.querySelector('.subtitle')?.textContent,
    amount: row.querySelector('.trailing')?.textContent?.trim(),
  }));
}

describe('Geschenke', () => {
  // „Umschläge zählen“ führt auch ohne Gästeliste hierher; eine Sperre wäre dort eine Sackgasse.
  it('lässt auch ohne Gästeliste den ersten Umschlag eintragen und legt den Gast dabei an', async () => {
    openGifts();
    expect(screen.getByText('Noch keine Geldgeschenke')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Geschenk hinzufügen' })).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Hinzufügen' }));
    await fireEvent.input(within(sheet()).getByLabelText('Betrag'), { target: { value: '50' } });
    // Noch hat niemand gesucht: „Keine Treffer“ wäre eine Antwort auf keine Frage.
    expect(within(sheet()).queryByText('Keine Treffer')).toBeNull();
    // Aus der Eingabe wird ein Name, also Wortanfänge groß.
    expect(within(sheet()).getByRole('searchbox').getAttribute('autocapitalize')).toBe('words');
    await fireEvent.input(within(sheet()).getByRole('searchbox'), { target: { value: 'Mẫu Ắng' } });
    await fireEvent.click(within(sheet()).getByRole('button', { name: '„Mẫu Ắng“ als Gast anlegen' }));
    await waitFor(() => expect(within(sheet()).queryByRole('searchbox')).toBeNull());
    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(store.list('gift')).toMatchObject([{ guestId: store.list('guest')[0]!.id, amount: 5_000 }]);
    expect(giftRows().map((row) => row.title)).toEqual(['Mẫu Ắng']);
  });

  // Vietnamesische Namen sind kurz: Ohne Tonzeichen trifft die Suche fast immer jemand anderen.
  it('bietet das Anlegen auch an, wenn nur ähnliche Namen gefunden werden', async () => {
    await store.create('guest', guest({ name: 'Cô Hằng' }));
    openGifts();
    await fireEvent.click(screen.getByRole('button', { name: 'Geschenk hinzufügen' }));
    await fireEvent.input(within(sheet()).getByLabelText('Betrag'), { target: { value: '50' } });
    const search = within(sheet()).getByRole('searchbox');
    await fireEvent.input(search, { target: { value: 'Cô Hà' } });
    expect(pickerNames()).toEqual(['Cô Hằng']);
    expect(within(sheet()).queryByText('Keine Treffer')).toBeNull();

    await fireEvent.click(within(sheet()).getByRole('button', { name: '„Cô Hà“ als Gast anlegen' }));
    await waitFor(() => expect(within(sheet()).queryByRole('searchbox')).toBeNull());
    expect(store.list('guest').map((entry) => entry.name).sort()).toEqual(['Cô Hà', 'Cô Hằng']);
    expect(within(within(sheet()).getByRole('group', { name: 'Gast' })).getByText('Cô Hà')).toBeTruthy();
    expect((within(sheet()).getByLabelText('Betrag') as HTMLInputElement).value).toBe('50');
  });

  it('zeigt ohne Geschenke einen Leerzustand mit Hinzufügen', async () => {
    await store.create('guest', guest({}));
    openGifts();
    expect(screen.getByText('Noch keine Geldgeschenke')).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Hinzufügen' }));
    expect(sheet()).toBeTruthy();
  });

  it('legt ein Geschenk für einen Gast an: Betrag in kleinster Einheit mit Währung', async () => {
    const first = await store.create('guest', guest({ name: 'Gast Eins' }));
    const second = await store.create('guest', guest({ name: 'Mẫu Ắng', side: 'groom' }));
    openGifts();
    await fireEvent.click(screen.getByRole('button', { name: 'Geschenk hinzufügen' }));
    const form = within(sheet());
    const primary = form.getByRole('button', { name: 'Speichern' }) as HTMLButtonElement;

    // Ohne Vorauswahl und ohne Betrag lässt sich nicht speichern.
    expect(pickerNames()).toEqual(['Gast Eins', 'Mẫu Ắng']);
    expect(primary.disabled).toBe(true);
    await pickGuest('Mẫu Ắng');
    expect(within(form.getByRole('group', { name: 'Gast' })).getByText('Mẫu Ắng')).toBeTruthy();
    expect(primary.disabled).toBe(true);
    await fireEvent.input(form.getByLabelText('Betrag'), { target: { value: '0' } });
    expect(primary.disabled).toBe(true);
    await fireEvent.input(form.getByLabelText('Betrag'), { target: { value: '30.000.000' } });
    await fireEvent.click(form.getByRole('radio', { name: 'VND' }));
    await fireEvent.input(form.getByLabelText('Notiz'), { target: { value: 'Umschlag Süd' } });
    expect(primary.disabled).toBe(false);
    await fireEvent.click(primary);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    expect(store.list('gift')).toHaveLength(1);
    expect(store.list('gift')[0]).toMatchObject({
      guestId: second.id,
      amount: 30_000_000,
      currency: 'VND',
      note: 'Umschlag Süd',
    });
    expect(first.id).not.toBe(second.id);
    expect(giftRows()).toEqual([
      // Jede Zeile nennt die Seite des Gasts, dann die Notiz.
      { title: 'Mẫu Ắng', subtitle: 'Bräutigam\u00a0· Umschlag Süd', amount: formatMoney(30_000_000, 'VND') },
    ]);
  });

  it('sucht den Gast ohne Tonzeichen, zeigt zuerst Gäste ohne Geschenk und lässt die Wahl ändern', async () => {
    const early = await store.create('guest', guest({ name: 'Alpha Gast', side: 'bride' }));
    await store.create('guest', guest({ name: 'Zeta Gast' }));
    await store.create('guest', guest({ name: 'Mẫu Ắng', household: 'Haus Eins' }));
    for (let i = 1; i <= 4; i += 1) await store.create('guest', guest({ name: `Gast Nr ${i}` }));
    await store.create('gift', { guestId: early.id, amount: 5_000, currency: 'EUR', note: '' });
    openGifts();
    await fireEvent.click(screen.getByRole('button', { name: 'Geschenk hinzufügen' }));

    // Fünf Zeilen, dann der Hinweis auf die übrigen; „Alpha“ hat schon ein Geschenk und steht hinten.
    expect(pickerNames()).toEqual(['Gast Nr 1', 'Gast Nr 2', 'Gast Nr 3', 'Gast Nr 4', 'Mẫu Ắng']);
    expect(within(sheet()).getByText('2 weitere Gäste, sucht nach dem Namen.')).toBeTruthy();

    const search = within(sheet()).getByRole('searchbox', { name: 'Gast suchen' });
    await fireEvent.input(search, { target: { value: 'alpha' } });
    expect(pickerNames()).toEqual(['Alpha Gast']);
    expect(plain(within(sheet()).getByRole('listitem').textContent ?? '')).toContain('Braut · schon eingetragen');
    await fireEvent.input(search, { target: { value: 'haus eins' } });
    expect(pickerNames()).toEqual(['Mẫu Ắng']);
    await fireEvent.input(search, { target: { value: 'niemand' } });
    expect(within(sheet()).getByText('Keine Treffer')).toBeTruthy();
    await fireEvent.input(search, { target: { value: 'ang' } });
    await pickGuest('Mẫu Ắng');
    expect(within(sheet()).queryByRole('searchbox')).toBeNull();

    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Ändern' }));
    expect((within(sheet()).getByRole('searchbox') as HTMLInputElement).value).toBe('');
  });

  it('übernimmt übliche Beträge mit einem Tipp samt Währung', async () => {
    await store.create('guest', guest({}));
    openGifts();
    await fireEvent.click(screen.getByRole('button', { name: 'Hinzufügen' }));
    const usual = within(within(sheet()).getByRole('group', { name: 'Übliche Beträge' })).getAllByRole('button');
    expect(usual.map((button) => plain(button.textContent ?? ''))).toEqual([
      '500.000 ₫',
      '1.000.000 ₫',
      '2.000.000 ₫',
      '50 €',
      '100 €',
      '200 €',
    ]);
    const field = () => (within(sheet()).getByLabelText('Betrag') as HTMLInputElement).value;

    await fireEvent.click(usual[1]!);
    expect(field()).toBe('1.000.000');
    expect(within(sheet()).getByRole('radio', { name: 'VND' }).getAttribute('aria-checked')).toBe('true');
    expect(usual[1]!.getAttribute('aria-pressed')).toBe('true');
    await fireEvent.click(usual[4]!);
    expect(field()).toBe('100,00');
    expect(usual[1]!.getAttribute('aria-pressed')).toBe('false');
    // Danach von Hand geändert: Kein Vorschlag ist mehr gewählt.
    await fireEvent.input(within(sheet()).getByLabelText('Betrag'), { target: { value: '120' } });
    expect(usual[4]!.getAttribute('aria-pressed')).toBe('false');

    await pickGuest('Gast Eins');
    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(store.list('gift')).toMatchObject([{ amount: 12_000, currency: 'EUR' }]);
  });

  it('zählt Umschlag für Umschlag: speichert, leert das Formular und behält die Währung', async () => {
    const first = await store.create('guest', guest({ name: 'Gast Eins' }));
    const second = await store.create('guest', guest({ name: 'Gast Zwei' }));
    openGifts();
    await fireEvent.click(screen.getByRole('button', { name: 'Geschenk hinzufügen' }));
    const next = () => within(sheet()).getByRole('button', { name: 'Speichern und nächster Umschlag' }) as HTMLButtonElement;
    expect(next().disabled).toBe(true);
    expect(within(sheet()).getByRole('button', { name: 'Abbrechen' })).toBeTruthy();

    await pickGuest('Gast Eins');
    await fireEvent.click(within(sheet()).getByRole('button', { name: /^500\.000/ }));
    await fireEvent.input(within(sheet()).getByLabelText('Notiz'), { target: { value: 'Umschlag Süd' } });
    // Ein Doppeltipp legt nur ein Geschenk an.
    void fireEvent.click(next());
    await fireEvent.click(next());
    await waitFor(() => expect(plain(within(sheet()).getByRole('status').textContent ?? '')).toBe('Gespeichert: Gast Eins, 500.000 ₫'));
    expect(store.list('gift')).toMatchObject([{ guestId: first.id, amount: 500_000, currency: 'VND', note: 'Umschlag Süd' }]);

    // Leer für den nächsten; der erste steht nicht mehr vorn, VND bleibt gewählt.
    expect(pickerNames()).toEqual(['Gast Zwei', 'Gast Eins']);
    expect((within(sheet()).getByLabelText('Betrag') as HTMLInputElement).value).toBe('');
    expect((within(sheet()).getByLabelText('Notiz') as HTMLTextAreaElement).value).toBe('');
    expect(within(sheet()).getByRole('radio', { name: 'VND' }).getAttribute('aria-checked')).toBe('true');
    expect(next().disabled).toBe(true);

    await pickGuest('Gast Zwei');
    await fireEvent.input(within(sheet()).getByLabelText('Betrag'), { target: { value: '300.000' } });
    await fireEvent.click(next());
    await waitFor(() => expect(store.list('gift')).toHaveLength(2));
    expect(store.list('gift').find((gift) => gift.guestId === second.id)).toMatchObject({ amount: 300_000, currency: 'VND', note: '' });
    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Fertig' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('„Fertig“ speichert einen schon eingegebenen Umschlag noch, „Abbrechen“ nicht', async () => {
    for (const name of ['Gast Eins', 'Gast Zwei']) await store.create('guest', guest({ name }));
    openGifts();
    const enter = async (name: string) => {
      await pickGuest(name);
      await fireEvent.input(within(sheet()).getByLabelText('Betrag'), { target: { value: '50' } });
    };
    await fireEvent.click(screen.getByRole('button', { name: 'Geschenk hinzufügen' }));
    await enter('Gast Eins');
    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Abbrechen' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(store.list('gift')).toHaveLength(0);

    await fireEvent.click(screen.getByRole('button', { name: 'Geschenk hinzufügen' }));
    await enter('Gast Eins');
    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Speichern und nächster Umschlag' }));
    const done = await within(sheet()).findByRole('button', { name: 'Fertig' });
    await enter('Gast Zwei');
    // Ein Doppeltipp legt nur ein Geschenk an.
    done.click();
    done.click();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(store.list('gift')).toHaveLength(2);
  });

  it('speichert nichts für einen Gast, den das andere Gerät inzwischen gelöscht hat', async () => {
    const gone = await store.create('guest', guest({ name: 'Gast Eins' }));
    openGifts();
    await fireEvent.click(screen.getByRole('button', { name: 'Geschenk hinzufügen' }));
    await pickGuest('Gast Eins');
    await fireEvent.input(within(sheet()).getByLabelText('Betrag'), { target: { value: '50' } });
    const save = within(sheet()).getByRole('button', { name: 'Speichern' }) as HTMLButtonElement;
    expect(save.disabled).toBe(false);
    await store.remove(gone.id);
    await waitFor(() => expect(save.disabled).toBe(true));
  });

  it('nennt im Kopf Summe und Umschläge: mit Kurs in beiden Währungen, ohne Kurs wie eingegeben', async () => {
    const first = await store.create('guest', guest({ name: 'Gast Eins' }));
    await store.create('gift', { guestId: first.id, amount: 10_000, currency: 'EUR', note: '' });
    openGifts();
    expect(hero()).toEqual(['100,00 €', '1 Umschlag']);

    await store.create('gift', { guestId: first.id, amount: 2_500_000, currency: 'VND', note: '' });
    await waitFor(() => expect(hero()).toEqual(['100,00 €', '2.500.000 ₫', '2 Umschläge']));

    // 1 € = 25.000 ₫: 100 € + 2.500.000 ₫ sind 200 € oder 5.000.000 ₫.
    await store.create('rate', { manual: 25_000 }, RATE_ID);
    // Eine Summe, nicht zwei: die zweite Währung steht mit „≈“ gleich beim Hinweis auf die Umrechnung.
    await waitFor(() => expect(hero()).toEqual(['200,00 €', '≈ 5.000.000 ₫', 'Umgerechnet zum aktuellen Kurs', '2 Umschläge']));
    expect(document.querySelectorAll('.hero .figure')).toHaveLength(1);
  });

  // Gezählt wurden Đồng; „≈“ gehört vor die Umrechnung, nicht vor die gezählte Summe.
  it('stellt bei Geschenken nur in Đồng die gezählte Summe groß und den Euro-Betrag mit „≈“ darunter', async () => {
    const first = await store.create('guest', guest({ name: 'Gast Eins' }));
    await store.create('gift', { guestId: first.id, amount: 5_000_000, currency: 'VND', note: '' });
    await store.create('rate', { manual: 25_000 }, RATE_ID);
    openGifts();
    expect(hero()).toEqual(['5.000.000 ₫', '≈ 200,00 €', 'Umgerechnet zum aktuellen Kurs', '1 Umschlag']);
    expect(plain(document.querySelector('.hero .figure')!.textContent ?? '')).toBe('5.000.000 ₫');
  });

  it('legt bei einer Suche ohne Treffer den Gast an, ohne Betrag zu verlieren oder die Personenzahl zu ändern', async () => {
    await store.create('guest', guest({ name: 'Gast Eins', status: 'yes' }));
    await store.create('budgetItem', { title: 'Essen', categoryId: 'c1', plan: 5_000, currency: 'EUR', per: 'person', dueDate: '2028-03-01', note: '' });
    const head = () => headcount(store.list('guest'));
    const rest = () => openPayments(store.list('budgetItem'), [], head(), undefined).map((payment) => payment.rest);
    const before = { head: head(), rest: rest() };
    openGifts();
    await fireEvent.click(screen.getByRole('button', { name: 'Geschenk hinzufügen' }));
    await fireEvent.input(within(sheet()).getByLabelText('Betrag'), { target: { value: '50' } });
    const search = within(sheet()).getByRole('searchbox');
    // Ohne Eingabe oder beim vollen Namen eines Gasts gibt es nichts anzulegen; ein Teil davon kann jemand anderes sein.
    expect(within(sheet()).queryByRole('button', { name: /als Gast anlegen/ })).toBeNull();
    await fireEvent.input(search, { target: { value: ' gast  eins ' } });
    expect(within(sheet()).queryByRole('button', { name: /als Gast anlegen/ })).toBeNull();
    await fireEvent.input(search, { target: { value: 'Gast' } });
    expect(within(sheet()).getByRole('button', { name: '„Gast“ als Gast anlegen' })).toBeTruthy();

    await fireEvent.input(search, { target: { value: '  Mẫu Nachbar ' } });
    await fireEvent.click(within(sheet()).getByRole('radio', { name: 'Braut' }));
    const create = within(sheet()).getByRole('button', { name: '„Mẫu Nachbar“ als Gast anlegen' });
    // Ein Doppeltipp legt nur einen Gast an.
    create.click();
    create.click();
    await waitFor(() => expect(within(sheet()).queryByRole('searchbox')).toBeNull());
    expect(store.list('guest')).toHaveLength(2);
    const created = store.list('guest').find((entry) => entry.name === 'Mẫu Nachbar')!;
    expect(created).toMatchObject({ side: 'bride', status: 'no', companions: 0, fromGermany: false });
    expect(within(within(sheet()).getByRole('group', { name: 'Gast' })).getByText('Mẫu Nachbar')).toBeTruthy();
    expect((within(sheet()).getByLabelText('Betrag') as HTMLInputElement).value).toBe('50');

    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(store.list('gift')).toMatchObject([{ guestId: created.id, amount: 5_000 }]);
    expect({ head: head(), rest: rest() }).toEqual(before);
  });

  it('beginnt ein neues Formular mit der Währung des zuletzt geänderten Geschenks', async () => {
    const first = await store.create('guest', guest({ name: 'Gast Eins' }));
    const older = await store.create('gift', { guestId: first.id, amount: 5_000, currency: 'EUR', note: '' });
    const newer = await store.create('gift', { guestId: first.id, amount: 500_000, currency: 'VND', note: '' });
    await store.applyRemote([{ ...newer, updatedAt: older.updatedAt + 10 }]);
    openGifts();
    await fireEvent.click(screen.getByRole('button', { name: 'Geschenk hinzufügen' }));
    expect(within(sheet()).getByRole('radio', { name: 'VND' }).getAttribute('aria-checked')).toBe('true');
    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Abbrechen' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await store.applyRemote([{ ...older, updatedAt: older.updatedAt + 20 }]);
    await fireEvent.click(screen.getByRole('button', { name: 'Geschenk hinzufügen' }));
    expect(within(sheet()).getByRole('radio', { name: 'EUR' }).getAttribute('aria-checked')).toBe('true');
  });

  it('klappt die Gäste ohne Geschenk auf und öffnet das Formular gleich für den angetippten', async () => {
    const first = await store.create('guest', guest({ name: 'Gast Eins' }));
    const second = await store.create('guest', guest({ name: 'Gast Zwei', side: 'groom' }));
    await store.create('gift', { guestId: first.id, amount: 10_000, currency: 'EUR', note: '' });
    openGifts();
    const toggle = screen.getByRole('button', { name: '1 Gast ohne Geschenk' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(giftRows().map((row) => row.title)).toEqual(['Gast Eins']);

    await fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    await fireEvent.click(screen.getByRole('button', { name: /^Gast Zwei/ }));
    await fireEvent.click(within(sheet()).getByRole('button', { name: /^50\s€$/ }));
    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(store.list('gift').find((gift) => gift.guestId === second.id)).toMatchObject({ amount: 5_000, currency: 'EUR' });
    expect(screen.queryByRole('button', { name: /ohne Geschenk/ })).toBeNull();
  });

  it('summiert je Währung und Seite wie sumGifts', async () => {
    const bride = await store.create('guest', guest({ name: 'Braut Gast', side: 'bride' }));
    const groom = await store.create('guest', guest({ name: 'Groom Gast', side: 'groom' }));
    const both = await store.create('guest', guest({ name: 'Beide Gast', side: 'both' }));
    await store.create('gift', { guestId: bride.id, amount: 10_000, currency: 'EUR', note: '' });
    await store.create('gift', { guestId: bride.id, amount: 5_050, currency: 'EUR', note: '' });
    await store.create('gift', { guestId: bride.id, amount: 2_000_000, currency: 'VND', note: '' });
    await store.create('gift', { guestId: groom.id, amount: 3_000_000, currency: 'VND', note: '' });
    await store.create('gift', { guestId: both.id, amount: 7_500, currency: 'EUR', note: '' });
    openGifts();

    const sums = sumGifts(store.list('gift'), store.list('guest'));
    const cells = (amounts: { EUR: number; VND: number }): string[] => [
      formatMoney(amounts.EUR, 'EUR'),
      formatMoney(amounts.VND, 'VND'),
    ];
    expect(summaryRows()).toEqual([
      ['Braut', ...cells(sums.bySide.bride)],
      ['Bräutigam', ...cells(sums.bySide.groom)],
      ['Gemeinsam', ...cells(sums.bySide.both)],
      ['Gesamt', ...cells(sums.total)],
    ]);
    // Zu sehen ist in leeren Feldern ein Strich; in der Gesamtzeile steht immer der Betrag.
    const dashes = [...document.querySelectorAll('table tbody tr')].map((row) => row.querySelectorAll('td.zero [aria-hidden="true"]').length);
    expect(dashes).toEqual([0, 1, 1, 0]);
    // Gegenprobe der Rechnung selbst: je Währung getrennt, ohne Umrechnung.
    expect(sums.bySide.bride).toEqual({ EUR: 15_050, VND: 2_000_000 });
    expect(sums.total).toEqual({ EUR: 22_550, VND: 5_000_000 });
    expect(screen.getAllByRole('listitem')).toHaveLength(5);
  });

  it('lässt Geschenke gelöschter Gäste in Liste und Summen verschwinden', async () => {
    const stays = await store.create('guest', guest({ name: 'Bleibt', side: 'bride' }));
    const goes = await store.create('guest', guest({ name: 'Geht', side: 'bride' }));
    await store.create('gift', { guestId: stays.id, amount: 10_000, currency: 'EUR', note: '' });
    await store.create('gift', { guestId: goes.id, amount: 99_900, currency: 'EUR', note: '' });
    openGifts();
    expect(giftRows().map((row) => row.title)).toEqual(['Bleibt', 'Geht']);

    await store.remove(goes.id);
    await waitFor(() => expect(giftRows().map((row) => row.title)).toEqual(['Bleibt']));
    expect(store.list('gift')).toHaveLength(2);
    const sums = sumGifts(store.list('gift'), store.list('guest'));
    expect(sums.total.EUR).toBe(10_000);
    expect(summaryRows()[3]).toEqual(['Gesamt', formatMoney(10_000, 'EUR'), formatMoney(0, 'VND')]);

    // Ohne sichtbare Geschenke fällt die Ansicht auf den Leerzustand zurück.
    await store.remove(stays.id);
    await waitFor(() => expect(screen.getByText('Noch keine Geldgeschenke')).toBeTruthy());
  });

  it('bearbeitet ein Geschenk', async () => {
    const first = await store.create('guest', guest({ name: 'Gast Eins', side: 'bride' }));
    const second = await store.create('guest', guest({ name: 'Gast Zwei', side: 'groom' }));
    const gift = await store.create('gift', { guestId: first.id, amount: 5_000, currency: 'EUR', note: 'alt' });
    openGifts();
    await fireEvent.click(screen.getByText('Gast Eins'));
    const form = within(sheet());
    expect(within(form.getByRole('group', { name: 'Gast' })).getByText('Gast Eins')).toBeTruthy();
    // „Speichern und nächster“ gehört zum Zählen, nicht zum Ändern.
    expect(form.queryByRole('button', { name: /nächster/ })).toBeNull();
    expect((form.getByLabelText('Betrag') as HTMLInputElement).value).toBe('50,00');
    expect((form.getByLabelText('Notiz') as HTMLTextAreaElement).value).toBe('alt');

    await fireEvent.click(form.getByRole('button', { name: 'Ändern' }));
    await pickGuest('Gast Zwei');
    await fireEvent.input(form.getByLabelText('Betrag'), { target: { value: '75,5' } });
    await fireEvent.input(form.getByLabelText('Notiz'), { target: { value: 'neu' } });
    await fireEvent.click(form.getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    expect(store.list('gift')).toHaveLength(1);
    expect(store.get('gift', gift.id)).toMatchObject({ guestId: second.id, amount: 7_550, currency: 'EUR', note: 'neu' });
    expect(giftRows()).toEqual([{ title: 'Gast Zwei', subtitle: 'Bräutigam\u00a0· neu', amount: formatMoney(7_550, 'EUR') }]);
    expect(summaryRows()[1]).toEqual(['Bräutigam', formatMoney(7_550, 'EUR'), formatMoney(0, 'VND')]);
  });

  it('löscht ein Geschenk sofort und holt es mit „Rückgängig“ zurück', async () => {
    const guestRecord = await store.create('guest', guest({ name: 'Gast Eins' }));
    const gift = await store.create('gift', { guestId: guestRecord.id, amount: 5_000, currency: 'EUR', note: 'Umschlag' });
    openGifts();
    await fireEvent.click(screen.getByText('Gast Eins'));
    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Löschen' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(store.list('gift')).toHaveLength(0);
    expect(screen.getByText('Noch keine Geldgeschenke')).toBeTruthy();

    expect(toast.current?.actionLabel).toBe('Rückgängig');
    toast.current!.action!();
    await waitFor(() => expect(giftRows()).toHaveLength(1));
    expect(store.get('gift', gift.id)).toMatchObject({ guestId: guestRecord.id, amount: 5_000, currency: 'EUR', note: 'Umschlag' });
  });
});
