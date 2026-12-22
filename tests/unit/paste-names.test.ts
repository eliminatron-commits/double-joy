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

  it.each([
    ['Familie Gast (4)', 'Familie Gast', 3],
    ['Familie Gast ( 4 )', 'Familie Gast', 3],
    ['Familie Gast(2)', 'Familie Gast', 1],
    ['Bác Mẫu Hai (3 người)', 'Bác Mẫu Hai', 2],
    ['Bác Mẫu Hai 3 người', 'Bác Mẫu Hai', 2],
    ['Bác Mẫu Hai - 4 Người', 'Bác Mẫu Hai', 3],
    ['Bác Mẫu Hai: 5 người', 'Bác Mẫu Hai', 4],
    ['Gast Zwei 4 Personen', 'Gast Zwei', 3],
    ['Gast Zwei, 4 Pers.', 'Gast Zwei', 3],
    ['Gast Zwei (4 Pers)', 'Gast Zwei', 3],
    ['Gast Zwei 1 Person', 'Gast Zwei', 0],
    ['Gast Zwei (1)', 'Gast Zwei', 0],
    ['Gast Zwei (0)', 'Gast Zwei', 0],
    ['Familie Gast (21)', 'Familie Gast', 20],
    ['Cô Mẫu Ắng + chồng', 'Cô Mẫu Ắng', 1],
    ['Chú Mẫu Ba +vợ', 'Chú Mẫu Ba', 1],
    ['Gast Drei + Frau', 'Gast Drei', 1],
    ['Gast Vier (+ Mann)', 'Gast Vier', 1],
    ['Cô Mẫu Ắng, + Chồng', 'Cô Mẫu Ắng', 1],
    ['Gast Fünf +2 Personen', 'Gast Fünf', 2],
    ['Bác Mẫu Năm + 3 người', 'Bác Mẫu Năm', 3],
    ['Gast Sechs (+2 người)', 'Gast Sechs', 2],
    ['Anh Mẫu (bạn học) (2)', 'Anh Mẫu (bạn học)', 1],
  ])('liest die Personenangabe in „%s“', (line, name, companions) => {
    expect(parseGuestLines(line)).toEqual([entry(name, companions)]);
  });

  it.each([
    'Gast 4',
    'Bàn 4',
    'Gast (Nachbar)',
    'Cô Mẫu (bạn của mẹ)',
    'Familie Gast (ab 18)',
    'Gast Jahrgang (1990)',
    'Gast Eins + Freundin',
    'Gast Eins + Gast Zwei',
    'Gast Eins + Frau Muster',
    'Cô Mẫu + chồng con',
    'Gast Frau',
    'Herr Mann',
    'Vợ chồng Mẫu Hai',
    'Gast Eins 4-5 người',
    'Gast Eins 4 - 5 người',
    // Zwischensummen und Alter: So viele kommen nicht mit einer Einladung.
    'Familie Gast (22)',
    'Nhà gái (30 người)',
    'Tổng cộng: 78 người',
    'Gast Eins (25)',
    'Gast Person',
    'Gast4 Personen',
  ])('lässt „%s“ unberührt', (line) => {
    expect(parseGuestLines(line)).toEqual([entry(line)]);
  });

  it('liest Personenangaben auch aus Spalten und übergeht Zeilen ohne Namen', () => {
    expect(parseGuestLines('Gast Eins\t4 người\nGast Zwei\tHaus\t(3)\nGast Drei; + vợ; Haus\n4 người\n(+ chồng)')).toEqual([
      entry('Gast Eins', 3),
      { ...entry('Gast Zwei', 2), household: 'Haus' },
      { ...entry('Gast Drei', 1), household: 'Haus' },
    ]);
  });

  it('übergeht Überschriften, die mit Doppelpunkt enden', () => {
    const text = 'Bên nội:\nGast Eins\n- Bên ngoại (12 người):  \n2. Gast Zwei (2)\nFreunde aus Berlin:\t';
    expect(parseGuestLines(text)).toEqual([entry('Gast Eins'), entry('Gast Zwei', 1)]);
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

  it('hält gleichnamige Familien mit verschiedener Personenzahl auseinander', () => {
    expect(parseGuestLines('Familie Mẫu (4)\nFamilie Mẫu (3)\nFamilie Mẫu (4)\nfamilie mẫu')).toEqual([
      entry('Familie Mẫu', 3),
      entry('Familie Mẫu', 2),
    ]);
  });

  it('rechnet die Personenzahl eines Haushalts nicht jedem Mitglied an', () => {
    const text = 'Gast Eins; Familie Zwei (3)\nGast Zwei; Familie Zwei (3)\nGast Drei (2)\tBàn 4 (10 người)';
    expect(parseGuestLines(text)).toEqual([
      { ...entry('Gast Eins'), household: 'Familie Zwei (3)' },
      { ...entry('Gast Zwei'), household: 'Familie Zwei (3)' },
      { ...entry('Gast Drei', 1), household: 'Bàn 4 (10 người)' },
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

describe('Telefonnummern beim Einfügen (P8-A10)', () => {
  const called = (phone: string, companions = 0) => ({ ...entry('Gast Eins', companions), phone });

  it.each([
    ['Gast Eins 0900 000 000', '0900 000 000'],
    ['Gast Eins, 0900000000', '0900000000'],
    ['Gast Eins: 0151-000 000 00', '0151-000 000 00'],
    ['Gast Eins - +49 151 00000000', '+49 151 00000000'],
    ['Gast Eins +84 000 0000001', '+84 000 0000001'],
    ['Gast Eins (0900 000 000)', '0900 000 000'],
    ['Gast Eins, Tel. 0900 000 000', '0900 000 000'],
    ['Gast Eins SĐT: 0900 000 000', '0900 000 000'],
    ['Gast Eins điện thoại 0900 000 000', '0900 000 000'],
    ['Gast Eins Zalo: 0900.000.000', '0900.000.000'],
    ['Gast Eins\t0900 000 000', '0900 000 000'],
    ['Gast Eins; +49 151 00000000', '+49 151 00000000'],
  ])('trennt die Nummer in „%s“ vom Namen', (line, phone) => {
    expect(parseGuestLines(line)).toEqual([called(phone)]);
  });

  it.each([
    'Gast Eins 0900 000 000 +2',
    'Gast Eins +2 0900 000 000',
    'Gast Eins (3), 0900 000 000',
    'Gast Eins 0900 000 000 (3)',
    'Gast Eins\t0900 000 000\t+2',
    'Gast Eins; 2 Kinder; 0900 000 000',
  ])('findet Nummer und Begleitung in „%s“', (line) => {
    const [guest] = parseGuestLines(line);
    expect(guest).toMatchObject({ name: 'Gast Eins', phone: '0900 000 000' });
  });

  it('zählt die Begleitung neben der Nummer mit', () => {
    expect(parseGuestLines('Gast Eins 0900 000 000 +2')).toEqual([called('0900 000 000', 2)]);
    expect(parseGuestLines('Gast Eins (3), 0900 000 000')).toEqual([called('0900 000 000', 2)]);
    expect(parseGuestLines('Gast Eins\t0900 000 000\t+2')).toEqual([called('0900 000 000', 2)]);
  });

  it('hält eine Telefonspalte nicht für den Haushalt', () => {
    expect(parseGuestLines('Gast Eins\t0900 000 000\tHaus Muster')).toEqual([
      { ...called('0900 000 000'), household: 'Haus Muster' },
    ]);
  });

  it.each(['Tel. 0900 000 000', 'SĐT: 0900 000 000'])('erkennt die Nummer auch in der Spalte „%s“', (cell) => {
    expect(parseGuestLines(`Gast Eins\t${cell}`)).toEqual([called('0900 000 000')]);
  });

  it.each(['Gast Eins 12.03.2028', 'Gast Eins 02.02.2028', 'Gast Eins 0900', 'Gast Nummer 123456789', 'Gast 4'])(
    'hält in „%s“ nichts für eine Nummer',
    (line) => {
      expect(parseGuestLines(line)).toEqual([entry(line)]);
    },
  );

  it.each([
    ['Gast Eins (0900) 000 000', '(0900) 000 000'],
    ['Gast Eins, (0900) 000 000', '(0900) 000 000'],
    ['Gast Eins\t(0900) 000 000', '(0900) 000 000'],
    ['Gast Eins (+49) 151 00000000', '(+49) 151 00000000'],
    ['Gast Eins, Tel. (0900) 000 000', '(0900) 000 000'],
  ])('behält in „%s“ beide Klammern der Nummer', (line, phone) => {
    expect(parseGuestLines(line)).toEqual([called(phone)]);
  });

  it.each([
    ['Gast Eins 0900 000 000.', '0900 000 000'],
    ['Gast Eins, 0900.000.000.', '0900.000.000'],
    ['Gast Eins (0900 000 000).', '0900 000 000'],
    ['Gast Eins\t0900 000 000.', '0900 000 000'],
  ])('nimmt in „%s“ den Punkt am Zeilenende nicht zur Nummer', (line, phone) => {
    expect(parseGuestLines(line)).toEqual([called(phone)]);
  });

  it('übergeht eine Zeile, in der nur eine Nummer steht', () => {
    expect(parseGuestLines('0900 000 000\n+49 151 00000000')).toEqual([]);
  });

  it('behält bei Dubletten die Nummer', () => {
    expect(parseGuestLines('Gast Eins\nGast Eins 0900 000 000')).toEqual([called('0900 000 000')]);
  });
});

describe('Kinder beim Einfügen (P8-A10)', () => {
  it.each([
    ['Gast Eins + 2 Kinder', 2],
    ['Gast Eins +1 Kind', 1],
    ['Gast Eins (+ 2 Kinder)', 2],
    ['Gast Eins und 2 Kinder', 2],
    ['Gast Eins mit 2 Kindern', 2],
    ['Gast Eins & 1 Kind', 1],
    ['Gast Eins, 2 Kinder', 2],
    ['Gast Eins và 2 con', 2],
    ['Gast Eins với 2 cháu', 2],
    ['Gast Eins, 2 bé', 2],
    ['Gast Eins + 2 trẻ em', 2],
    ['Gast Eins + chồng + 2 con', 3],
    ['Gast Eins + Frau und 2 Kinder', 3],
    ['Gast Eins + Kind', 1],
  ])('zählt in „%s“ die Kinder als Begleitung', (line, companions) => {
    expect(parseGuestLines(line)).toEqual([entry('Gast Eins', companions)]);
  });
});
