// Unterlagen, Bräuche und Sätze als durchsuchbare Einträge.

import { papers, paperTitle } from '../../lib/data.svelte';
import { store } from '../../lib/db/store.svelte';
import { t, type TextKey } from '../../lib/i18n/index.svelte';
import { OFFICE_ID } from '../../lib/model/ids';
import type { GuideEntry } from '../../lib/model/search';
import { CUSTOMS, PHRASES } from '../../lib/template/culture';
import { phraseView } from '../culture/view';

/** Mitgelieferte und eigene Unterlagen samt Notiz, dazu das Standesamt des Paars. */
export function paperEntries(): GuideEntry[] {
  const office = store.get('paper', OFFICE_ID);
  return [
    ...papers().map((paper) => ({
      id: paper.id,
      title: paperTitle(paper),
      texts: [
        paper.key && t(`papers.items.${paper.key}.about` as TextKey),
        paper.key && t(`papers.items.${paper.key}.tip` as TextKey),
        paper.note,
      ],
      updatedAt: store.get('paper', paper.id)?.updatedAt,
    })),
    ...(office ? [{ id: office.id, title: office.title || t('papers.office.title'), texts: [office.note], updatedAt: office.updatedAt }] : []),
  ];
}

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
