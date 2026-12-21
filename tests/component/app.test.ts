import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../../src/App.svelte';
import { start, watchKeyboard } from '../../src/lib/app';
import { store } from '../../src/lib/db/store.svelte';

let n = 0;

beforeEach(async () => {
  n += 1;
  await store.init({ dbName: `component-app-${n}` });
});

describe('App-Gerüst', () => {
  it('zeigt fünf Tabs und wechselt zwischen ihnen', async () => {
    render(App);
    const tabs = screen.getAllByRole('button').filter((button) => button.hasAttribute('data-tab'));
    expect(tabs.map((tab) => tab.textContent?.trim())).toEqual([
      'Übersicht',
      'Aufgaben',
      'Budget',
      'Dienstleister',
      'Gäste',
    ]);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Double Joy');
    await fireEvent.click(screen.getByRole('button', { name: 'Gäste' }));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Gäste');
    expect(screen.getByRole('button', { name: 'Gäste' }).getAttribute('aria-current')).toBe('page');
  });

  it('schaltet die Sprache ohne Neuladen um und merkt sie sich', async () => {
    render(App);
    await fireEvent.click(screen.getByRole('button', { name: 'Einstellungen öffnen' }));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Einstellungen');

    await fireEvent.click(screen.getByRole('radio', { name: 'Tiếng Việt' }));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Cài đặt');
    expect(screen.getByRole('button', { name: 'Khách mời' })).toBeTruthy();
    expect(document.documentElement.lang).toBe('vi');
    expect(store.meta.locale).toBe('vi');

    await fireEvent.click(screen.getByRole('radio', { name: 'Deutsch' }));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Einstellungen');
    expect(document.documentElement.lang).toBe('de');
  });

  it('führt mit „Zurück“ zur Startseite des Tabs', async () => {
    render(App);
    await fireEvent.click(screen.getByRole('button', { name: 'Einstellungen öffnen' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Zurück' }));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Double Joy');
  });

  it('übernimmt beim Start die gespeicherte Sprache', async () => {
    await store.setMeta('locale', 'vi');
    store.close();
    // start() öffnet die Standard-Datenbank; hier zählt nur die Reihenfolge Gerät → Speicher.
    await start();
    await store.init({ dbName: `component-app-${n}` });
    expect(store.meta.locale).toBe('vi');
  });
});

describe('Tab-Leiste und Tastatur', () => {
  // Der Hörer hängt am Dokument und bleibt über Tests hinweg; ein einziger genügt.
  watchKeyboard();

  const open = () => document.body.classList.contains('keyboard-open');

  it('blendet beim Fokus auf ein Texteingabefeld aus und nach dem Verlassen wieder ein', async () => {
    const input = document.createElement('input');
    const box = document.createElement('input');
    box.type = 'checkbox';
    document.body.append(input, box);
    input.focus();
    expect(open()).toBe(true);
    // Nicht schon beim Drücken: Sonst rückt der Knopf unter dem Finger weg, bevor er losgelassen wird.
    box.focus();
    expect(open()).toBe(true);
    await waitFor(() => expect(open()).toBe(false));
    input.remove();
    box.remove();
  });

  it('blendet wieder ein, wenn das fokussierte Feld entfernt wurde und kein focusout kam', async () => {
    const input = document.createElement('input');
    document.body.append(input);
    input.focus();
    expect(open()).toBe(true);

    // WebKit meldet beim Entfernen des fokussierten Felds kein focusout; jsdom ebenso.
    input.remove();
    expect(open()).toBe(true);
    await fireEvent.pointerDown(document.body);
    await fireEvent.pointerUp(document.body);
    await waitFor(() => expect(open()).toBe(false));
  });

  it('von Feld zu Feld bleibt sie weg, ohne kurz aufzublitzen', async () => {
    const [first, second] = [document.createElement('input'), document.createElement('input')];
    document.body.append(first, second);
    first.focus();
    second.focus();
    await new Promise((resolve) => setTimeout(resolve, 160));
    expect(open()).toBe(true);
    first.remove();
    second.blur();
    second.remove();
    await waitFor(() => expect(open()).toBe(false));
  });
});
