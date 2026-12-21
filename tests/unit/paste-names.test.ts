import { describe, expect, it } from 'vitest';
import { parseGuestLines } from '../../src/lib/model/paste-names';
import { MAX_LENGTH } from '../../src/lib/model/types';

const entry = (name: string, companions = 0) => ({ name, companions, exists: false });

describe('parseGuestLines', () => {
  it('liest eine Person je Zeile und übergeht Leerzeilen', () => {
    expect(parseGuestLines('Gast Eins\r\n\r\n   \nMẫu Ắng\n')).toEqual([entry('Gast Eins'), entry('Mẫu Ắng')]);
  });

  it('entfernt Aufzählungszeichen und Nummern', () => {
    const text = '1. Gast Eins\n2) Gast Zwei\n- Gast Drei\n• Gast Vier\n  * Gast Fünf\n12.Gast Sechs\n-\n3.';
    expect(parseGuestLines(text).map((g) => g.name)).toEqual([
      'Gast Eins',
      'Gast Zwei',
      'Gast Drei',
      'Gast Vier',
      'Gast Fünf',
      'Gast Sechs',
    ]);
  });

  it('erkennt Begleitpersonen am Ende', () => {
    expect(parseGuestLines('Gast Eins +2\nGast Zwei + 1\nGast Drei+3\nGast Vier +99')).toEqual([
      entry('Gast Eins', 2),
      entry('Gast Zwei', 1),
      entry('Gast Drei', 3),
      entry('Gast Vier', 20),
    ]);
  });

  it('trennt den Haushalt mit Tabulator oder Semikolon', () => {
    expect(parseGuestLines('Gast Eins\tHaus Muster\nGast Zwei +1; Haus Muster\nGast Drei; Haus Muster +2\nGast Vier;')).toEqual([
      { ...entry('Gast Eins'), household: 'Haus Muster' },
      { ...entry('Gast Zwei', 1), household: 'Haus Muster' },
      { ...entry('Gast Drei', 2), household: 'Haus Muster' },
      entry('Gast Vier'),
    ]);
  });

  it('kürzt auf die Längengrenze', () => {
    const [guest] = parseGuestLines(`${'a'.repeat(500)};${'b'.repeat(500)}`);
    expect(guest!.name).toHaveLength(MAX_LENGTH.name);
    expect(guest!.household).toHaveLength(MAX_LENGTH.name);
  });

  it('fasst Dubletten zusammen', () => {
    expect(parseGuestLines('Mẫu Ắng\nmẫu  ắng +2\nMẪU ẮNG; Haus Muster')).toEqual([
      { ...entry('Mẫu Ắng', 2), household: 'Haus Muster' },
    ]);
  });

  it('hält Namen mit anderem Tonzeichen auseinander', () => {
    expect(parseGuestLines('Hà; Haus A\nHạ; Haus B\nHa')).toEqual([
      { ...entry('Hà'), household: 'Haus A' },
      { ...entry('Hạ'), household: 'Haus B' },
      entry('Ha'),
    ]);
    expect(parseGuestLines('Hà', ['Hả'])).toEqual([entry('Hà')]);
  });

  it('hält gleiche Namen aus verschiedenen Haushalten auseinander', () => {
    expect(parseGuestLines('Gast Fünf\nGast Fünf; Haus A\nGast Fünf; Haus B +1\nGast Fünf; haus a +2')).toEqual([
      { ...entry('Gast Fünf', 2), household: 'Haus A' },
      { ...entry('Gast Fünf', 1), household: 'Haus B' },
    ]);
  });

  it('erkennt Zeichen und Nummern vor einem Tabulator', () => {
    const text = '●\tGast Eins\n●\tGast Zwei\n1\tGast Drei\n○ Gast Vier\n⁃ Gast Fünf\n■ Gast Sechs\n☐\tGast Sieben\n✓ Gast Acht\n2\t\n●\t';
    expect(parseGuestLines(text)).toEqual(
      ['Eins', 'Zwei', 'Drei', 'Vier', 'Fünf', 'Sechs', 'Sieben', 'Acht'].map((n) => entry(`Gast ${n}`)),
    );
  });

  it('liest Begleitung in Klammern und entfernt Kästchen', () => {
    expect(parseGuestLines('Gast M (+2)\n- [ ] Gast L\n- [x] Gast K ( + 1 )\n[ ] Gast J')).toEqual([
      entry('Gast M', 2),
      entry('Gast L'),
      entry('Gast K', 1),
      entry('Gast J'),
    ]);
  });

  it('findet den Haushalt auch hinter Zwischenspalten', () => {
    expect(parseGuestLines('Gast T\t\tHaus\nGast U\t+1\tHaus\nGast V\tHaus\t(+2)\nGast W\tHaus\tweitere Spalte')).toEqual([
      { ...entry('Gast T'), household: 'Haus' },
      { ...entry('Gast U', 1), household: 'Haus' },
      { ...entry('Gast V', 2), household: 'Haus' },
      { ...entry('Gast W'), household: 'Haus' },
    ]);
  });

  it('zieht mehrfachen Leerraum zusammen', () => {
    expect(parseGuestLines('Gast  Doppel; Haus  Muster\nGast Doppel', ['Gast \u00a0Doppel'])).toEqual([
      { name: 'Gast Doppel', companions: 0, household: 'Haus Muster', exists: true },
    ]);
  });

  it('markiert schon vorhandene Gäste', () => {
    expect(parseGuestLines('gast eins\nGast Zwei', ['Gast Eins']).map((g) => g.exists)).toEqual([true, false]);
  });
});
