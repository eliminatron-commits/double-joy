// Was auf einer Einladungskarte steht. Die Karte hat eine eigene Sprache, unabhängig vom Gerät.

import { formatDayIntl } from '../i18n/format';
import { inLocale, t, type Locale, type TextKey } from '../i18n/index.svelte';
import { formatLunar } from '../lunar/format';
import type { Day, EventRecord, GuestRecord, Time } from '../model/types';

export const OCCASIONS = ['save', 'invite', 'thanks'] as const;
export type Occasion = (typeof OCCASIONS)[number];

export const MOTIFS = ['bay', 'lotus', 'drum'] as const;
export type Motif = (typeof MOTIFS)[number];

/** In welcher Sprache die Karte spricht; „both“ stellt Vietnamesisch voran, wie auf gedruckten Karten. */
export const CARD_LANGUAGES = ['vi', 'de', 'both'] as const;
export type CardLanguage = (typeof CARD_LANGUAGES)[number];

export const COMPANY = ['alone', 'companion', 'family'] as const;
export type Company = (typeof COMPANY)[number];

export interface CardInput {
  occasion: Occasion;
  language: CardLanguage;
  /** Namen des Paars; fehlende entfallen. */
  names: readonly string[];
  date?: Day;
  place?: string;
  /** Programmpunkt, zu dem geladen wird; liefert Uhrzeit, Titel und Ort. */
  event?: Pick<EventRecord, 'title' | 'tpl' | 'start' | 'place'>;
  guest?: { name: string; company: Company };
  replyBy?: Day;
}

/** Eine Aussage in der Hauptsprache, bei zweisprachigen Karten mit Übersetzung darunter. */
export interface CardLine {
  main: string;
  second?: string;
}

export interface CardText {
  intro: CardLine;
  /** Angesprochener Gast; auf zweisprachigen Karten nur einmal, in der Hauptsprache. */
  guest?: string;
  lead: CardLine;
  names: string[];
  date?: CardLine;
  /** Monddatum, wie es auf vietnamesischen Karten immer dabeisteht. */
  lunar?: string;
  /** Uhrzeit und Anlass. */
  when?: CardLine;
  place?: string;
  reply?: CardLine;
  /** Schlusssatz, nur in der Hauptsprache. */
  closing?: string;
}

const upperFirst = (text: string): string => text.charAt(0).toLocaleUpperCase() + text.slice(1);

export function cardText(input: CardInput): CardText {
  const [main, second]: [Locale, Locale?] =
    input.language === 'both' ? ['vi', 'de'] : [input.language];
  const line = (make: (locale: Locale) => string): CardLine => ({
    main: inLocale(main, () => make(main)),
    ...(second ? { second: inLocale(second, () => make(second)) } : {}),
  });
  const { occasion, date, event, guest } = input;
  const text = (key: string) => t(`cards.text.${occasion}.${key}` as TextKey);
  const invites = occasion === 'invite';
  const title = (): string =>
    event?.title.trim() ? event.title : event?.tpl ? t(`program.events.${event.tpl}.title` as TextKey) : '';

  const result: CardText = {
    intro: line(() => text('intro')),
    lead: line(() => text('lead')),
    names: input.names.map((name) => name.trim()).filter(Boolean),
  };
  if (guest) {
    result.guest = inLocale(main, () => t(`cards.text.company.${guest.company}`, { name: guest.name }));
  } else if (invites) {
    // „Trân trọng kính mời“ verlangt eine Anrede; ohne Namen steht dort „quý khách“.
    result.intro = line(() => t('cards.text.introAny'));
  }
  if (date && occasion !== 'thanks') {
    result.date = line(() => upperFirst(formatDayIntl(date, 'full')));
    result.lunar = inLocale(main, () => t('cards.text.lunar', { date: formatLunar(date, 'long') }));
  } else if (date) {
    result.date = line(() => formatDayIntl(date, 'long'));
  }
  if (invites && event?.start) {
    const start: Time = event.start;
    result.when = line(() => t('cards.text.when', { event: title(), time: start }));
  }
  const place = (invites && event?.place.trim()) || input.place?.trim();
  if (place && occasion !== 'thanks') result.place = place;
  if (invites && input.replyBy) {
    const replyBy = input.replyBy;
    result.reply = line(() => t('cards.text.reply', { date: formatDayIntl(replyBy, 'long') }));
  }
  if (occasion !== 'thanks') result.closing = inLocale(main, () => text('closing'));
  return result;
}

/** Vorschlag für die Anrede: allein, zu zweit oder als Familie. */
export function suggestCompany(guest: Pick<GuestRecord, 'companions'>): Company {
  if (guest.companions === 0) return 'alone';
  return guest.companions === 1 ? 'companion' : 'family';
}

/** Vorschlag für die Sprache: Wer aus Deutschland anreist, bekommt eine deutsche Karte. */
export function suggestLanguage(guest: Pick<GuestRecord, 'fromGermany'> | undefined): CardLanguage {
  if (!guest) return 'both';
  return guest.fromGermany ? 'de' : 'vi';
}

/** Dateiname ohne Zeichen, an denen Dateisysteme oder Messenger scheitern. */
export function cardFileName(base: string, guest: string | undefined): string {
  const slug = (guest ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[đĐ]/g, 'd')
    .replace(/ß/g, 'ss')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  return slug ? `${base}-${slug}.jpg` : `${base}.jpg`;
}
