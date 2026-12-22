import { describe, expect, it } from 'vitest';
import { applyLocale } from '../../src/lib/i18n/index.svelte';
import { dietSummary } from '../../src/lib/model/travel';
import type { GuestRecord } from '../../src/lib/model/types';
import {
  dietText,
  dotSize,
  groupGuests,
  hasDiet,
  nextStatus,
  replyDots,
  startAllergy,
  toggleDiet,
} from '../../src/screens/guests/guest-logic';

let n = 0;
function guest(name: string, data: Partial<GuestRecord> = {}): GuestRecord {
  n += 1;
  return {
    id: `g${String(n).padStart(4, '0')}`,
    type: 'guest',
    updatedAt: 1,
    deleted: false,
    name,
    side: 'both',
    household: '',
    status: 'open',
    companions: 0,
    note: '',
    fromGermany: false,
    ...data,
  };
}

const outline = (groups: ReturnType<typeof groupGuests>) =>
  groups.map((group) => [group.label, group.guests.map((entry) => entry.name)]);

describe('Statuswechsel', () => {
  it('läuft im Kreis: offen, zugesagt, abgesagt, offen', () => {
    expect(nextStatus('open')).toBe('yes');
    expect(nextStatus('yes')).toBe('no');
    expect(nextStatus('no')).toBe('open');
  });
});

describe('Punktreihe', () => {
  it('zeigt je Person einen Punkt: Zusagen, Offene, Absagen', () => {
    expect(replyDots({ confirmed: 2, open: 1, declined: 3 })).toEqual(['yes', 'yes', 'open', 'no', 'no', 'no']);
    expect(replyDots({ confirmed: 0, open: 0, declined: 0 })).toEqual([]);
  });

  it('macht die Punkte über 120 Personen kleiner und nie größer als bei weniger', () => {
    expect(dotSize(121)).toBeLessThan(dotSize(120));
    const sizes = [1, 40, 41, 120, 121, 600].map(dotSize);
    expect(sizes).toEqual([...sizes].sort((a, b) => b - a));
  });
});

describe('Gruppieren nach Haushalt', () => {
  it('sortiert Haushalte und Gäste, zählt Personen und stellt Gäste ohne Haushalt ans Ende', () => {
    const groups = groupGuests(
      [
        guest('Gast Ohne'),
        guest('Gast Zwei', { household: 'Saal Nord', companions: 2 }),
        guest('Gast Vier', { household: 'Haus Süd' }),
        guest('Gast Eins', { household: 'Saal Nord' }),
      ],
      'household',
      'de-DE',
    );
    expect(outline(groups)).toEqual([
      ['Haus Süd', ['Gast Vier']],
      ['Saal Nord', ['Gast Eins', 'Gast Zwei']],
      ['', ['Gast Ohne']],
    ]);
    expect(groups.map((group) => group.persons)).toEqual([1, 4, 1]);
  });

  it('fasst Schreibweisen mit anderem Leerraum oder Groß/Klein zusammen, aber nicht andere Tonzeichen', () => {
    const groups = groupGuests(
      [
        guest('A', { household: 'Nhà Bà Mẫu' }),
        guest('B', { household: 'nhà  bà mẫu ' }),
        guest('C', { household: 'Nhà Ba Mẫu' }),
      ],
      'household',
      'vi-VN',
    );
    expect(groups.map((group) => group.guests.length).sort()).toEqual([1, 2]);
  });
});

describe('Gruppieren nach Alphabet', () => {
  const names = ['Đỗ Mẫu', 'Ắng Mẫu', 'An Mẫu', 'Ärmel Muster', 'Dora Muster', 'Âu Mẫu', '7 Zwerge', 'über Muster'];

  it('ordnet im Deutschen dem Grundbuchstaben zu, jeder Buchstabe steht einmal', () => {
    const groups = groupGuests(names.map((name) => guest(name)), 'alphabet', 'de-DE');
    expect(groups.map((group) => group.label)).toEqual(['#', 'A', 'D', 'U']);
    expect(groups[1]?.guests).toHaveLength(4);
    expect(groups[2]?.guests.map((entry) => entry.name).sort()).toEqual(['Dora Muster', 'Đỗ Mẫu']);
  });

  it('führt im Vietnamesischen Ă, Â und Đ als eigene Buchstaben, Tonzeichen nicht', () => {
    const groups = groupGuests(
      ['Đỗ Mẫu', 'Ắng Mẫu', 'An Mẫu', 'Ánh Mẫu', 'Dung Mẫu', 'Ấn Mẫu'].map((name) => guest(name)),
      'alphabet',
      'vi-VN',
    );
    expect(groups.map((group) => group.label)).toEqual(['A', 'Ă', 'Â', 'D', 'Đ']);
    expect(groups[0]?.guests.map((entry) => entry.name)).toEqual(['An Mẫu', 'Ánh Mẫu']);
  });
});

describe('Vorschläge für die Ernährung', () => {
  const choices = ['vegetarisch', 'vegan'];

  it('setzen, tauschen und nehmen zurück', () => {
    expect(toggleDiet('', 'vegetarisch', choices)).toBe('vegetarisch');
    expect(toggleDiet('vegetarisch', 'vegan', choices)).toBe('vegan');
    expect(toggleDiet('Vegan', 'vegan', choices)).toBe('');
  });

  it('lassen Getipptes stehen', () => {
    expect(toggleDiet('kein Koriander', 'vegan', choices)).toBe('vegan, kein Koriander');
    expect(toggleDiet('vegan, kein Koriander', 'vegan', choices)).toBe('kein Koriander');
    expect(hasDiet('kein Koriander, vegan', 'vegan')).toBe(true);
    expect(hasDiet('nicht vegan', 'vegan')).toBe(false);
  });

  it('beginnen eine Allergie-Angabe nur einmal', () => {
    expect(startAllergy('', 'Allergie gegen')).toBe('Allergie gegen ');
    expect(startAllergy('vegan', 'Allergie gegen')).toBe('vegan, Allergie gegen ');
    expect(startAllergy('Allergie gegen Nüsse', 'Allergie gegen')).toBe('Allergie gegen Nüsse');
  });
});

describe('Vorschläge in der jeweils anderen Sprache', () => {
  it('erscheinen im Wortlaut der aktuellen Sprache, Getipptes bleibt', () => {
    expect(dietText('ăn chay')).toBe('vegetarisch');
    expect(dietText('Thuần chay, kein Koriander')).toBe('vegan, kein Koriander');
    expect(dietText('dị ứng với đậu phộng')).toBe('Allergie gegen đậu phộng');
    expect(dietText('kein Koriander,keine Nüsse')).toBe('kein Koriander,keine Nüsse');
    // Nur eine ganze Angabe ist ein Vorschlag, die Allergie nur am Anfang.
    expect(dietText('nicht ăn chay, keine Allergie gegen Nüsse')).toBe('nicht ăn chay, keine Allergie gegen Nüsse');
    applyLocale('vi');
    expect(dietText('vegetarisch, Allergie gegen Nüsse')).toBe('ăn chay, dị ứng với Nüsse');
    applyLocale('de');
  });

  it('ergeben in der Übersicht eine Gruppe', () => {
    const guests = [guest('Gast Eins', { diet: 'ăn chay' }), guest('Gast Zwei', { diet: 'vegetarisch' })];
    const groups = dietSummary(guests.map((entry) => ({ ...entry, diet: dietText(entry.diet ?? '') })), 'de');
    expect(groups.map((group) => [group.label, group.persons])).toEqual([['vegetarisch', 2]]);
  });

  // Solche Angaben entstanden, wenn zwei Geräte denselben Vorschlag je in ihrer Sprache eintrugen.
  it('stehen nur einmal da, wenn eine Angabe dasselbe in beiden Sprachen nennt', () => {
    expect(dietText('ăn chay, vegetarisch')).toBe('vegetarisch');
    expect(dietText('vegetarisch, ăn chay, kein Koriander')).toBe('vegetarisch, kein Koriander');
    applyLocale('vi');
    expect(dietText('ăn chay, vegetarisch')).toBe('ăn chay');
    applyLocale('de');

    const guests = ['ăn chay, vegetarisch', 'vegetarisch', 'vegetarisch'].map((diet, index) => guest(`Gast ${index}`, { diet }));
    const groups = dietSummary(guests.map((entry) => ({ ...entry, diet: dietText(entry.diet ?? '') })), 'de');
    expect(groups.map((group) => [group.label, group.persons])).toEqual([['vegetarisch', 3]]);
  });

  it('behalten Angaben, die sich nur in den Tonzeichen unterscheiden', () => {
    expect(dietText('dị ứng với bơ, dị ứng với bò')).toBe('Allergie gegen bơ, Allergie gegen bò');
  });
});
