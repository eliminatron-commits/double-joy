import { describe, expect, it } from 'vitest';
import { cardText } from '../../src/lib/cards/card';
import { eventTitle } from '../../src/lib/data.svelte';
import { inLocale } from '../../src/lib/i18n/index.svelte';
import { addDays, addMonths } from '../../src/lib/model/dates';
import { OFFICE_ID, paperEventId, paperId } from '../../src/lib/model/ids';
import {
  ceremonyDay,
  deadlineOf,
  papersOf,
  papersStanding,
  stepsAfterTap,
  stepsToggled,
  type Paper,
} from '../../src/lib/model/papers';
import type { EventRecord, PaperRecord } from '../../src/lib/model/types';
import { PAPERS } from '../../src/lib/template/papers';
import { MAX_CURVES, rosette } from '../../src/screens/papers/rosette';
import { familyText } from '../../src/screens/papers/share';

const base = { updatedAt: 1_790_000_000_000, deleted: false };
const TODAY = '2027-06-15';

const record = (key: string, steps: string[], extra: Partial<PaperRecord> = {}): PaperRecord => ({
  ...base, id: paperId(key), type: 'paper', tpl: key, title: '', steps, note: '', ...extra,
});
const own = (id: string, extra: Partial<PaperRecord> = {}): PaperRecord => ({
  ...base, id, type: 'paper', title: id, steps: [], note: '', ...extra,
});
const ceremony = (date: string): EventRecord => ({
  ...base, id: paperEventId('ceremony'), type: 'event', title: '', tpl: 'ceremony', on: { date }, place: '', dress: '', note: '', appointment: true,
});
const papers = (...records: PaperRecord[]): Paper[] => papersOf(PAPERS, records);
const one = (key: string, ...records: PaperRecord[]): Paper => papers(...records).find((paper) => paper.key === key)!;

const DOCUMENTS = PAPERS.filter(({ group }) => group !== 'office');
const OFFICE = PAPERS.filter(({ group }) => group === 'office');
const allDocuments = DOCUMENTS.map(({ key, steps }) => record(key, [...steps]));

describe('Unterlagen (P9-A1, P9-A2)', () => {
  it('gibt es alle, ohne dass etwas angelegt wurde: erst die Unterlagen, zuletzt das Standesamt', () => {
    const all = papers();
    expect(all.map(({ key }) => key)).toEqual(PAPERS.map(({ key }) => key));
    expect(all.every(({ done, next, steps, skipped }) => done.length === 0 && next === steps[0] && !skipped)).toBe(true);
    const groups = all.map(({ group }) => group);
    expect(groups.lastIndexOf('vietnamese')).toBeLessThan(groups.indexOf('office'));
  });

  it('Urkunden aus Vietnam brauchen Original, Vorbeglaubigung, Legalisation und Übersetzung in dieser Folge', () => {
    for (const key of ['birthVietnam', 'single']) {
      expect(one(key).steps).toEqual(['obtained', 'precertified', 'legalised', 'translated']);
    }
  });

  it('ein Tipp hakt den nächsten offenen Schritt ab, auch wenn ein späterer schon erledigt ist', () => {
    let current = one('single', record('single', ['translated']));
    const seen: string[][] = [];
    while (current.next !== undefined) {
      const steps = stepsAfterTap(current);
      current = one('single', record('single', steps));
      seen.push([...current.done]);
    }
    expect(seen).toEqual([
      ['obtained', 'translated'],
      ['obtained', 'precertified', 'translated'],
      ['obtained', 'precertified', 'legalised', 'translated'],
    ]);
    // Bei einer fertigen geht der letzte Schritt wieder auf.
    expect(stepsAfterTap(current)).toEqual(['obtained', 'precertified', 'legalised']);
  });

  it('ein einzelner Schritt lässt sich in jeder Reihenfolge umschalten', () => {
    const paper = one('single', record('single', ['obtained', 'translated']));
    expect(stepsToggled(paper, 'legalised')).toEqual(['obtained', 'legalised', 'translated']);
    expect(stepsToggled(paper, 'obtained')).toEqual(['translated']);
  });

  it('eigene Unterlagen stehen vor dem Standesamt, dessen Anschrift ist keine', () => {
    const all = papers(own('b'), own('a', { steps: ['ready'] }), own(OFFICE_ID, { note: 'Musterstraße 1' }));
    expect(all.map(({ id }) => id).slice(DOCUMENTS.length, DOCUMENTS.length + 3)).toEqual(['a', 'b', paperId(OFFICE[0]!.key)]);
    expect(all.filter(({ group }) => group === 'own').map(({ next }) => next)).toEqual([undefined, 'ready']);
    expect(papersStanding(all)).toMatchObject({ ready: 1, total: DOCUMENTS.length + 2 });
  });

  it('was das Paar nicht braucht, zählt nicht mit, auch mit erledigten Schritten nicht', () => {
    const before = papersStanding(papers());
    const after = papersStanding(papers(record('single', ['obtained'], { skipped: true })));
    expect(after).toMatchObject({ total: before.total - 1, stepsTotal: before.stepsTotal - 4, stepsDone: 0, stage: 'start' });
    expect(papersStanding(papers(...allDocuments.slice(1), record(DOCUMENTS[0]!.key, [], { skipped: true })))).toMatchObject({ stage: 'handIn' });
  });
});

describe('Wo das Paar steht (P9-A3)', () => {
  const stage = (...records: PaperRecord[]) => papersStanding(papers(...records)).stage;

  it('geht vom ersten Tag bis nach der Trauung', () => {
    const records: PaperRecord[] = [];
    const stages = [stage()];
    for (const entry of [allDocuments.slice(0, 1), allDocuments.slice(1), ...OFFICE.map(({ key, steps }) => [record(key, [...steps])])]) {
      records.push(...entry);
      stages.push(stage(...records));
    }
    expect(stages).toEqual(['start', 'collect', 'handIn', 'waiting', 'court', 'clearance', 'free', 'married']);
  });

  it('richtet sich nach dem weitesten Schritt, auch wenn frühere Haken fehlen', () => {
    expect(stage(record('exemption', ['granted']))).toBe('clearance');
    expect(stage(record('handIn', ['handedIn']), record('clearance', ['cleared']))).toBe('free');
    expect(stage(record('ceremony', ['married']))).toBe('married');
  });

  it('ein erster Schritt genügt, damit es nicht mehr beim Anfang steht', () => {
    expect(stage(record('birthVietnam', ['obtained']))).toBe('collect');
  });

  it('rät nur zu Vietnam, wenn von dort etwas gebraucht wird', () => {
    const skipped = DOCUMENTS.filter(({ abroad }) => abroad).map(({ key }) => record(key, [], { skipped: true }));
    expect(stage(...skipped)).toBe('collect');
    // Der Satz dazu nennt die Geburtsurkunde: Ist nur sie weggelassen, passt er auch nicht.
    expect(stage(record('birthVietnam', [], { skipped: true }))).toBe('collect');
    expect(stage(record('single', [], { skipped: true }))).toBe('start');
    expect(stage(...DOCUMENTS.map(({ key }) => record(key, [], { skipped: true })))).toBe('handIn');
  });

  it('nennt die nächste Unterlage: Begonnenes zuerst, dann was aus Vietnam kommt, ohne Weggelassenes', () => {
    const upNext = (...records: PaperRecord[]) => papersStanding(papers(...records)).upNext?.key;
    expect(upNext()).toBe('birthVietnam');
    // Der leichte Haken anderswo ändert nichts daran.
    expect(upNext(record('idCard', ['copied']))).toBe('birthVietnam');
    expect(upNext(record('single', ['obtained']))).toBe('single');
    expect(upNext(record('birthVietnam', [], { skipped: true }))).toBe('single');
    const abroad = DOCUMENTS.filter((entry) => entry.abroad).map(({ key, steps }) => record(key, [...steps]));
    expect(upNext(...abroad)).toBe('application');
    expect(upNext(...allDocuments)).toBeUndefined();
  });
});

describe('Frist für die Trauung (P9-A4)', () => {
  const deadline = (records: PaperRecord[], events: EventRecord[] = [], today = TODAY) => deadlineOf(papers(...records), events, today);
  const exemption = (day?: string) => record('exemption', ['granted'], { day });
  const clearance = (day?: string) => record('clearance', ['cleared'], { day });

  it('ist der Tag sechs Monate nach dem Datum, am Monatsende der letzte, den es gibt', () => {
    expect(deadline([exemption('2027-06-15')])).toEqual({ until: '2027-12-15' });
    expect(deadline([exemption('2027-08-31')])).toMatchObject({ until: '2028-02-29' });
    expect(deadline([exemption('2026-08-30')], [], '2026-09-01')).toMatchObject({ until: '2027-02-28' });
  });

  it('nimmt die frühere von Befreiung und Mitteilung', () => {
    expect(deadline([exemption('2027-06-01'), clearance('2027-06-20')])?.until).toBe('2027-12-01');
    expect(deadline([exemption('2027-06-20'), clearance('2027-06-01')])?.until).toBe('2027-12-01');
  });

  it('gibt es nicht ohne Datum, ohne Haken und nach der Trauung', () => {
    expect(deadline([])).toBeUndefined();
    expect(deadline([exemption()])).toBeUndefined();
    expect(deadline([record('exemption', [], { day: '2027-06-01' })])).toBeUndefined();
    expect(deadline([exemption('2027-06-01'), record('ceremony', ['married'])])).toBeUndefined();
  });

  it('meldet einen Trautermin nach der Frist, am letzten Tag noch nicht', () => {
    const records = [exemption('2027-06-01')];
    expect(deadline(records, [ceremony('2027-12-01')])).toEqual({ until: '2027-12-01', ceremony: '2027-12-01' });
    expect(deadline(records, [ceremony('2027-12-02')])).toMatchObject({ problem: 'late' });
  });

  it('drängt ohne Termin in den letzten sechzig Tagen und ist danach vorbei', () => {
    const records = [exemption('2027-06-01')];
    const at = (today: string) => deadline(records, [], today)?.problem;
    expect(at(addDays('2027-12-01', -61))).toBeUndefined();
    expect(at(addDays('2027-12-01', -60))).toBe('pressing');
    expect(at('2027-12-01')).toBe('pressing');
    expect(at('2027-12-02')).toBe('past');
    // Wer rechtzeitig einen Termin hatte, hat sie gehalten: Es fehlt nur der Haken.
    expect(deadline(records, [ceremony('2027-11-20')], '2027-12-02')?.problem).toBeUndefined();
    expect(deadline(records, [ceremony('2028-01-10')], '2027-12-02')?.problem).toBe('past');
  });

  it('liest den Tag nur am Termin der Trauung ab', () => {
    expect(ceremonyDay([{ ...ceremony('2027-09-01'), id: 'anderer' }])).toBeUndefined();
    expect(ceremonyDay([ceremony('2027-09-01')])).toBe('2027-09-01');
  });
});

describe('Monate addieren', () => {
  it('bleibt am selben Tag oder am letzten des Monats, über Jahre und zurück', () => {
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29');
    expect(addMonths('2027-11-30', 3)).toBe('2028-02-29');
    expect(addMonths('2027-03-31', -1)).toBe('2027-02-28');
    expect(addMonths('2027-07-15', 12)).toBe('2028-07-15');
  });
});

describe('Rosette', () => {
  const inked = (done: number, total: number): number => rosette(done, total).filter((curve) => curve.inked).length;

  it('wächst mit jedem Schritt und ist genau dann ganz gefärbt, wenn alles erledigt ist', () => {
    for (const total of [1, 5, 16, 17, 24, 40]) {
      const counts = Array.from({ length: total + 1 }, (_, done) => inked(done, total));
      expect(counts).toEqual([...counts].sort((a, b) => a - b));
      const curves = rosette(0, total).length;
      expect(curves).toBeLessThanOrEqual(MAX_CURVES);
      expect(counts[0]).toBe(0);
      expect(counts[total]).toBe(curves);
      if (total > 1) expect(counts[total - 1]).toBeLessThan(curves);
    }
  });

  it('steht ohne Unterlagen leer und verteilt jeden Zug nur einmal', () => {
    expect(inked(0, 0)).toBe(0);
    const angles = rosette(7, 17).map(({ angle }) => angle);
    expect(new Set(angles).size).toBe(17);
    expect(Math.max(...angles)).toBeLessThan(180);
  });
});

describe('Nachricht an die Familie', () => {
  it('ist auch auf dem deutschen Gerät vietnamesisch und nennt nur, was in Vietnam zu tun ist', () => {
    for (const paper of papers().filter(({ abroad }) => abroad)) {
      const text = inLocale('de', () => familyText(paper));
      expect(text).toBe(inLocale('vi', () => familyText(paper)));
      expect(text).toMatch(/^\p{Lu}[^\n]+\n\n/u);
      expect(text).toContain('1. ');
      expect(text).toContain('3. ');
      expect(text).not.toContain('4. ');
      expect(text).not.toMatch(/papers\./);
    }
  });

  it('sagt, wofür die Urkunde ist, dass für die Legalisation eine Übersetzung beiliegen muss und keine Apostille hilft', () => {
    for (const paper of papers().filter(({ abroad }) => abroad)) {
      const lines = familyText(paper).split('\n');
      expect(lines.some((line) => line.includes('kết hôn tại Đức'))).toBe(true);
      expect(lines.find((line) => line.startsWith('2. '))).toContain('Apostille');
      expect(lines.find((line) => line.startsWith('3. '))).toContain('bản dịch tiếng Đức');
    }
    expect(familyText(one('single'))).toContain('số hộ chiếu');
    expect(familyText(one('single'))).toContain('giấy ủy quyền');
  });
});

describe('Termine beim Standesamt auf der Einladungskarte', () => {
  it('stehen mit ihrem Namen in der Sprache der Karte da', () => {
    const event = { title: '', tpl: 'ceremony', appointment: true, start: '10:00', place: '' };
    const { when } = cardText({ occasion: 'invite', language: 'both', names: ['Gast Eins'], event });
    for (const [locale, text] of [['vi', when?.main], ['de', when?.second]] as const) {
      expect(text).toContain(inLocale(locale, () => eventTitle(event)));
      expect(text).not.toContain('events.');
    }
  });
});
