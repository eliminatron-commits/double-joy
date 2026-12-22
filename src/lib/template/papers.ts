// Was das Standesamt für eine Ehe zwischen einer Person mit deutschem und einer mit vietnamesischem Pass verlangt,
// nach dem Merkblatt eines deutschen Standesamts. Die Texte stehen unter `papers.items` und `papers.steps`.

import type { papers as texts } from '../i18n/de/papers';
import type { PaperTemplate } from '../model/papers';

export type PaperKey = keyof typeof texts.items;
export type PaperStepKey = keyof typeof texts.steps;
/** Schritte mit einem Termin beim Standesamt. */
export type PaperEventKey = keyof typeof texts.events;

type Template = PaperTemplate & { key: PaperKey; steps: readonly PaperStepKey[]; event?: PaperEventKey };

/** Vorbeglaubigung vor Legalisation: Die deutsche Vertretung nimmt nur Urkunden an, die Vietnam beglaubigt hat. */
const FROM_VIETNAM = ['obtained', 'precertified', 'legalised', 'translated'] as const;

/** Unterlagen in der Reihenfolge der Seite, danach die Schritte beim Standesamt in ihrer zeitlichen Folge. */
export const PAPERS: readonly Template[] = [
  { key: 'application', group: 'forms', need: 'original', steps: ['filled'] },
  { key: 'courtCosts', group: 'forms', need: 'original', steps: ['signed'] },
  { key: 'idCard', group: 'german', need: 'copy', steps: ['copied'] },
  { key: 'birthGerman', group: 'german', need: 'original', steps: ['obtained'] },
  { key: 'passport', group: 'vietnamese', need: 'copy', steps: ['copied'] },
  { key: 'residence', group: 'vietnamese', need: 'copy', steps: ['copied'] },
  { key: 'birthVietnam', group: 'vietnamese', need: 'original', steps: FROM_VIETNAM, abroad: true },
  { key: 'single', group: 'vietnamese', need: 'original', steps: FROM_VIETNAM, abroad: true },
  { key: 'consular', group: 'vietnamese', need: 'original', steps: ['obtained', 'translated'] },
  { key: 'handIn', group: 'office', steps: ['handedIn'] },
  { key: 'registration', group: 'office', steps: ['registered'], event: 'registration' },
  { key: 'exemption', group: 'office', steps: ['granted'], expires: true },
  { key: 'clearance', group: 'office', steps: ['cleared'], expires: true },
  { key: 'ceremony', group: 'office', steps: ['married'], event: 'ceremony' },
];

/** Merkblatt der deutschen Vertretungen in Vietnam zur Legalisation, je Sprache. */
export const LEGALISATION_LINKS = {
  de: 'https://vietnam.diplo.de/vn-de/service/2489762-2489762',
  vi: 'https://vietnam.diplo.de/vn-vi/dichvulanhsu/2490378-2490378',
} as const;
