import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { createRawSnippet } from 'svelte';
import { describe, expect, it } from 'vitest';
import { setManualRate } from '../../src/lib/data.svelte';
import { store } from '../../src/lib/db/store.svelte';
import { formatDay, formatMoney } from '../../src/lib/i18n/format';
import CategoryField from '../../src/lib/ui/CategoryField.svelte';
import DateField from '../../src/lib/ui/DateField.svelte';
import Sheet from '../../src/lib/ui/Sheet.svelte';
import AmountHarness from './harness/AmountHarness.svelte';
import SheetHarness from './harness/SheetHarness.svelte';

describe('Betragsfeld', () => {
  it('liest die Eingabe in kleinster Einheit und formatiert beim Verlassen', async () => {
    render(AmountHarness);
    const input = screen.getByLabelText('Betrag') as HTMLInputElement;
    await fireEvent.input(input, { target: { value: '1234,5' } });
    expect(screen.getByTestId('amount').textContent).toBe('123450');
    await fireEvent.blur(input);
    expect(input.value).toBe('1.234,50');
  });

  it('liest dieselbe Eingabe nach dem Währungswechsel in der neuen Währung', async () => {
    render(AmountHarness);
    const input = screen.getByLabelText('Betrag') as HTMLInputElement;
    await fireEvent.input(input, { target: { value: '30.000.000' } });
    await fireEvent.click(screen.getByRole('radio', { name: 'VND' }));
    expect(screen.getByTestId('amount').textContent).toBe('30000000');
    expect(screen.getByTestId('currency').textContent).toBe('VND');
    expect(input.value).toBe('30.000.000');
  });

  it('zeigt unter dem Feld, was der Betrag in der anderen Währung ist, und ohne Kurs nur die gelesene Zahl', async () => {
    render(AmountHarness);
    const input = screen.getByLabelText('Betrag') as HTMLInputElement;
    await fireEvent.input(input, { target: { value: '18' } });
    expect(screen.getByText(/^= 18,00/).textContent).toBe(`= ${formatMoney(1800, 'EUR')}`);

    await setManualRate(25_000);
    await waitFor(() =>
      expect(screen.getByText(/^= 18,00/).textContent).toBe(
        `= ${formatMoney(1800, 'EUR')}, das sind etwa ${formatMoney(450_000, 'VND')}`,
      ),
    );
    await fireEvent.click(screen.getByRole('radio', { name: 'VND' }));
    await fireEvent.input(input, { target: { value: '450.000' } });
    expect(screen.getByText(/^= 450/).textContent).toContain(formatMoney(1800, 'EUR'));
  });

  it('meldet ungültige Eingaben nach dem Verlassen', async () => {
    render(AmountHarness);
    const input = screen.getByLabelText('Betrag') as HTMLInputElement;
    await fireEvent.input(input, { target: { value: 'abc' } });
    await fireEvent.blur(input);
    expect(screen.getByRole('alert').textContent).toBe('Bitte einen gültigen Betrag eingeben');
    expect(screen.getByTestId('amount').textContent).toBe('null');
  });
});

describe('Betragsfeld: zu große Beträge', () => {
  it('meldet einen Betrag jenseits der sicheren ganzen Zahlen als ungültig', async () => {
    render(AmountHarness);
    const input = screen.getByLabelText('Betrag') as HTMLInputElement;
    await fireEvent.input(input, { target: { value: '99.999.999.999.999.999' } });
    await fireEvent.blur(input);
    expect(screen.getByRole('alert').textContent).toBe('Bitte einen gültigen Betrag eingeben');
    expect(screen.getByTestId('amount').textContent).toBe('null');
  });
});

describe('Datumsfeld', () => {
  it('zeigt ohne eingetragenen Wert den Vorgabetag, ohne ihn als Eingabe zu behandeln', () => {
    const { container } = render(DateField, { label: 'Frist', value: undefined, fallback: '2027-03-06' });
    const text = container.querySelector('.text')!;
    expect(text.textContent).toBe(formatDay('2027-03-06', 'long'));
    expect(text.classList.contains('empty')).toBe(false);
    // Die Auswahl öffnet im richtigen Monat; zu leeren gibt es nichts.
    expect((screen.getByLabelText('Frist') as HTMLInputElement).value).toBe('2027-03-06');
    expect(screen.queryByRole('button', { name: 'Leeren' })).toBeNull();
  });

  it('zieht den eingetragenen Wert der Vorgabe vor', () => {
    render(DateField, { label: 'Frist', value: '2027-04-01', fallback: '2027-03-06' });
    expect((screen.getByLabelText('Frist') as HTMLInputElement).value).toBe('2027-04-01');
    expect(screen.getByRole('button', { name: 'Leeren' })).toBeTruthy();
  });
});

describe('Sheet', () => {
  it('öffnet, speichert über den Hauptknopf und schließt', async () => {
    render(SheetHarness);
    expect(screen.queryByText('Inhalt')).toBeNull();
    await fireEvent.click(screen.getByRole('button', { name: 'Öffnen' }));
    expect(screen.getByText('Inhalt')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Titel');
    await fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    expect(screen.getByTestId('saved').textContent).toBe('1');
    expect(screen.queryByText('Inhalt')).toBeNull();
  });

  it('schließt über „Abbrechen“ ohne zu speichern', async () => {
    render(SheetHarness);
    await fireEvent.click(screen.getByRole('button', { name: 'Öffnen' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }));
    expect(screen.getByTestId('saved').textContent).toBe('0');
    expect(screen.queryByText('Inhalt')).toBeNull();
  });
});

describe('Sheet: Fokus', () => {
  const content = createRawSnippet(() => ({ render: () => '<p>Inhalt</p>' }));

  it('gibt den Fokus beim Entfernen an das Element zurück, das ihn beim Öffnen hatte', () => {
    const opener = document.createElement('button');
    document.body.append(opener);
    opener.focus();
    const view = render(Sheet, { open: true, title: 'Titel', onclose: () => undefined, children: content });
    // Im Sheet liegt der Fokus woanders (hier: auf dem Titel).
    (view.getByRole('heading', { level: 2 }) as HTMLElement).focus();
    expect(document.activeElement).not.toBe(opener);

    view.unmount();
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });

  it('fokussiert nichts, wenn das öffnende Element inzwischen entfernt wurde', () => {
    const opener = document.createElement('button');
    document.body.append(opener);
    opener.focus();
    const view = render(Sheet, { open: true, title: 'Titel', onclose: () => undefined, children: content });
    opener.remove();
    view.unmount();
    expect(document.activeElement).toBe(document.body);
  });
});

describe('Kategorie-Feld', () => {
  it('legt mit Enter an, mit dem bloßen Verlassen des Felds aber nichts', async () => {
    await store.init({ dbName: 'category-field' });
    const value: string | undefined = undefined;
    render(CategoryField, { value });
    await fireEvent.change(screen.getByLabelText('Kategorie'), { target: { value: '\u0000new' } });
    const input = screen.getByPlaceholderText('Neue Kategorie …') as HTMLInputElement;
    input.focus();
    await fireEvent.input(input, { target: { value: 'Saal Süd' } });
    await fireEvent.blur(input);
    expect(store.list('category')).toEqual([]);
    // Das Feld bleibt mit dem getippten Namen stehen.
    expect((screen.getByPlaceholderText('Neue Kategorie …') as HTMLInputElement).value).toBe('Saal Süd');

    await fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(store.list('category').map((category) => category.name)).toEqual(['Saal Süd']));
    expect(screen.queryByPlaceholderText('Neue Kategorie …')).toBeNull();
  });
});
