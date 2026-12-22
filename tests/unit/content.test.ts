import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { store } from '../../src/lib/db/store.svelte';
import { dictionaries } from '../../src/lib/i18n/index.svelte';
import { isTime } from '../../src/lib/model/dates';
import { templateEventId, templateListId, templateListItemId } from '../../src/lib/model/ids';
import { itemsOf, sortLists } from '../../src/lib/model/lists';
import { MAX_LENGTH } from '../../src/lib/model/types';
import { CUSTOMS, PHRASE_GROUPS, PHRASES } from '../../src/lib/template/culture';
import { LIST_TEMPLATES } from '../../src/lib/template/list-templates';
import { applyListTemplate } from '../../src/lib/template/lists';
import { OWN_STEPS } from '../../src/lib/model/papers';
import { PAPERS } from '../../src/lib/template/papers';
import { applyProgramTemplate, PROGRAM_TEMPLATE } from '../../src/lib/template/program';
import { phraseView } from '../../src/screens/culture/view';

const LOCALES = ['de', 'vi'] as const;
let n = 0;

beforeEach(async () => {
  n += 1;
  await store.init({ dbName: `content-${n}` });
});

const sorted = (keys: Iterable<string>) => [...keys].sort();
const keysOf = (entries: readonly { key: string }[]) => entries.map((entry) => entry.key);

function texts(node: unknown): string[] {
  return typeof node === 'string' ? [node] : Object.values(node as object).flatMap(texts);
}

describe('Inhalte: Texte', () => {
  it('sind in beiden Sprachen gefüllt, NFC-normalisiert und frei von Pfeilen und Emojis', () => {
    for (const locale of LOCALES) {
      const { program, lists, culture, papers } = dictionaries[locale];
      for (const text of texts([program, lists, culture, papers])) {
        expect(text.trim(), locale).not.toBe('');
        expect(text).toBe(text.normalize('NFC'));
        expect(text).not.toMatch(/[\u2190-\u21ff]|\p{Extended_Pictographic}/u);
      }
    }
  });

  it('gibt es zu jedem Schlüssel der Vorlagen in beiden Sprachen – und umgekehrt', () => {
    for (const locale of LOCALES) {
      const { program, lists, culture, papers } = dictionaries[locale];
      expect(sorted(Object.keys(papers.items))).toEqual(sorted(keysOf(PAPERS)));
      expect(sorted(Object.keys(papers.steps))).toEqual(sorted(new Set([...PAPERS.flatMap(({ steps }) => steps), ...OWN_STEPS])));
      expect(sorted(Object.keys(papers.events))).toEqual(sorted(PAPERS.flatMap(({ event }) => event ?? [])));
      expect(sorted(Object.keys(papers.issued))).toEqual(sorted(keysOf(PAPERS.filter(({ expires }) => expires))));
      expect(sorted(Object.keys(program.events))).toEqual(sorted(keysOf(PROGRAM_TEMPLATE)));
      expect(sorted(Object.keys(program.dress))).toEqual(sorted(keysOf(PROGRAM_TEMPLATE)));
      expect(sorted(Object.keys(lists.templates))).toEqual(sorted(keysOf(LIST_TEMPLATES)));
      for (const { key, items } of LIST_TEMPLATES) {
        expect(sorted(Object.keys(lists.templates[key].items)), key).toEqual(sorted(items));
      }
      expect(sorted(Object.keys(culture.customs))).toEqual(sorted(keysOf(CUSTOMS)));
      expect(sorted(Object.keys(culture.phrases))).toEqual(sorted(keysOf(PHRASES)));
      expect(sorted(Object.keys(culture.groups))).toEqual(sorted(PHRASE_GROUPS));
    }
  });

  it('passen als Titel in die Eingabefelder', () => {
    for (const locale of LOCALES) {
      const { program, lists } = dictionaries[locale];
      for (const { title } of Object.values(program.events)) expect(title.length).toBeLessThanOrEqual(MAX_LENGTH.title);
      for (const template of Object.values(lists.templates)) {
        expect(template.name.length).toBeLessThanOrEqual(MAX_LENGTH.name);
        for (const item of Object.values(template.items)) expect(item.length).toBeLessThanOrEqual(MAX_LENGTH.title);
      }
    }
  });
});

describe('Programm-Vorlage', () => {
  it('hat gültige Uhrzeiten, und innerhalb eines Tages überschneidet sich nichts', () => {
    PROGRAM_TEMPLATE.forEach((entry, index) => {
      expect(isTime(entry.start), entry.key).toBe(true);
      expect(isTime(entry.end), entry.key).toBe(true);
      expect(entry.start < entry.end, entry.key).toBe(true);
      const previous = PROGRAM_TEMPLATE[index - 1];
      if (!previous) return;
      expect(entry.offsetDays, entry.key).toBeGreaterThanOrEqual(previous.offsetDays);
      if (entry.offsetDays === previous.offsetDays) expect(entry.start >= previous.end, entry.key).toBe(true);
    });
  });

  it('lässt nach dem Ausklang mindestens zehn Stunden Ruhe bis zum nächsten Tag', () => {
    const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
    const last = PROGRAM_TEMPLATE.filter((entry) => entry.offsetDays === 0).at(-1)!;
    const first = PROGRAM_TEMPLATE.find((entry) => entry.offsetDays === 1)!;
    expect(24 * 60 - minutes(last.end) + minutes(first.start)).toBeGreaterThanOrEqual(10 * 60);
  });

  it('bringt nach dem Löschen aller Punkte nichts zurück, und ein Text erklärt es', async () => {
    await applyProgramTemplate();
    for (const { key } of PROGRAM_TEMPLATE) await store.remove(templateEventId(key));
    expect(await applyProgramTemplate()).toBe(0);
    expect(store.list('event')).toHaveLength(0);
    expect(dictionaries.de.program.templateNothing).toMatch(/gelöschte kommen nicht zurück/);
    expect(dictionaries.vi.program.templateNothing).toMatch(/đã xóa không được tạo lại/);
  });

  it('verweist nur auf vorhandene Bräuche', () => {
    const customs = new Set<string>(keysOf(CUSTOMS));
    for (const { key, custom } of PROGRAM_TEMPLATE) if (custom) expect(customs.has(custom), key).toBe(true);
  });

  it('legt jeden Punkt ohne eigenen Text und mit Zeitstempel 1 an', async () => {
    expect(await applyProgramTemplate()).toBe(PROGRAM_TEMPLATE.length);
    expect(store.list('event')).toHaveLength(PROGRAM_TEMPLATE.length);
    for (const { key, offsetDays, start, end } of PROGRAM_TEMPLATE) {
      expect(store.get('event', templateEventId(key))).toEqual({
        id: templateEventId(key),
        type: 'event',
        updatedAt: 1,
        deleted: false,
        title: '',
        tpl: key,
        on: { offsetDays },
        start,
        end,
        place: '',
        dress: '',
        note: '',
      });
    }
  });

  it('legt beim zweiten Anwenden nichts doppelt an, holt Gelöschtes nicht zurück und lässt Geändertes stehen', async () => {
    await applyProgramTemplate();
    const gone = templateEventId(PROGRAM_TEMPLATE[0]!.key);
    const changed = templateEventId(PROGRAM_TEMPLATE[1]!.key);
    await store.remove(gone);
    await store.update('event', changed, { title: 'Eigener Titel', start: '10:15' });
    expect(await applyProgramTemplate()).toBe(0);
    expect(store.get('event', gone)).toBeUndefined();
    expect(store.get('event', changed)).toMatchObject({ title: 'Eigener Titel', start: '10:15' });
    expect(store.list('event')).toHaveLength(PROGRAM_TEMPLATE.length - 1);
  });
});

describe('Listen-Vorlagen', () => {
  it('lassen sich nach dem Löschen nicht neu übernehmen, und die Löschfrage sagt das vorher', async () => {
    const { key } = LIST_TEMPLATES[0]!;
    await applyListTemplate(key);
    await store.remove(templateListId(key));
    expect(await applyListTemplate(key)).toBe(0);
    expect(dictionaries.de.lists.confirmDeleteTemplate).toMatch(/Vorlage .*nicht noch einmal/);
    expect(dictionaries.vi.lists.confirmDeleteTemplate).toMatch(/không thể dùng lại bản mẫu/);
  });

  it('haben eindeutige Schlüssel und je 8 bis 14 Einträge', () => {
    expect(LIST_TEMPLATES.length).toBeGreaterThanOrEqual(6);
    expect(new Set(keysOf(LIST_TEMPLATES)).size).toBe(LIST_TEMPLATES.length);
    for (const { key, items } of LIST_TEMPLATES) {
      expect(new Set<string>(items).size, key).toBe(items.length);
      expect(items.length, key).toBeGreaterThanOrEqual(8);
      expect(items.length, key).toBeLessThanOrEqual(14);
    }
  });

  it('legen je eine Liste mit offenen Einträgen in der Reihenfolge der Vorlage an, hinter eigenen Listen', async () => {
    await store.create('list', { name: 'Eigene Liste', order: 5 });
    for (const { key, items } of LIST_TEMPLATES) {
      expect(await applyListTemplate(key)).toBe(items.length + 1);
      const list = store.get('list', templateListId(key))!;
      expect(list).toMatchObject({ name: '', tpl: key, updatedAt: 1 });
      const created = itemsOf(list.id, store.list('listItem'), store.list('list'));
      expect(created.map((item) => item.tpl)).toEqual(items);
      for (const item of created) expect(item).toMatchObject({ title: '', done: false, updatedAt: 1 });
    }
    expect(sortLists(store.list('list')).map((list) => list.tpl)).toEqual([undefined, ...keysOf(LIST_TEMPLATES)]);
  });

  it('legen beim zweiten Anwenden nichts doppelt an und holen Gelöschtes nicht zurück', async () => {
    const { key, items } = LIST_TEMPLATES[0]!;
    await applyListTemplate(key);
    const gone = templateListItemId(key, items[0]!);
    await store.remove(gone);
    expect(await applyListTemplate(key)).toBe(0);
    expect(store.get('listItem', gone)).toBeUndefined();
    expect(store.list('listItem')).toHaveLength(items.length - 1);

    await store.remove(templateListId(key));
    expect(await applyListTemplate(key)).toBe(0);
    expect(store.list('list')).toHaveLength(0);
  });
});

describe('Eheschließung', () => {
  it('sagt bei den Unterlagen, dass die Feier keine Ehe schließt und Nachweise verfallen', () => {
    const { de, vi } = dictionaries;
    expect(de.lists.templates.documents.hint).toMatch(/keine Rechtsberatung.*nicht rechtsgültig.*sechs Monate/);
    expect(vi.lists.templates.documents.hint).toMatch(/không phải tư vấn pháp lý.*đăng ký kết hôn.*sáu tháng/);
    const { items } = LIST_TEMPLATES.find((template) => template.key === 'documents')!;
    expect(items).toEqual(expect.arrayContaining(['registryOffice', 'medicalCertificate']));
  });
});

describe('Bräuche und Sätze', () => {
  it('umfassen Bräuche aus beiden Ländern mit drei bis fünf Sätzen Erklärung', () => {
    expect(new Set(keysOf(CUSTOMS)).size).toBe(CUSTOMS.length);
    expect(CUSTOMS.filter((custom) => custom.origin === 'vn').length).toBeGreaterThanOrEqual(10);
    expect(CUSTOMS.filter((custom) => custom.origin === 'de').length).toBeGreaterThanOrEqual(3);
    for (const locale of LOCALES) {
      const segmenter = new Intl.Segmenter(locale, { granularity: 'sentence' });
      for (const [key, { body }] of Object.entries(dictionaries[locale].culture.customs)) {
        const sentences = [...segmenter.segment(body)].length;
        expect(sentences, `${locale}:${key}`).toBeGreaterThanOrEqual(3);
        expect(sentences, `${locale}:${key}`).toBeLessThanOrEqual(5);
      }
    }
  });

  it('haben mindestens 32 eindeutige Sätze, jede Gruppe ist besetzt', () => {
    expect(PHRASES.length).toBeGreaterThanOrEqual(32);
    expect(new Set(keysOf(PHRASES)).size).toBe(PHRASES.length);
    expect(new Set(PHRASES.map((phrase) => phrase.vi)).size).toBe(PHRASES.length);
    for (const group of PHRASE_GROUPS) expect(PHRASES.some((phrase) => phrase.group === group), group).toBe(true);
  });

  it('verknüpfen jede Anmerkung mit einem Satz', () => {
    const noted = PHRASES.flatMap((phrase) => phrase.note ?? []);
    for (const locale of LOCALES) {
      expect(sorted(Object.keys(dictionaries[locale].culture.phraseNotes))).toEqual(sorted(noted));
    }
  });

  it('erklären bei cô chú, wann bác passt, und der vietnamesischen Seite die deutsche Anrede', () => {
    const elders = PHRASES.filter((phrase) => /cô chú/i.test(phrase.vi));
    expect(elders.length).toBeGreaterThan(0);
    // Wer Deutsch lernt, braucht die Regel der eigenen Sprache nicht, sondern die der deutschen.
    const explains = { de: /älter als eure Eltern[^.]*bác/, vi: /\b(Frau|Herr|Sie|Ihnen)\b/ };
    for (const locale of LOCALES) {
      const { phraseNotes, customs } = dictionaries[locale].culture;
      for (const { key, note } of elders) expect(note && phraseNotes[note], `${locale}:${key}`).toMatch(explains[locale]);
      expect(customs.address.body, locale).toMatch(/bác/);
    }
    expect(dictionaries.de.culture.customs.address.body).toMatch(/jünger ist als eure Eltern, chú oder cô/);
    expect(dictionaries.de.culture.customs.address.body).toMatch(/älter sind als eure Eltern, nennt man bác/);
  });

  it('lehren die vietnamesische Seite Deutsch, das man so sagt, und in beiden Sprachen dieselben Sätze', () => {
    expect(sorted(Object.keys(dictionaries.vi.culture.toGermans))).toEqual(sorted(Object.keys(dictionaries.de.culture.toGermans)));
    const known = new Set<string>(keysOf(PHRASES));
    for (const key of Object.keys(dictionaries.de.culture.toGermans)) expect(known.has(key), key).toBe(true);
    for (const phrase of PHRASES) {
      const { text } = phraseView(phrase, 'vi');
      // Klammern liest die Stimme mit vor; „Tante“ und „Oma“ sagt man nicht zu fremden Gästen.
      expect(text, phrase.key).not.toMatch(/[()]|\b(Tante|Onkel|Oma|Opa)\b/);
    }
  });

  it('richten die deutschen Tipps an die Gastgeber, nicht an den Gast', () => {
    const { customs } = dictionaries.de.culture;
    const keys = ['lunarCalendar', 'ruocDau', 'giaTien', 'teaCeremony', 'aoDai', 'colors', 'phongBi', 'gifts', 'banquet'] as const;
    for (const key of keys) {
      expect(customs[key].tip, key).toMatch(/Gäste|Einladung|aus Deutschland/);
      expect(customs[key].tip, key).toMatch(/\b(Schreibt|Bittet|Erklärt|Sagt|Nennt)\b/);
    }
    expect(customs.phongBi.summary).not.toMatch(/eurem Namen/);
    expect(customs.gifts.body).not.toMatch(/eurer Heimatstadt/);
  });

  it('geben dem Brautpaar Sätze für den Gang von Tisch zu Tisch', () => {
    const inGroup = (group: string) => keysOf(PHRASES.filter((phrase) => phrase.group === group));
    expect(inGroup('thanks')[0]).toBe('thanksForComing');
    expect(inGroup('eating')).toContain('raiseGlass');
  });

  it('empfehlen tôi nicht gegenüber deutlich Älteren', () => {
    const text = dictionaries.de.culture.addressText;
    expect(text).not.toMatch(/immer höflich/);
    expect(text.slice(text.indexOf('Tôi'))).toMatch(/deutlich Älteren .*con oder cháu/);
  });

  it('zeigen in der Aussprachehilfe zu jeder Silbe den richtigen Ton', () => {
    const marks: Record<string, string> = { '\u0300': 'ˋ', '\u0301': 'ˊ', '\u0309': 'ˇ', '\u0303': '˜', '\u0323': 'ˌ' };
    for (const { key, vi, say } of PHRASES) {
      const expected = vi.split(' ').map((syllable) => {
        const tone = [...syllable.normalize('NFD')].find((char) => char in marks);
        return tone ? marks[tone] : '';
      });
      const shown = say.split(' ').map((syllable) => /[ˋˊˇ˜ˌ]/.exec(syllable)?.[0] ?? '');
      expect(shown, key).toEqual(expected);
    }
  });
});
