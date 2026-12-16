// Start der App: Speicher öffnen, Sprache setzen.

import { startClock } from './clock.svelte';
import { store } from './db/store.svelte';
import { applyLocale, detectLocale, type Locale } from './i18n/index.svelte';
import { initUpdates } from './pwa/update.svelte';
import { startRates } from './rates/rates.svelte';
import { sync } from './sync/engine.svelte';

export async function start(): Promise<void> {
  // Die Sprache des Geräts gilt, bis der Speicher die gewählte Sprache liefert.
  applyLocale(detectLocale());
  // Die Update-Suche hängt nicht am Speicher: Auch wenn der Start scheitert, kommt eine Korrektur an.
  void initUpdates();
  await store.init();
  if (store.meta.locale) applyLocale(store.meta.locale);
  watchKeyboard();
  startClock();
  startRates();
  // Ein Fehler beim Start des Abgleichs darf die App nicht aufhalten; sie arbeitet lokal weiter.
  if (store.ready) void sync.start().catch(() => undefined);
  // In der installierten App gewährt iOS dauerhaften Speicher ohne Rückfrage.
  void navigator.storage?.persist?.().catch(() => false);
}

export async function setLocale(locale: Locale): Promise<void> {
  applyLocale(locale);
  await store.setMeta('locale', locale);
}

/** Blendet die Tab-Leiste aus, solange ein Eingabefeld den Fokus hat (iOS-Tastatur). */
export function watchKeyboard(): void {
  const isTextEntry = (target: EventTarget | null): boolean => {
    if (target instanceof HTMLTextAreaElement) return true;
    if (target instanceof HTMLInputElement) {
      // Datums- und Zeitfelder öffnen eine Auswahl, keine Tastatur – und behalten danach den Fokus.
      return ![
        'checkbox', 'radio', 'button', 'submit', 'file', 'range', 'color',
        'date', 'time', 'datetime-local', 'month', 'week',
      ].includes(target.type);
    }
    return false;
  };
  const show = (open: boolean): void => {
    document.body.classList.toggle('keyboard-open', open);
  };
  document.addEventListener('focusin', (event) => show(isTextEntry(event.target)));
  document.addEventListener('focusout', () => show(false));
  // WebKit meldet kein focusout, wenn das fokussierte Feld aus dem Dokument entfernt wird (z. B. Enter
  // in „Neue Kategorie“). Dann zählt der tatsächliche Fokus bei der nächsten Berührung.
  const reassess = (): void => show(isTextEntry(document.activeElement));
  document.addEventListener('pointerdown', reassess, true);
  document.addEventListener('click', reassess, true);
}
