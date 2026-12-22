import { afterEach, describe, expect, it } from 'vitest';
import { applyLocale, dictionaries, LOCALES } from '../../src/lib/i18n/index.svelte';
import { AREA_QUESTIONS, GENERAL_QUESTIONS, PRICE_QUESTIONS } from '../../src/lib/template/inquiry';
import { TEMPLATE_CATEGORIES } from '../../src/lib/template/template';
import { inquiryMail, inquiryText, preselectedFor, questionsFor, type InquiryInput } from '../../src/screens/vendors/inquiry';

const EMPTY: InquiryInput = { language: 'de', head: { expected: 0, tables: 0 }, questions: [], inGermany: false };
const FULL: InquiryInput = {
  language: 'de',
  names: 'Mẫu Ắng & Gast Eins',
  both: true,
  date: '2028-03-04',
  place: ' Musterstadt ',
  head: { expected: 120, tables: 12 },
  questions: ['available', 'tables'],
  inGermany: true,
};

afterEach(() => applyLocale('de'));

describe('Fragen je Bereich', () => {
  const listed = [...GENERAL_QUESTIONS, ...Object.values(AREA_QUESTIONS).flat()];

  it('gibt jeder Vorlagen-Kategorie außer „Sonstiges“ mindestens drei eigene Fragen', () => {
    for (const { key } of TEMPLATE_CATEGORIES.filter((category) => category.key !== 'other')) {
      expect(AREA_QUESTIONS[key]?.length ?? 0, key).toBeGreaterThanOrEqual(3);
    }
    // Ein Tippfehler im Schlüssel ließe die Fragen still verschwinden.
    const known = TEMPLATE_CATEGORIES.map((category) => category.key);
    expect(Object.keys(AREA_QUESTIONS).filter((key) => !known.includes(key))).toEqual([]);
  });

  it('führt keine Frage doppelt und zu jeder Beschriftung und Satz in beiden Sprachen', () => {
    expect(new Set(listed).size).toBe(listed.length);
    for (const locale of LOCALES) {
      const texts = dictionaries[locale].vendors.inquiry.questions;
      // Beide Richtungen: kein Schlüssel ohne Text, kein Text, den niemand auswählen kann.
      expect(Object.keys(texts).sort()).toEqual([...listed].sort());
      for (const key of listed) {
        expect(texts[key].label.trim(), `${locale}:${key}`).not.toBe('');
        expect(texts[key].ask.trim(), `${locale}:${key}`).not.toBe('');
      }
      const asks = listed.map((key) => texts[key].ask);
      expect(new Set(asks).size).toBe(asks.length);
    }
  });

  it('bietet ohne passende Kategorie nur die allgemeinen Fragen an', () => {
    for (const tpl of [undefined, 'other']) {
      expect(questionsFor(tpl)).toEqual([...GENERAL_QUESTIONS]);
      expect(preselectedFor(tpl)).toEqual(['available', 'price', 'deposit']);
    }
  });

  it('wählt die Fragen des Bereichs mit Termin, Preis und Anzahlung vor, alle davon stehen zur Auswahl', () => {
    for (const [tpl, own] of Object.entries(AREA_QUESTIONS)) {
      // Säle, Caterer und Ausstatter fragen schon in ihrem Bereich nach dem Preis.
      const price = ['venue', 'catering', 'attire'].includes(tpl) ? [] : ['price'];
      const date = tpl === 'invitations' ? [] : ['available'];
      expect([...preselectedFor(tpl)].sort()).toEqual([...own, ...date, ...price, 'deposit'].sort());
      expect([...questionsFor(tpl)].sort()).toEqual([...own, ...GENERAL_QUESTIONS].sort());
    }
  });

  it('fragt mit jeder Vorauswahl nach dem Preis, eine Druckerei aber nicht nach dem Hochzeitstag', () => {
    for (const tpl of [undefined, ...TEMPLATE_CATEGORIES.map((category) => category.key)]) {
      const asked = preselectedFor(tpl).filter((key) => key === 'price' || PRICE_QUESTIONS.includes(key));
      expect(asked.length, tpl).toBe(1);
    }
    expect(preselectedFor('invitations')).not.toContain('available');
    expect(questionsFor('invitations')).toContain('available');
  });
});

describe('Nachricht', () => {
  it('steht auf Deutsch mit allen Angaben da', () => {
    expect(inquiryText(FULL)).toBe(
      [
        'Guten Tag,',
        '',
        'wir sind Mẫu Ắng & Gast Eins und planen unsere Hochzeit. Der Hochzeitstag ist Samstag, 4. März 2028. ' +
          'Gefeiert wird in Musterstadt. Wir rechnen mit etwa 120 Gästen, das sind 12 Tische.',
        '',
        'Wir würden gern wissen:',
        '– Sind Sie an diesem Tag noch frei?',
        '– Wie viele Tische müssen wir mindestens buchen, und wie viele passen höchstens in den Saal?',
        '',
        'Wir sind gerade in Deutschland und am besten über Nachrichten zu erreichen.',
        '',
        'Vielen Dank und freundliche Grüße',
        'Mẫu Ắng & Gast Eins',
      ].join('\n'),
    );
  });

  it('steht auf Vietnamesisch mit Mondtag da, auch wenn die App deutsch ist', () => {
    expect(inquiryText({ ...FULL, language: 'vi' })).toBe(
      [
        'Chào anh/chị,',
        '',
        'Chúng tôi là Mẫu Ắng & Gast Eins, đang chuẩn bị đám cưới. ' +
          'Ngày cưới là Thứ Bảy, ngày 4 tháng 3 năm 2028 (nhằm mùng 9 tháng 2 năm Mậu Thân). ' +
          'Đám cưới tổ chức tại Musterstadt. Dự kiến khoảng 120 khách (12 bàn).',
        '',
        'Anh/chị cho chúng tôi hỏi:',
        '– Ngày đó anh/chị còn nhận lịch không ạ?',
        '– Cần đặt tối thiểu bao nhiêu bàn và sảnh chứa được tối đa bao nhiêu bàn ạ?',
        '',
        'Hiện chúng tôi ở Đức nên trao đổi qua tin nhắn là tiện nhất ạ.',
        '',
        'Rất mong nhận được phản hồi của anh/chị. Chúng tôi xin cảm ơn!',
        'Mẫu Ắng & Gast Eins',
      ].join('\n'),
    );
  });

  it('kommt ohne Angaben und ohne Fragen aus', () => {
    expect(inquiryText(EMPTY)).toBe(
      'Guten Tag,\n\nwir planen unsere Hochzeit. Der genaue Tag steht noch nicht fest.\n\nVielen Dank und freundliche Grüße',
    );
    expect(inquiryText({ ...EMPTY, language: 'vi' })).toBe(
      'Chào anh/chị,\n\nChúng tôi đang chuẩn bị đám cưới. Chúng tôi chưa chốt ngày cưới.\n\n' +
        'Rất mong nhận được phản hồi của anh/chị. Chúng tôi xin cảm ơn!',
    );
  });

  it('fragt ohne Hochzeitstag nach freien Terminen statt nach „diesem Tag“', () => {
    const { date: _date, ...open } = FULL;
    expect(inquiryText(open)).toContain('– Welche Termine haben Sie noch frei?');
    expect(inquiryText(open)).not.toContain('an diesem Tag');
    expect(inquiryText({ ...open, language: 'vi' })).toContain('– Anh/chị còn nhận lịch những ngày nào ạ?');
    expect(inquiryText({ ...open, language: 'vi' })).not.toContain('Ngày đó');
  });

  it('stellt sich mit nur einem Namen nicht als „wir sind Gast Eins“ vor, unterschreibt aber damit', () => {
    const text = inquiryText({ ...FULL, names: 'Gast Eins', both: false });
    expect(text).toContain('wir planen unsere Hochzeit.');
    expect(text.endsWith('\nGast Eins')).toBe(true);
  });

  it('bleibt bei jeder Kombination der Angaben sauber: kein doppelter Leerraum, keine Klammern oder Platzhalter ohne Inhalt', () => {
    const optional = ['names', 'date', 'place', 'head', 'questions'] as const;
    for (const language of LOCALES) {
      for (let mask = 0; mask < 2 ** optional.length; mask += 1) {
        const given = Object.fromEntries(optional.filter((_, bit) => mask & (1 << bit)).map((key) => [key, FULL[key]]));
        const text = inquiryText({ ...EMPTY, language, ...given });
        expect(text).not.toMatch(/ {2}|\n{3}|[ \t]$|\(\s*\)|[{}]|undefined/m);
      }
    }
  });

  it('beugt Gast und Tisch getrennt', () => {
    const guests = (expected: number, tables: number) => inquiryText({ ...EMPTY, head: { expected, tables } });
    expect(guests(1, 1)).toContain('Wir rechnen mit etwa 1 Gast, das ist 1 Tisch.');
    expect(guests(8, 1)).toContain('Wir rechnen mit etwa 8 Gästen, das ist 1 Tisch.');
    expect(guests(1200, 120)).toContain('Wir rechnen mit etwa 1.200 Gästen, das sind 120 Tische.');
  });

  it('hängt nicht an der Sprache der App', () => {
    const before = LOCALES.map((language) => inquiryText({ ...FULL, language }));
    applyLocale('vi');
    expect(LOCALES.map((language) => inquiryText({ ...FULL, language }))).toEqual(before);
  });
});

describe('E-Mail', () => {
  it('kodiert Umlaute, Tonzeichen, Trennzeichen und Zeilenumbrüche', () => {
    const link = inquiryMail(' anbieter@example.invalid ', 'Grüße & Ắng?\n– 1 + 1 = 2', 'de')!;
    expect(link).toBe(
      'mailto:anbieter@example.invalid?subject=Anfrage%20f%C3%BCr%20unsere%20Hochzeit' +
        '&body=Gr%C3%BC%C3%9Fe%20%26%20%E1%BA%AEng%3F%0D%0A%E2%80%93%201%20%2B%201%20%3D%202',
    );
  });

  it('nennt den Betreff in der Sprache der Nachricht und entfällt ohne gültige Adresse', () => {
    const subject = new URL(inquiryMail('anbieter@example.invalid', 'x', 'vi')!).searchParams.get('subject');
    expect(subject).toBe('Hỏi thông tin và báo giá cho đám cưới');
    expect(inquiryMail('', 'x', 'vi')).toBeUndefined();
  });
});
