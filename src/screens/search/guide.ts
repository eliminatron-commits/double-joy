// Bräuche und Sätze als durchsuchbare Einträge.

import { t } from '../../lib/i18n/index.svelte';
import type { GuideEntry } from '../../lib/model/search';
import { CUSTOMS, PHRASES } from '../../lib/template/culture';
import { phraseView } from '../culture/view';

export function customEntries(): GuideEntry[] {
  return CUSTOMS.map(({ key }) => ({
    id: key,
    title: t(`culture.customs.${key}.title`),
    texts: [t(`culture.customs.${key}.summary`), t(`culture.customs.${key}.body`), t(`culture.customs.${key}.tip`)],
  }));
}

/** Titel ist der Satz, den man lernen will; gesucht wird meist nach seiner Bedeutung. */
export function phraseEntries(locale: 'de' | 'vi'): GuideEntry[] {
  return PHRASES.map((phrase) => {
    const { text, meaning } = phraseView(phrase, locale);
    return { id: phrase.key, title: text, texts: [meaning, phrase.note && t(`culture.phraseNotes.${phrase.note}`)] };
  });
}

export function meaningOf(id: string, locale: 'de' | 'vi'): string | undefined {
  const phrase = PHRASES.find((entry) => entry.key === id);
  return phrase && phraseView(phrase, locale).meaning;
}
