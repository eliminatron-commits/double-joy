import { INTL_LOCALE } from '../../lib/i18n/index.svelte';
import { speak } from '../../lib/speech';
import type { PhraseView } from './view';

/** Liest den Satz in seiner eigenen Sprache vor. */
export function say({ text, lang }: PhraseView): void {
  speak(text, INTL_LOCALE[lang]);
}
