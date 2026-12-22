// ENTWURF – vom Auftraggeber noch gegenzulesen. Welche Fragen eine Anfrage an einen Dienstleister stellen kann,
// je Vorlagen-Kategorie. Die Texte stehen unter `vendors.inquiry.questions.<key>`: `label` zum Auswählen in der
// Sprache der App, `ask` als Satz in der Sprache der Nachricht.

import type { vendors as de } from '../i18n/de/vendors';

export type InquiryQuestion = keyof typeof de.inquiry.questions;

/** Passen zu jedem Dienstleister. */
export const GENERAL_QUESTIONS = ['available', 'price', 'deposit', 'cancel', 'transfer'] as const satisfies readonly InquiryQuestion[];

/** Bereichsfragen, die selbst nach dem Preis fragen; die allgemeine Preisfrage wäre daneben doppelt. */
export const PRICE_QUESTIONS: readonly InquiryQuestion[] = ['perTable', 'menus', 'rentOrBuy'];

/** Fragen je Bereich; „Sonstiges“ und eigene Kategorien haben keine. */
export const AREA_QUESTIONS: Readonly<Record<string, readonly InquiryQuestion[]>> = {
  venue: ['tables', 'perTable', 'hallIncluded', 'ownVendors', 'hallHours', 'visit'],
  catering: ['menus', 'vegetarian', 'mild', 'drinks', 'tasting', 'finalCount'],
  attire: ['rentOrBuy', 'tailoring', 'fittings', 'sizes', 'families'],
  photoVideo: ['coverage', 'crew', 'pictures', 'originals', 'preWedding', 'samples'],
  music: ['lineup', 'host', 'gear', 'wishes', 'playtime'],
  decoration: ['scope', 'freshFlowers', 'setUp', 'portfolio', 'brideHome'],
  traditions: ['giftTrays', 'carriers', 'morningDelivery', 'altar'],
  travel: ['groupRate', 'shuttle', 'hold'],
  invitations: ['bilingual', 'printTime', 'minimum', 'shipping', 'digital'],
};
