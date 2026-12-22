// ENTWURF – vom Auftraggeber noch gegenzulesen (Aufgaben, Fristen, Kategorien, deutsche und
// vietnamesische Texte). Korrekturen sind normale Änderungen an dieser Liste und den Sprachdateien
// `i18n/de/template.ts` und `i18n/vi/template.ts`. Keine Rechtsberatung: Hinweise zu Visum und
// Eheschließung sind bewusst allgemein formuliert.
//
// Die Texte stehen nicht hier, sondern in den Sprachdateien unter `template.tasks.<key>` und
// `template.categories.<key>`; gespeichert wird nur der Schlüssel (`tpl`).

import type { CategoryRecord } from '../model/types';

export interface TemplateCategory {
  key: string;
  order: number;
}

export interface TemplateTask {
  key: string;
  /** Abstand zum Hochzeitsdatum in Tagen (negativ = davor); ohne Angabe hat die Aufgabe keine Frist. */
  offsetDays?: number;
  /** Schlüssel einer Vorlagen-Kategorie. */
  category?: string;
}

export const TEMPLATE_CATEGORIES: readonly TemplateCategory[] = [
  { key: 'venue', order: 1 },
  { key: 'catering', order: 2 },
  { key: 'attire', order: 3 },
  { key: 'photoVideo', order: 4 },
  { key: 'music', order: 5 },
  { key: 'decoration', order: 6 },
  { key: 'traditions', order: 7 },
  { key: 'travel', order: 8 },
  { key: 'invitations', order: 9 },
  { key: 'other', order: 10 },
];

/**
 * Wo die Kategorien der Vorlage in der Reihenfolge beginnen. Eigene Kategorien behalten ihren Platz, die Vorlage
 * folgt dahinter. Stehen schon welche der Vorlage da, reihen sich die fehlenden an ihrem Platz ein.
 */
export function templateOrderBase(categories: readonly CategoryRecord[]): number {
  for (const { tpl, order } of categories) {
    const known = TEMPLATE_CATEGORIES.find(({ key }) => key === tpl);
    if (known) return order - known.order;
  }
  return Math.max(0, ...categories.map((category) => category.order));
}

export const TEMPLATE_TASKS: readonly TemplateTask[] = [
  // Ohne Frist: Sie hinge sonst am Datum, das diese Aufgabe erst festlegt.
  { key: 'weddingDate', category: 'other' },
  { key: 'budgetFrame', offsetDays: -548, category: 'other' },
  { key: 'guestListDraft', offsetDays: -545, category: 'other' },
  { key: 'venue', offsetDays: -540, category: 'venue' },
  { key: 'photoVideo', offsetDays: -420, category: 'photoVideo' },
  { key: 'catering', offsetDays: -400, category: 'catering' },
  { key: 'musicMc', offsetDays: -380, category: 'music' },
  { key: 'saveTheDate', offsetDays: -365, category: 'invitations' },
  { key: 'betrothalPlan', offsetDays: -330, category: 'traditions' },
  { key: 'flightsInfo', offsetDays: -330, category: 'travel' },
  { key: 'visaInfo', offsetDays: -300, category: 'travel' },
  { key: 'accommodation', offsetDays: -300, category: 'travel' },
  { key: 'aoDai', offsetDays: -270, category: 'attire' },
  { key: 'decorationFlowers', offsetDays: -270, category: 'decoration' },
  { key: 'suitDress', offsetDays: -240, category: 'attire' },
  { key: 'marriagePaperwork', offsetDays: -240, category: 'other' },
  { key: 'invitationsDesign', offsetDays: -210, category: 'invitations' },
  { key: 'rings', offsetDays: -180, category: 'attire' },
  { key: 'menuTasting', offsetDays: -120, category: 'catering' },
  { key: 'invitationsSend', offsetDays: -120, category: 'invitations' },
  { key: 'marriageRegistration', offsetDays: -120, category: 'other' },
  { key: 'hairMakeup', offsetDays: -90, category: 'attire' },
  { key: 'teaCeremony', offsetDays: -90, category: 'traditions' },
  { key: 'transport', offsetDays: -90, category: 'travel' },
  { key: 'betrothalGifts', offsetDays: -75, category: 'traditions' },
  { key: 'ceremonyProgram', offsetDays: -60, category: 'traditions' },
  { key: 'seatingPlan', offsetDays: -45, category: 'other' },
  { key: 'giftBox', offsetDays: -30, category: 'traditions' },
  { key: 'finalHeadcount', offsetDays: -21, category: 'catering' },
  { key: 'finalPayments', offsetDays: -14, category: 'other' },
  { key: 'emergencyKit', offsetDays: -7, category: 'other' },
  { key: 'thankYou', offsetDays: 7, category: 'other' },
  { key: 'marriageRecognition', offsetDays: 14, category: 'other' },
];
