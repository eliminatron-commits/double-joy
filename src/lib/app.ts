// Start der App: Speicher öffnen, Sprache setzen.

import { store } from './db/store.svelte';
import { applyLocale, detectLocale, type Locale } from './i18n/index.svelte';

export async function start(): Promise<void> {
  // Die Sprache des Geräts gilt, bis der Speicher die gewählte Sprache liefert.
  applyLocale(detectLocale());
  await store.init();
  if (store.meta.locale) applyLocale(store.meta.locale);
  watchKeyboard();
}

export async function setLocale(locale: Locale): Promise<void> {
  applyLocale(locale);
  await store.setMeta('locale', locale);
}

/** Blendet die Tab-Leiste aus, solange ein Eingabefeld den Fokus hat (iOS-Tastatur). */
function watchKeyboard(): void {
  const isTextEntry = (target: EventTarget | null): boolean => {
    if (target instanceof HTMLTextAreaElement) return true;
    if (target instanceof HTMLInputElement) {
      return !['checkbox', 'radio', 'button', 'submit', 'file', 'range'].includes(target.type);
    }
    return false;
  };
  document.addEventListener('focusin', (event) => {
    if (isTextEntry(event.target)) document.body.classList.add('keyboard-open');
  });
  document.addEventListener('focusout', () => {
    document.body.classList.remove('keyboard-open');
  });
}
