import { describe, expect, it } from 'vitest';
import type { EventRecord } from '../../src/lib/model/types';
import { CUSTOMS, PHRASES } from '../../src/lib/template/culture';
import { PROGRAM_TEMPLATE } from '../../src/lib/template/program';
import { bigType, eventsFor, phraseView, splitTitle } from '../../src/screens/culture/view';

describe('Lernrichtung der Sätze', () => {
  const phrase = PHRASES.find((entry) => entry.key === 'thanks')!;

  it('deutsche Oberfläche: Vietnamesisch mit Aussprachehilfe', () => {
    expect(phraseView(phrase, 'de')).toEqual({
      text: phrase.vi,
      lang: 'vi',
      meaning: phrase.de,
      meaningLang: 'de',
      say: phrase.say,
    });
  });

  it('vietnamesische Oberfläche: Deutsch, ohne Aussprachehilfe', () => {
    const view = phraseView(phrase, 'vi');
    expect(view).toEqual({ text: phrase.de, lang: 'de', meaning: phrase.vi, meaningLang: 'vi' });
    expect(view.say).toBeUndefined();
  });

  it('vietnamesische Oberfläche: wo die Übersetzung kein Deutsch ist, gilt der eigene Lernsatz samt Bedeutung', () => {
    const elders = PHRASES.find((entry) => entry.key === 'helloElders')!;
    expect(phraseView(elders, 'vi')).toEqual({
      text: elders.toGermans!.de,
      lang: 'de',
      meaning: elders.toGermans!.vi,
      meaningLang: 'vi',
    });
    expect(elders.toGermans!.de).not.toBe(elders.de);
    // Auf dem deutschen Gerät bleibt die Übersetzung die Bedeutung.
    expect(phraseView(elders, 'de')).toMatchObject({ text: elders.vi, meaning: elders.de });
  });
});

describe('Großanzeige', () => {
  it('wird mit der Länge kleiner, bleibt aber immer groß', () => {
    const sizes = ['Hilfe!', 'Entschuldigung', 'Chúc cả nhà nhiều sức khỏe', 'Bitte bringen Sie mich zu dieser Adresse'].map(
      (text) => bigType(text).rem,
    );
    expect(sizes).toEqual([...sizes].sort((a, b) => b - a));
    expect(new Set(sizes).size).toBe(sizes.length);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(4);
  });

  it('rechnet mit dem längsten Wort, nicht mit der Satzlänge', () => {
    expect(bigType('Schön, euch alle kennenzulernen').em).toBe(bigType('kennenzulernen').em);
    expect(bigType('Entschuldigung').em).toBeGreaterThan(bigType('Xin lỗi').em);
  });
});

describe('Titel eines Brauchs', () => {
  it('trennt Name und Erklärung am ersten Doppelpunkt', () => {
    expect(splitTitle('Lễ ăn hỏi: die Verlobung: Teil eins')).toEqual({ name: 'Lễ ăn hỏi', gloss: 'die Verlobung: Teil eins' });
    expect(splitTitle('Lễ ăn hỏi')).toEqual({ name: 'Lễ ăn hỏi' });
  });
});

describe('Verweis auf das Programm', () => {
  const event = (id: string, tpl: string | undefined, data: Partial<EventRecord> = {}): EventRecord => ({
    id,
    type: 'event',
    updatedAt: 1,
    deleted: false,
    title: '',
    ...(tpl && { tpl }),
    on: { offsetDays: 0 },
    place: '',
    dress: '',
    note: '',
    ...data,
  });

  it('findet die Punkte eines Brauchs nach Tag und Uhrzeit', () => {
    const events = [
      event('e1', 'thanhHon', { start: '10:30' }),
      event('e2', 'ancestors', { start: '08:45' }),
      event('e3', 'tea', { start: '09:05' }),
      event('e4', undefined, { title: 'Eigener Punkt' }),
    ];
    expect(eventsFor('giaTien', events, undefined).map((entry) => entry.id)).toEqual(['e2', 'e1']);
    expect(eventsFor('polterabend', events, undefined)).toEqual([]);
  });

  it('übergeht Punkte mit eigenem Titel', () => {
    expect(eventsFor('teaCeremony', [event('e1', 'tea', { title: 'Kaffee mit Gast Eins' })], undefined)).toEqual([]);
  });

  it('erreicht jeden Brauch, auf den die Vorlage verweist', () => {
    const events = PROGRAM_TEMPLATE.map(({ key }) => event(key, key));
    const linked = CUSTOMS.filter(({ key }) => eventsFor(key, events, undefined).length > 0).map(({ key }) => key);
    expect(linked.sort()).toEqual([...new Set(PROGRAM_TEMPLATE.flatMap((entry) => entry.custom ?? []))].sort());
  });
});
