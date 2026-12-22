// Bräuche und Sprachführer. Die Bräuche erscheinen in der Sprache der App (`culture.customs.<key>`).
// Die Sätze zeigen immer beide Sprachen; sie kommen deshalb unabhängig vom Sprachwechsel direkt aus
// beiden Sprachdateien.

import { culture as de } from '../i18n/de/culture';
import { culture as vi } from '../i18n/vi/culture';

export type CustomKey = keyof typeof de.customs;

export interface Custom {
  key: CustomKey;
  origin: 'vn' | 'de';
}

export const CUSTOMS: readonly Custom[] = [
  { key: 'lunarCalendar', origin: 'vn' },
  { key: 'damNgo', origin: 'vn' },
  { key: 'anHoi', origin: 'vn' },
  { key: 'ruocDau', origin: 'vn' },
  { key: 'giaTien', origin: 'vn' },
  { key: 'teaCeremony', origin: 'vn' },
  { key: 'aoDai', origin: 'vn' },
  { key: 'colors', origin: 'vn' },
  { key: 'address', origin: 'vn' },
  { key: 'phongBi', origin: 'vn' },
  { key: 'gifts', origin: 'vn' },
  { key: 'banquet', origin: 'vn' },
  { key: 'laiMat', origin: 'vn' },
  { key: 'songHy', origin: 'vn' },
  { key: 'polterabend', origin: 'de' },
  { key: 'logSawing', origin: 'de' },
  { key: 'bouquet', origin: 'de' },
  { key: 'firstDance', origin: 'de' },
];

export type PhraseKey = keyof typeof de.phrases;
export type PhraseGroup = keyof typeof de.groups;
export type PhraseNoteKey = keyof typeof de.phraseNotes;

export interface Phrase {
  key: PhraseKey;
  group: PhraseGroup;
  vi: string;
  de: string;
  /** Aussprachehilfe für Deutsche; die Zeichen erklären `culture.sayLegend` und `culture.toneLegend`. */
  say: string;
  /** Wann und zu wem der Satz passt: `culture.phraseNotes.<note>`. */
  note?: PhraseNoteKey;
  /** Eigener Lernsatz für die vietnamesische Seite, wo `de` kein gebräuchliches Deutsch ist. */
  toGermans?: { de: string; vi: string };
}

export const PHRASE_GROUPS: readonly PhraseGroup[] = ['greeting', 'family', 'wishes', 'eating', 'thanks', 'emergency'];

const KEYS: Record<PhraseGroup, readonly PhraseKey[]> = {
  greeting: [
    'hello',
    'helloElders',
    'helloGrandparents',
    'helloPeers',
    'howAreYou',
    'myName',
    'fromGermany',
    'niceToMeet',
    'birthYear',
    'goodbye',
  ],
  family: [
    'helloParents',
    'thanksParents',
    'myHusband',
    'myWife',
    'myParents',
    'friendOfBride',
    'friendOfGroom',
    'photoTogether',
  ],
  wishes: [
    'congratulations',
    'hundredYears',
    'growOld',
    'loveForever',
    'goodNews',
    'health',
    'beautifulBride',
    'giftForYou',
  ],
  eating: [
    'cheers',
    'raiseGlass',
    'enjoyMeal',
    'delicious',
    'full',
    'water',
    'littleDrink',
    'noAlcohol',
    'noChili',
    'vegetarian',
    'peanutAllergy',
  ],
  thanks: [
    'thanksForComing',
    'thanks',
    'thanksElders',
    'thanksInvitation',
    'welcome',
    'yes',
    'sorry',
    'helpMe',
    'dontUnderstand',
  ],
  emergency: [
    'help',
    'unwell',
    'doctor',
    'ambulance',
    'hospital',
    'toilet',
    'lost',
    'takeMeThere',
    'lostPassport',
  ],
};

const hasNote = (key: string): key is PhraseNoteKey => key in de.phraseNotes;
const hasGermanPhrase = (key: string): key is keyof typeof de.toGermans => key in de.toGermans;

export const PHRASES: readonly Phrase[] = PHRASE_GROUPS.flatMap((group) =>
  KEYS[group].map((key) => ({
    key,
    group,
    vi: vi.phrases[key],
    de: de.phrases[key],
    say: de.say[key],
    ...(hasNote(key) && { note: key }),
    ...(hasGermanPhrase(key) && { toGermans: { de: de.toGermans[key], vi: vi.toGermans[key] } }),
  })),
);
