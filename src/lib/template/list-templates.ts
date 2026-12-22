// Vorlagen für Listen zum Abhaken. Die Texte stehen in den Sprachdateien unter
// `lists.templates.<key>.name`, `.hint` und `.items.<item>`; gespeichert werden nur die Schlüssel.

import type { lists as texts } from '../i18n/de/lists';

type Texts = typeof texts.templates;

export type ListTemplateKey = keyof Texts;

/** Bindet die Einträge an die Texte derselben Liste: Ein fehlender Text fällt schon beim Typecheck auf. */
type TemplateOf<K extends ListTemplateKey> = K extends ListTemplateKey
  ? { key: K; items: readonly (keyof Texts[K]['items'])[] }
  : never;

export type ListTemplate = TemplateOf<ListTemplateKey>;

export const LIST_TEMPLATES: readonly ListTemplate[] = [
  {
    key: 'betrothalGifts',
    items: [
      'betelAreca',
      'tea',
      'liquor',
      'phuTheCake',
      'greenRiceCake',
      'lotusSeeds',
      'fruit',
      'stickyRice',
      'roastPig',
      'jewelry',
      'cashEnvelope',
      'dragonCandles',
      'trayCovers',
      'carrierEnvelopes',
    ],
  },
  {
    key: 'suitcase',
    items: [
      'weddingOutfit',
      'rings',
      'lightClothes',
      'modestOutfit',
      'shoes',
      'rainJacket',
      'sunProtection',
      'mosquitoRepellent',
      'medicine',
      'adapter',
      'cards',
      'hostGifts',
    ],
  },
  {
    key: 'documents',
    items: [
      'passports',
      'visa',
      'birthCertificates',
      'marriageEligibility',
      'residence',
      'formerMarriages',
      'registryOffice',
      'medicalCertificate',
      'translations',
      'certification',
      'insurance',
      'bookings',
      'contracts',
      'copies',
    ],
  },
  {
    key: 'photos',
    items: [
      'gettingReady',
      'trays',
      'altar',
      'teaCeremony',
      'parents',
      'grandparents',
      'bothFamilies',
      'rings',
      'aoDaiCouple',
      'germanGuests',
      'friends',
      'toast',
      'details',
    ],
  },
  {
    key: 'music',
    items: [
      'guestArrival',
      'entrance',
      'cake',
      'parentsThanks',
      'dinner',
      'firstDance',
      'vietnameseClassic',
      'germanClassic',
      'karaoke',
      'lastSong',
      'noPlay',
    ],
  },
  {
    key: 'emergencyBag',
    items: [
      'sewingKit',
      'plasters',
      'painkillers',
      'stomach',
      'tissues',
      'makeup',
      'hairpins',
      'spareShoes',
      'spareShirt',
      'fan',
      'waterSnack',
      'charger',
      'cash',
      'contacts',
    ],
  },
  {
    key: 'welcomeBag',
    items: [
      'letter',
      'program',
      'addressCard',
      'phrases',
      'water',
      'snacks',
      'coffee',
      'sunscreen',
      'fan',
      'mosquitoRepellent',
      'envelope',
      'contact',
    ],
  },
];
