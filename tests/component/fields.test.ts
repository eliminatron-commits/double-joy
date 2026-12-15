import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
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

  it('meldet ungültige Eingaben nach dem Verlassen', async () => {
    render(AmountHarness);
    const input = screen.getByLabelText('Betrag') as HTMLInputElement;
    await fireEvent.input(input, { target: { value: 'abc' } });
    await fireEvent.blur(input);
    expect(screen.getByRole('alert').textContent).toBe('Bitte einen gültigen Betrag eingeben');
    expect(screen.getByTestId('amount').textContent).toBe('null');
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
