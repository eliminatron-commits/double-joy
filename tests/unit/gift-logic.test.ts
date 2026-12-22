import { afterEach, describe, expect, it } from 'vitest';
import { formatWholeMoney } from '../../src/lib/i18n/format';
import { applyLocale } from '../../src/lib/i18n/index.svelte';
import type { GiftRecord, GuestRecord } from '../../src/lib/model/types';
import { giftCandidates, guestsWithoutGift, USUAL_AMOUNTS } from '../../src/screens/guests/gift-logic';

const base = { updatedAt: 1, deleted: false } as const;

function guest(id: string, name: string, household = ''): GuestRecord {
  return { ...base, id, type: 'guest', name, side: 'both', household, status: 'yes', companions: 0, note: '', fromGermany: false };
}

function gift(id: string, guestId: string): GiftRecord {
  return { ...base, id, type: 'gift', guestId, amount: 1, currency: 'EUR', note: '' };
}

const guests = [guest('c', 'Gast Zeta'), guest('a', 'Gast Alpha'), guest('b', 'Mẫu Ắng', 'Haus Eins')];
const names = (list: readonly GuestRecord[]) => list.map((entry) => entry.name);

afterEach(() => applyLocale('de'));

describe('Gäste für ein Geschenk', () => {
  it('nennt die Gäste ohne Geschenk nach Namen', () => {
    expect(names(guestsWithoutGift(guests, [gift('1', 'a'), gift('2', 'a')], 'de-DE'))).toEqual(['Gast Zeta', 'Mẫu Ắng']);
  });

  it('stellt Gäste mit Geschenk ans Ende und zählt, was nicht mehr passt', () => {
    const { shown, more } = giftCandidates(guests, [gift('1', 'a')], '', 'de-DE', 2);
    expect(names(shown)).toEqual(['Gast Zeta', 'Mẫu Ắng']);
    expect(more).toBe(1);
  });

  it('sucht in Name und Haushalt ohne Tonzeichen', () => {
    expect(names(giftCandidates(guests, [], 'mau ang', 'de-DE', 5).shown)).toEqual(['Mẫu Ắng']);
    expect(names(giftCandidates(guests, [], 'haus', 'de-DE', 5).shown)).toEqual(['Mẫu Ắng']);
    expect(giftCandidates(guests, [], 'niemand', 'de-DE', 5)).toEqual({ shown: [], more: 0 });
  });

  // Vietnamesische Namen sind kurz und teilen sich Familien- und Mittelnamen: „an“ steckt in jedem „Văn“.
  it('stellt den Gast nach vorn, dessen Name ganz dasteht, auch hinter vielen ähnlichen und mit Geschenk', () => {
    const similar = ['Bình', 'Cường', 'Dũng', 'Hải', 'Hùng', 'Khánh'].map((name) => guest(name, `Mẫu Văn ${name}`));
    const all = [...similar, guest('an', 'Mẫu Văn An'), guest('ăn', 'Mẫu Văn Ân')];
    const search = (query: string) => names(giftCandidates(all, [gift('1', 'an')], query, 'vi-VN', 5).shown);
    expect(search('Mẫu Văn An')[0]).toBe('Mẫu Văn An');
    expect(search('mau van an').slice(0, 2)).toEqual(['Mẫu Văn Ân', 'Mẫu Văn An']);
    // Der Haushalt „Nhà …“ enthält „ha“: Auch dann steht der gemeinte Gast vorn.
    const aunts = ['An', 'Bích', 'Chi', 'Dung', 'Giang', 'Hà'].map((name) => guest(name, `Cô ${name}`, 'Nhà Bác Tư'));
    expect(names(giftCandidates(aunts, [], 'Cô Hà', 'vi-VN', 5).shown)[0]).toBe('Cô Hà');
  });
});

describe('Übliche Beträge', () => {
  it('stehen ohne Nachkommastellen da, in beiden Sprachen', () => {
    const expected = ['500.000 ₫', '1.000.000 ₫', '2.000.000 ₫', '50 €', '100 €', '200 €'];
    for (const locale of ['de', 'vi'] as const) {
      applyLocale(locale);
      expect(USUAL_AMOUNTS.map((entry) => formatWholeMoney(entry.amount, entry.currency).replace(/\s/g, ' '))).toEqual(expected);
    }
  });
});
