// Die erste Nachricht an einen Dienstleister. Sie hat eine eigene Sprache, unabhängig vom Gerät: Wer kein
// Vietnamesisch kann, schickt trotzdem eine vietnamesische Anfrage – und umgekehrt.

import { formatDay, formatNumber } from '../../lib/i18n/format';
import { inLocale, t, tn, type Locale } from '../../lib/i18n/index.svelte';
import { formatLunar } from '../../lib/lunar/format';
import type { Headcount } from '../../lib/model/headcount';
import { mailLink } from '../../lib/model/selectors';
import type { Day } from '../../lib/model/types';
import {
  AREA_QUESTIONS,
  GENERAL_QUESTIONS,
  PRICE_QUESTIONS,
  type InquiryQuestion,
} from '../../lib/template/inquiry';

const areaQuestions = (tpl: string | undefined): readonly InquiryQuestion[] => (tpl && AREA_QUESTIONS[tpl]) || [];

/** Die Fragen zur Auswahl, in der Reihenfolge der Nachricht: erst der Termin, dann der Bereich, zuletzt das Geld. */
export function questionsFor(tpl: string | undefined): InquiryQuestion[] {
  const [first, ...rest] = GENERAL_QUESTIONS;
  return [first, ...areaQuestions(tpl), ...rest];
}

/** Vorgewählt: alles zum Bereich und was jede erste Anfrage klären muss. */
export function preselectedFor(tpl: string | undefined): InquiryQuestion[] {
  const own = areaQuestions(tpl);
  return [
    // Eine Druckerei muss am Hochzeitstag nicht frei sein.
    ...(tpl === 'invitations' ? [] : (['available'] as const)),
    ...own,
    ...(own.some((key) => PRICE_QUESTIONS.includes(key)) ? [] : (['price'] as const)),
    'deposit',
  ];
}

export interface InquiryInput {
  language: Locale;
  /** „Eins & Zwei“ oder ein einzelner Name. */
  names?: string;
  /** Beide Namen stehen fest. Mit nur einem hieße es sonst „wir sind Eins“. */
  both?: boolean;
  date?: Day;
  place?: string;
  head: Pick<Headcount, 'expected' | 'tables'>;
  questions: readonly InquiryQuestion[];
  /** Mit dem Hinweis, dass das Paar in Deutschland ist. */
  inGermany: boolean;
}

function dayText(date: Day, language: Locale): string {
  const day = formatDay(date, 'full');
  // Vietnamesische Anbieter planen nach beiden Kalendern; deutschen sagt der Mondtag nichts.
  return language === 'vi' ? t('vendors.inquiry.message.dayWithLunar', { date: day, lunar: formatLunar(date) }) : day;
}

function introduction({ language, names, both, date, place, head }: InquiryInput): string {
  const sentences = [
    names && both ? t('vendors.inquiry.message.names', { names }) : t('vendors.inquiry.message.noNames'),
    date ? t('vendors.inquiry.message.day', { date: dayText(date, language) }) : t('vendors.inquiry.message.noDay'),
  ];
  if (place?.trim()) sentences.push(t('vendors.inquiry.message.place', { place: place.trim() }));
  if (head.expected > 0) {
    const tables = tn('vendors.inquiry.message.tables', head.tables, { n: formatNumber(head.tables) });
    sentences.push(tn('vendors.inquiry.message.guests', head.expected, { n: formatNumber(head.expected), tables }));
  }
  return sentences.join(' ');
}

/** Ohne Hochzeitstag fragt niemand, ob „dieser Tag“ noch frei ist. */
function askText(key: InquiryQuestion, date: Day | undefined): string {
  return key === 'available' && !date ? t('vendors.inquiry.message.availableNoDay') : t(`vendors.inquiry.questions.${key}.ask`);
}

export function inquiryText(input: InquiryInput): string {
  const { language, names, date, questions, inGermany } = input;
  return inLocale(language, () => {
    const paragraphs = [t('vendors.inquiry.message.greeting'), introduction(input)];
    if (questions.length > 0) {
      const asks = questions.map((key) => `– ${askText(key, date)}`);
      paragraphs.push([t('vendors.inquiry.message.questions'), ...asks].join('\n'));
    }
    if (inGermany) paragraphs.push(t('vendors.inquiry.message.inGermany'));
    paragraphs.push([t('vendors.inquiry.message.closing'), names].filter(Boolean).join('\n'));
    return paragraphs.join('\n\n');
  });
}

/** Fertige E-Mail mit Betreff und Text; undefined ohne gültige Adresse. */
export function inquiryMail(email: string, text: string, language: Locale): string | undefined {
  const link = mailLink(email);
  if (!link) return undefined;
  const subject = inLocale(language, () => t('vendors.inquiry.message.subject'));
  // Kein URLSearchParams: Es schreibt Leerzeichen als „+“, und Mail-Apps zeigen das Pluszeichen an.
  // Zeilenumbrüche verlangt mailto als CR LF.
  return `${link}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text.replace(/\n/g, '\r\n'))}`;
}
