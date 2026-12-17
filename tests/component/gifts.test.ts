import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { store } from '../../src/lib/db/store.svelte';
import { formatMoney } from '../../src/lib/i18n/format';
import { sumGifts } from '../../src/lib/model/selectors';
import type { DataOf } from '../../src/lib/model/types';
import GuestsScreen from '../../src/screens/guests/GuestsScreen.svelte';

let n = 0;

beforeEach(async () => {
  n += 1;
  await store.init({ dbName: `gifts-${n}` });
});

afterEach(() => {
  vi.restoreAllMocks();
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

async function openGifts(): Promise<void> {
  render(GuestsScreen);
  await fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Ansicht' })).getByRole('radio', { name: 'Geschenke' }));
}

/** Zellen der Summentabelle als Zeilen: Seite, EUR, VND. */
/** Die Tabelle, wie sie vorgelesen wird: Ein leeres Feld zeigt einen Strich, genannt wird die Null. */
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
  return screen.getAllByRole('listitem').map((row) => ({
    title: row.querySelector('.title')?.textContent,
    subtitle: row.querySelector('.subtitle')?.textContent,
    amount: row.querySelector('.trailing')?.textContent?.trim(),
  }));
}

describe('Geschenke', () => {
  it('verlangt zuerst Gäste und bietet dann kein Hinzufügen an', async () => {
    await openGifts();
    expect(screen.getByText('Zuerst Gäste anlegen')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Hinzufügen' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Geschenk hinzufügen' })).toBeNull();
  });

  it('zeigt ohne Geschenke einen Leerzustand mit Hinzufügen', async () => {
    await store.create('guest', guest({}));
    await openGifts();
    expect(screen.getByText('Noch keine Geldgeschenke')).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Hinzufügen' }));
    expect(sheet()).toBeTruthy();
  });

  it('legt ein Geschenk für einen Gast an: Betrag in kleinster Einheit mit Währung', async () => {
    const first = await store.create('guest', guest({ name: 'Gast Eins' }));
    const second = await store.create('guest', guest({ name: 'Mẫu Ắng', side: 'groom' }));
    await openGifts();
    await fireEvent.click(screen.getByRole('button', { name: 'Geschenk hinzufügen' }));
    const form = within(sheet());
    const primary = form.getByRole('button', { name: 'Speichern' }) as HTMLButtonElement;
    const select = form.getByLabelText('Gast') as HTMLSelectElement;

    // Ohne Vorauswahl und ohne Betrag lässt sich nicht speichern.
    expect(select.value).toBe('');
    expect(primary.disabled).toBe(true);
    await fireEvent.change(select, { target: { value: second.id } });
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

  it('listet die Gäste im Auswahlfeld sortiert', async () => {
    await store.create('guest', guest({ name: 'Zeta Gast' }));
    await store.create('guest', guest({ name: 'Alpha Gast' }));
    await openGifts();
    await fireEvent.click(screen.getByRole('button', { name: 'Geschenk hinzufügen' }));
    const options = [...(within(sheet()).getByLabelText('Gast') as HTMLSelectElement).options].map((o) => o.textContent);
    expect(options).toEqual(['Gast wählen …', 'Alpha Gast', 'Zeta Gast']);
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
    await openGifts();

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
    await openGifts();
    expect(giftRows().map((row) => row.title)).toEqual(['Bleibt', 'Geht']);

    await store.remove(goes.id);
    await waitFor(() => expect(giftRows().map((row) => row.title)).toEqual(['Bleibt']));
    expect(store.list('gift')).toHaveLength(2);
    const sums = sumGifts(store.list('gift'), store.list('guest'));
    expect(sums.total.EUR).toBe(10_000);
    expect(summaryRows()[3]).toEqual(['Gesamt', formatMoney(10_000, 'EUR'), formatMoney(0, 'VND')]);

    // Ohne sichtbare Geschenke fällt die Ansicht auf den Leerzustand zurück.
    await store.remove(stays.id);
    await waitFor(() => expect(screen.getByText('Zuerst Gäste anlegen')).toBeTruthy());
  });

  it('bearbeitet ein Geschenk', async () => {
    const first = await store.create('guest', guest({ name: 'Gast Eins', side: 'bride' }));
    const second = await store.create('guest', guest({ name: 'Gast Zwei', side: 'groom' }));
    const gift = await store.create('gift', { guestId: first.id, amount: 5_000, currency: 'EUR', note: 'alt' });
    await openGifts();
    await fireEvent.click(screen.getByText('Gast Eins'));
    const form = within(sheet());
    expect((form.getByLabelText('Gast') as HTMLSelectElement).value).toBe(first.id);
    expect((form.getByLabelText('Betrag') as HTMLInputElement).value).toBe('50,00');
    expect((form.getByLabelText('Notiz') as HTMLTextAreaElement).value).toBe('alt');

    await fireEvent.change(form.getByLabelText('Gast'), { target: { value: second.id } });
    await fireEvent.input(form.getByLabelText('Betrag'), { target: { value: '75,5' } });
    await fireEvent.input(form.getByLabelText('Notiz'), { target: { value: 'neu' } });
    await fireEvent.click(form.getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    expect(store.list('gift')).toHaveLength(1);
    expect(store.get('gift', gift.id)).toMatchObject({ guestId: second.id, amount: 7_550, currency: 'EUR', note: 'neu' });
    expect(giftRows()).toEqual([{ title: 'Gast Zwei', subtitle: 'Bräutigam\u00a0· neu', amount: formatMoney(7_550, 'EUR') }]);
    expect(summaryRows()[1]).toEqual(['Bräutigam', formatMoney(7_550, 'EUR'), formatMoney(0, 'VND')]);
  });

  it('löscht ein Geschenk erst nach Rückfrage', async () => {
    const guestRecord = await store.create('guest', guest({ name: 'Gast Eins' }));
    await store.create('gift', { guestId: guestRecord.id, amount: 5_000, currency: 'EUR', note: '' });
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    await openGifts();
    await fireEvent.click(screen.getByText('Gast Eins'));
    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Löschen' }));
    expect(store.list('gift')).toHaveLength(1);

    await fireEvent.click(within(sheet()).getByRole('button', { name: 'Löschen' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(store.list('gift')).toHaveLength(0);
    expect(screen.getByText('Noch keine Geldgeschenke')).toBeTruthy();
  });
});
