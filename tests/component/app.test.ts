import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../src/App.svelte';
import { start, watchKeyboard } from '../../src/lib/app';
import { store } from '../../src/lib/db/store.svelte';
import { t } from '../../src/lib/i18n/index.svelte';
import { currentPage, resetNav } from '../../src/lib/ui/nav.svelte';
import { showToast, toast } from '../../src/lib/ui/toast.svelte';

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

describe('Navigation und Hinweise', () => {
  afterEach(() => resetNav());

  const scroller = () => document.querySelector<HTMLElement>('.screen > [data-scroll]')!;
  const tab = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

  it('kehrt mit „Zurück“ und beim Tab-Wechsel an dieselbe Stelle zurück, eine neue Seite beginnt oben', async () => {
    render(App);
    scroller().scrollTop = 420;
    await tab('Einstellungen öffnen');
    expect(scroller().scrollTop).toBe(0);
    await tab('Zurück');
    expect(scroller().scrollTop).toBe(420);

    await tab('Gäste');
    expect(scroller().scrollTop).toBe(0);
    await tab('Übersicht');
    expect(scroller().scrollTop).toBe(420);

    // Ein Tipp auf den aktiven Tab führt dagegen an den Anfang.
    await tab('Einstellungen öffnen');
    await tab('Übersicht');
    expect(scroller().scrollTop).toBe(0);
  });

  it('schließt den Hinweis mit dem Tippen auf seine Aktion', async () => {
    render(App);
    const action = vi.fn();
    showToast('Erledigt', 'Rückgängig', action);
    await fireEvent.click(await screen.findByRole('button', { name: 'Rückgängig' }));
    expect(action).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.queryByText('Erledigt')).toBeNull());
  });

  it('lässt einen langen Hinweis so lange stehen, wie das Lesen dauert', () => {
    vi.useFakeTimers();
    showToast('Gespeichert');
    vi.advanceTimersByTime(2600);
    expect(toast.current).toBeUndefined();
    showToast('x'.repeat(70));
    vi.advanceTimersByTime(4800);
    expect(toast.current).toBeDefined();
    vi.advanceTimersByTime(200);
    expect(toast.current).toBeUndefined();
    vi.useRealTimers();
  });

  it('Wischen vom linken Rand führt zurück, aber nicht aus einem offenen Formular heraus', async () => {
    render(App);
    await tab('Einstellungen öffnen');
    const swipe = async (target: Element) => {
      await fireEvent.touchStart(target, { touches: [{ clientX: 10, clientY: 300 }] });
      await fireEvent.touchEnd(target, { changedTouches: [{ clientX: 160, clientY: 305 }] });
    };
    await tab(t('settings.wedding.edit'));
    const dialog = screen.getByRole('dialog');
    await swipe(dialog.querySelector('input')!);
    expect(screen.getByRole('dialog')).toBe(dialog);
    expect(currentPage()?.name).toBe('settings');
    await fireEvent.click(within(dialog).getByRole('button', { name: 'Abbrechen' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await swipe(scroller());
    expect(currentPage()).toBeUndefined();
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
