// Geschenke: übliche Beträge und die Auswahl des Gasts beim Zählen der Umschläge.

import { formatMoney } from '../../lib/i18n/format';
import { spellingKey } from '../../lib/model/paste-names';
import { foldText, matchesSearch, sortGuests } from '../../lib/model/selectors';
import type { Currency, GiftRecord, GuestRecord } from '../../lib/model/types';

export interface Amount {
  amount: number;
  currency: Currency;
}

/** Runde Summen, wie sie in Vietnam und Deutschland üblich sind; in kleinster Einheit. */
export const USUAL_AMOUNTS: readonly Amount[] = [
  { amount: 500_000, currency: 'VND' },
  { amount: 1_000_000, currency: 'VND' },
  { amount: 2_000_000, currency: 'VND' },
  { amount: 50_00, currency: 'EUR' },
  { amount: 100_00, currency: 'EUR' },
  { amount: 200_00, currency: 'EUR' },
];

/** Runde Beträge ohne Nachkommastellen: „50 €“. */
export function roundAmountLabel({ amount, currency }: Amount): string {
  const text = formatMoney(amount, currency);
  return currency === 'EUR' ? text.replace(/[,.]00/, '') : text;
}

export function guestsWithoutGift(guests: readonly GuestRecord[], gifts: readonly GiftRecord[], locale: string): GuestRecord[] {
  const giving = new Set(gifts.map((gift) => gift.guestId));
  return sortGuests(guests, locale).filter((guest) => !giving.has(guest.id));
}

export interface GiftCandidates {
  shown: GuestRecord[];
  /** Weitere Treffer, die nicht mehr in die Auswahl passen. */
  more: number;
}

/** Gäste für die Auswahl: zuerst, wer noch kein Geschenk hat – beim Zählen ist fast immer so jemand gemeint. */
export function giftCandidates(
  guests: readonly GuestRecord[],
  gifts: readonly GiftRecord[],
  query: string,
  locale: string,
  limit: number,
): GiftCandidates {
  const open = guestsWithoutGift(guests, gifts, locale);
  const isOpen = new Set(open.map((guest) => guest.id));
  const all = [...open, ...sortGuests(guests, locale).filter((guest) => !isOpen.has(guest.id))];
  // „an“ steckt auch in „Văn“ und „ha“ in „Nhà …“: Wer den vollen Namen tippt, soll genau diesen Gast sehen.
  const grade = ({ name }: GuestRecord): number => {
    if (spellingKey(name) === spellingKey(query)) return 0;
    return foldText(name) === foldText(query) ? 1 : 2;
  };
  const hits = all
    .filter((guest) => matchesSearch([guest.name, guest.household], query))
    .sort((a, b) => grade(a) - grade(b));
  return { shown: hits.slice(0, limit), more: Math.max(0, hits.length - limit) };
}
