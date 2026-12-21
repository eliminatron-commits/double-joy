// Vorlagen für Listen zum Abhaken. Die Texte stehen in den Sprachdateien unter
// `lists.templates.<key>.name`, `.hint` und `.items.<item>`; gespeichert werden nur die Schlüssel.

import { store } from '../db/store.svelte';
import type { lists as texts } from '../i18n/de/lists';
import { templateListId, templateListItemId } from '../model/ids';
import { nextOrder } from '../model/lists';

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

/** Legt eine Liste mit ihren Einträgen an, hinter den vorhandenen Listen; gibt die Zahl neuer Datensätze zurück. */
export async function applyListTemplate(key: ListTemplateKey): Promise<number> {
  const listId = templateListId(key);
  const { items } = LIST_TEMPLATES.find((template) => template.key === key)!;
  return store.createIfAbsent([
    { id: listId, type: 'list', data: { name: '', tpl: key, order: nextOrder(store.list('list')) } },
    ...items.map((item, index) => ({
      id: templateListItemId(key, item),
      type: 'listItem' as const,
      data: { listId, title: '', tpl: item, done: false, order: index + 1 },
    })),
  ]);
}
