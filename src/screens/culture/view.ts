// Was die Seite „Bräuche und Sätze“ aus den Inhalten macht: Lernrichtung, Schriftgröße, Verweise.

import { sortEvents } from '../../lib/model/program';
import type { EventRecord, WeddingRecord } from '../../lib/model/types';
import type { CustomKey, Phrase } from '../../lib/template/culture';
import { PROGRAM_TEMPLATE } from '../../lib/template/program';

type Language = 'de' | 'vi';

export interface PhraseView {
  /** Der Satz, den man lernen will, und seine Sprache. */
  text: string;
  lang: Language;
  /** Derselbe Satz in der eigenen Sprache. */
  meaning: string;
  meaningLang: Language;
  /** Aussprachehilfe; es gibt sie nur für vietnamesische Sätze. */
  say?: string;
}

/** Gelernt wird immer die andere Sprache: auf einem deutschen Gerät Vietnamesisch und umgekehrt. */
export function phraseView(phrase: Phrase, locale: Language): PhraseView {
  if (locale === 'de') return { text: phrase.vi, lang: 'vi', meaning: phrase.de, meaningLang: 'de', say: phrase.say };
  const german = phrase.toGermans ?? phrase;
  return { text: german.de, lang: 'de', meaning: german.vi, meaningLang: 'vi' };
}

/** Breite eines Zeichens der Schmuckschrift im Verhältnis zur Schriftgröße, großzügig gerechnet. */
const CHAR_WIDTH = 0.52;

/** Schriftgröße der Großanzeige: `rem` nach der Länge des Satzes, `em` ist die Breite des längsten Worts. */
export function bigType(text: string): { rem: number; em: number } {
  const longest = Math.max(...text.split(/\s+/).map((word) => word.length));
  const { length } = text;
  const rem = length <= 10 ? 7 : length <= 18 ? 5.5 : length <= 30 ? 4.75 : 4;
  return { rem, em: longest * CHAR_WIDTH };
}

/** „Lễ ăn hỏi: die traditionelle Verlobung“ hat einen Namen und eine Erklärung. */
export function splitTitle(title: string): { name: string; gloss?: string } {
  const at = title.indexOf(': ');
  return at < 0 ? { name: title } : { name: title.slice(0, at), gloss: title.slice(at + 2) };
}

/** Die eigenen Programmpunkte zu einem Brauch. Mit eigenem Titel meint ein Punkt vielleicht etwas anderes. */
export function eventsFor(
  custom: CustomKey,
  events: readonly EventRecord[],
  wedding: Pick<WeddingRecord, 'date'> | undefined,
): EventRecord[] {
  const keys = new Set<string>(PROGRAM_TEMPLATE.filter((entry) => entry.custom === custom).map((entry) => entry.key));
  return sortEvents(
    events.filter((event) => event.tpl !== undefined && keys.has(event.tpl) && event.title.trim() === ''),
    wedding,
  );
}
