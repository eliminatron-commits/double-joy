import { describe, expect, it } from 'vitest';
import { createIcs, icsFile, type IcsInput } from '../../src/lib/export/ics';
import { headcount } from '../../src/lib/model/headcount';
import { openPayments, type When } from '../../src/lib/model/instalments';
import type { BudgetItemRecord, EventRecord, PaymentRecord, TaskRecord } from '../../src/lib/model/types';

const base = { updatedAt: 1, deleted: false };

const event = (id: string, data: Partial<EventRecord> = {}): EventRecord => ({
  ...base,
  id,
  type: 'event',
  title: `Programmpunkt ${id}`,
  on: { date: '2027-03-14' },
  place: '',
  dress: '',
  note: '',
  ...data,
});

const task = (id: string, data: Partial<TaskRecord> = {}): TaskRecord => ({
  ...base,
  id,
  type: 'task',
  title: `Aufgabe ${id}`,
  done: false,
  note: '',
  ...data,
});

const item = (id: string, data: Partial<BudgetItemRecord> = {}): BudgetItemRecord => ({
  ...base,
  id,
  type: 'budgetItem',
  title: `Posten ${id}`,
  plan: 100,
  currency: 'EUR',
  note: '',
  ...data,
});

const input = (data: Partial<IcsInput> = {}): IcsInput => ({
  events: [],
  tasks: [],
  payments: [],
  wedding: undefined,
  texts: {
    eventTitle: (entry) => entry.title,
    taskTitle: (entry) => entry.title,
    paymentTitle: ({ item, part }) => `Zahlung: ${item.title}${part ? ` (${part.index + 1}/${part.count})` : ''}`,
  },
  now: new Date('2026-05-06T07:08:09.123Z'),
  ...data,
});

const payment = (id: string, budgetItemId: string, amount: number, date: string): PaymentRecord => ({
  ...base,
  id,
  type: 'payment',
  budgetItemId,
  amount,
  currency: 'EUR',
  date,
  kind: 'deposit',
});

/** Was die App der Datei übergibt: die offenen Beträge mit Tag. */
const open = (items: BudgetItemRecord[], payments: PaymentRecord[] = [], when: When = {}) =>
  openPayments(items, payments, headcount([]), undefined, when);

/** Hebt die Faltung auf und liefert die logischen Zeilen. */
const unfold = (ics: string): string[] => ics.replace(/\r\n /g, '').split('\r\n').slice(0, -1);

/** Die Zeilen je VEVENT. */
function vevents(ics: string): string[][] {
  const out: string[][] = [];
  let current: string[] | undefined;
  for (const line of unfold(ics)) {
    if (line === 'BEGIN:VEVENT') current = [];
    else if (line === 'END:VEVENT') {
      out.push(current!);
      current = undefined;
    } else current?.push(line);
  }
  return out;
}

const only = (data: Partial<IcsInput>): string[] => {
  const all = vevents(createIcs(input(data)));
  expect(all).toHaveLength(1);
  return all[0]!;
};

describe('Kalenderdatei: Hochzeitstag', () => {
  const texts = { ...input().texts, weddingTitle: 'Hochzeit' };

  it('steht als ganzer Tag darin, sobald ein Datum feststeht', () => {
    const entry = only({ wedding: { date: '2028-03-04' }, texts });
    expect(entry).toContain('SUMMARY:Hochzeit');
    expect(entry).toContain('DTSTART;VALUE=DATE:20280304');
    expect(entry).toContain('DTEND;VALUE=DATE:20280305');
  });

  it('fehlt ohne Datum und ohne Titel (Festprogramm allein)', () => {
    expect(vevents(createIcs(input({ wedding: undefined, texts })))).toHaveLength(0);
    expect(vevents(createIcs(input({ wedding: { date: '2028-03-04' } })))).toHaveLength(0);
  });
});

describe('Kalenderdatei: Aufbau', () => {
  it('hat Rahmen, Pflichtangaben und nur CRLF als Zeilenende', () => {
    const ics = createIcs(input({ events: [event('a')] }));
    const lines = unfold(ics);
    expect(lines[0]).toBe('BEGIN:VCALENDAR');
    expect(lines).toContain('VERSION:2.0');
    expect(lines.some((line) => line.startsWith('PRODID:'))).toBe(true);
    expect(lines.at(-1)).toBe('END:VCALENDAR');
    expect(ics.endsWith('\r\n')).toBe(true);
    expect(ics.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
  });

  it('gibt jedem Datensatz eine stabile Kennung und den Zeitstempel in UTC', () => {
    const data = { events: [event('e1')], tasks: [task('t1', { due: { date: '2027-01-02' } })] };
    const first = vevents(createIcs(input(data)));
    const later = vevents(createIcs(input({ ...data, now: new Date('2026-08-01T00:00:00Z') })));
    expect(first[0]).toContain('UID:e1@double-joy');
    expect(first[1]).toContain('UID:t1@double-joy');
    expect(later[0]).toContain('UID:e1@double-joy');
    expect(first[0]).toContain('DTSTAMP:20260506T070809Z');
  });

  it('liefert eine Datei mit Typ und Tagesnamen', async () => {
    const data = input({ events: [event('a')], now: new Date(2026, 4, 6, 12) });
    const file = icsFile(data);
    expect(file.name).toBe('double-joy-2026-05-06.ics');
    expect(file.type).toBe('text/calendar');
    expect(await file.text()).toBe(createIcs(data));
  });
});

describe('Kalenderdatei: Text', () => {
  it('schützt Komma, Semikolon, Rückstrich und Zeilenumbrüche', () => {
    const lines = only({ events: [event('a', { title: 'A, B; C\\D', note: 'eins\r\nzwei\ndrei\rvier', place: 'Saal 1, Ost' })] });
    expect(lines).toContain('SUMMARY:A\\, B\\; C\\\\D');
    expect(lines).toContain('LOCATION:Saal 1\\, Ost');
    expect(lines).toContain('DESCRIPTION:eins\\nzwei\\ndrei\\nvier');
  });

  it('macht aus weiteren Umbruchzeichen Zeilenumbrüche und entfernt Steuerzeichen, außer Tab', () => {
    const title = 'a\u000bb\u000cc\u2028d\u2029e\u0000\u0008\u000e\u001f\u007ff\tg';
    const ics = createIcs(input({ events: [event('a', { title, start: '10:00' })] }));
    const lines = vevents(ics)[0]!;
    expect(lines).toContain('SUMMARY:a\\nb\\nc\\nd\\nef\tg');
    // Auch die Erinnerung wiederholt den Titel.
    expect(lines).toContain('DESCRIPTION:a\\nb\\nc\\nd\\nef\tg');
    expect(ics.replace(/\r\n|\t/g, '')).not.toMatch(/[\p{Cc}\u2028\u2029]/u);
  });

  it('faltet nach 75 Oktetten, ohne ein Zeichen zu zerteilen', () => {
    // Zeichen mit 1, 2, 3 und 4 Oktetten, damit die Grenze an jeder Stelle einmal mitten hineinfiele.
    const title = 'aăệ💍'.repeat(40);
    const ics = createIcs(input({ events: [event('a', { title })] }));
    const encoder = new TextEncoder();
    const physical = ics.split('\r\n');
    for (const line of physical) {
      expect(encoder.encode(line).length).toBeLessThanOrEqual(75);
      // Ein halbes Ersatzpaar ließe sich nicht verlustfrei nach UTF-8 und zurück wandeln.
      expect(new TextDecoder().decode(encoder.encode(line))).toBe(line);
    }
    expect(physical.some((line) => line.startsWith(' '))).toBe(true);
    expect(unfold(ics)).toContain(`SUMMARY:${title}`);
  });

  it('füllt eine Zeile bis genau 75 Oktette', () => {
    const ics = createIcs(input({ events: [event('a', { title: 'x'.repeat(200) })] }));
    const start = ics.split('\r\n').find((line) => line.startsWith('SUMMARY:'))!;
    expect(start).toHaveLength(75);
  });
});

describe('Kalenderdatei: Programmpunkte', () => {
  it('nennt Uhrzeiten in vietnamesischer Zeit und beschreibt die Zeitzone', () => {
    const ics = createIcs(input({ events: [event('a', { start: '09:30', end: '11:00', dress: 'Áo dài' })] }));
    const lines = vevents(ics)[0]!;
    expect(lines).toContain('DTSTART;TZID=Asia/Ho_Chi_Minh:20270314T093000');
    expect(lines).toContain('DTEND;TZID=Asia/Ho_Chi_Minh:20270314T110000');
    expect(lines).toContain('DESCRIPTION:Áo dài');
    expect(lines).toContain('TRIGGER:-PT1H');
    const all = unfold(ics);
    expect(all).toContain('BEGIN:VTIMEZONE');
    expect(all).toContain('TZID:Asia/Ho_Chi_Minh');
    expect(all.filter((line) => line === 'TZOFFSETTO:+0700')).toHaveLength(1);
    expect(all).not.toContain('BEGIN:DAYLIGHT');
    expect(all.indexOf('END:VTIMEZONE')).toBeLessThan(all.indexOf('BEGIN:VEVENT'));
  });

  it('gibt Terminen keine Zeitzone, damit 15 Uhr in Deutschland 15 Uhr bleibt', () => {
    const fitting = event('a', { on: { date: '2027-01-12' }, start: '15:00', end: '16:00', appointment: true });
    const ics = createIcs(input({ events: [fitting] }));
    const lines = vevents(ics)[0]!;
    expect(lines).toContain('DTSTART:20270112T150000');
    expect(lines).toContain('DTEND:20270112T160000');
    expect(lines).toContain('TRIGGER:-PT1H');
    // Ohne Punkt des Festprogramms mit Uhrzeit braucht die Datei keine Zeitzone.
    expect(ics).not.toContain('TZID');
    expect(ics).not.toContain('VTIMEZONE');
  });

  it('führt Festprogramm und Termine nebeneinander, auch über Mitternacht', () => {
    const events = [
      event('fest', { start: '09:00' }),
      event('termin', { on: { date: '2027-12-31' }, start: '23:00', end: '00:30', appointment: true }),
    ];
    const ics = createIcs(input({ events }));
    const [fest, appointment] = vevents(ics);
    expect(fest).toContain('DTSTART;TZID=Asia/Ho_Chi_Minh:20270314T090000');
    expect(appointment).toContain('DTSTART:20271231T230000');
    expect(appointment).toContain('DTEND:20280101T003000');
    expect(unfold(ics)).toContain('BEGIN:VTIMEZONE');
  });

  it('legt ein Ende vor dem Beginn auf den Folgetag', () => {
    const lines = only({ events: [event('a', { on: { date: '2027-12-31' }, start: '22:00', end: '01:00' })] });
    expect(lines).toContain('DTSTART;TZID=Asia/Ho_Chi_Minh:20271231T220000');
    expect(lines).toContain('DTEND;TZID=Asia/Ho_Chi_Minh:20280101T010000');
  });

  it('lässt ein fehlendes oder gleiches Ende weg', () => {
    for (const end of [undefined, '10:00']) {
      const lines = only({ events: [event('a', { start: '10:00', end })] });
      expect(lines.some((line) => line.startsWith('DTEND'))).toBe(false);
    }
  });

  it('führt Punkte ohne Uhrzeit ganztägig, ohne Zeitzone und ohne Erinnerung', () => {
    const ics = createIcs(input({ events: [event('a')] }));
    const lines = vevents(ics)[0]!;
    expect(lines).toContain('DTSTART;VALUE=DATE:20270314');
    expect(lines).toContain('DTEND;VALUE=DATE:20270315');
    expect(lines).not.toContain('BEGIN:VALARM');
    expect(ics).not.toContain('VTIMEZONE');
  });

  it('rechnet Abstände vom Hochzeitstag und lässt sie ohne Datum weg', () => {
    const events = [event('a', { on: { offsetDays: -1 } })];
    expect(only({ events, wedding: { date: '2027-03-01' } })).toContain('DTSTART;VALUE=DATE:20270228');
    expect(vevents(createIcs(input({ events })))).toHaveLength(0);
  });
});

describe('Kalenderdatei: Aufgaben und Zahlungen', () => {
  it('trägt offene Aufgaben ganztägig ein und erinnert am Vortag um 9 Uhr', () => {
    const lines = only({
      tasks: [
        task('offen', { due: { offsetDays: -10 }, note: 'Notiz' }),
        task('erledigt', { due: { date: '2027-01-01' }, done: true }),
        task('ohne-frist'),
      ],
      wedding: { date: '2027-03-14' },
    });
    expect(lines).toContain('UID:offen@double-joy');
    expect(lines).toContain('DTSTART;VALUE=DATE:20270304');
    expect(lines).toContain('DESCRIPTION:Notiz');
    const alarm = lines.slice(lines.indexOf('BEGIN:VALARM'), lines.indexOf('END:VALARM'));
    expect(alarm).toContain('ACTION:DISPLAY');
    expect(alarm).toContain('DESCRIPTION:Aufgabe offen');
    // 15 Stunden vor 0 Uhr des Fälligkeitstags.
    expect(alarm).toContain('TRIGGER:-PT15H');
  });

  it('trägt Zahlungen mit Fälligkeit ein und erinnert drei Tage vorher', () => {
    const lines = only({ payments: open([item('p', { dueDate: '2027-02-10' }), item('ohne')]) });
    expect(lines).toContain('SUMMARY:Zahlung: Posten p');
    expect(lines).toContain('DTSTART;VALUE=DATE:20270210');
    expect(lines).toContain('TRIGGER:-P2DT15H');
  });

  const inRates = item('saal', {
    plan: 100_000,
    note: 'laut Vertrag',
    instalments: [
      { id: 'a', percent: 30, due: { date: '2027-01-10' } },
      { id: 'b', amount: 20_000, due: { offsetDays: -30 } },
      { id: 'c', due: { offsetDays: -7 } },
    ],
  });
  const entries = (data: Partial<IcsInput>) =>
    vevents(createIcs(input(data))).map((lines) =>
      ['UID:', 'DTSTART', 'SUMMARY:'].map((key) => lines.find((line) => line.startsWith(key))),
    );

  it('führt jede offene Rate als eigenen Eintrag mit eigener Kennung', () => {
    const when = { weddingDate: '2027-03-14' };
    const ics = createIcs(input({ payments: open([inRates], [], when) }));
    expect(entries({ payments: open([inRates], [], when) })).toEqual([
      ['UID:saal:a@double-joy', 'DTSTART;VALUE=DATE:20270110', 'SUMMARY:Zahlung: Posten saal (1/3)'],
      ['UID:saal:b@double-joy', 'DTSTART;VALUE=DATE:20270212', 'SUMMARY:Zahlung: Posten saal (2/3)'],
      ['UID:saal:c@double-joy', 'DTSTART;VALUE=DATE:20270307', 'SUMMARY:Zahlung: Posten saal (3/3)'],
    ]);
    for (const lines of vevents(ics)) {
      expect(lines).toContain('DESCRIPTION:laut Vertrag');
      expect(lines).toContain('TRIGGER:-P2DT15H');
    }
  });

  it('lässt bezahlte Raten weg und verschiebt die übrigen mit dem Hochzeitsdatum bei gleicher Kennung', () => {
    // 350 € decken die erste Rate (300 €) und 50 € der zweiten.
    const paid = [payment('z', 'saal', 35_000, '2026-12-01')];
    expect(entries({ payments: open([inRates], paid, { weddingDate: '2027-04-14' }) })).toEqual([
      ['UID:saal:b@double-joy', 'DTSTART;VALUE=DATE:20270315', 'SUMMARY:Zahlung: Posten saal (2/3)'],
      ['UID:saal:c@double-joy', 'DTSTART;VALUE=DATE:20270407', 'SUMMARY:Zahlung: Posten saal (3/3)'],
    ]);
  });

  it('führt eine Zahlung mit künftigem Datum als eigenen Eintrag an ihrem Tag', () => {
    const later = [payment('z', 'saal', 30_000, '2027-01-05')];
    const when = { weddingDate: '2027-03-14', today: '2026-12-22' };
    expect(entries({ payments: open([inRates], later, when) })).toEqual([
      ['UID:z@double-joy', 'DTSTART;VALUE=DATE:20270105', 'SUMMARY:Zahlung: Posten saal'],
      // Die 300 € sind damit verplant: Die erste Rate steht nicht noch einmal da.
      ['UID:saal:b@double-joy', 'DTSTART;VALUE=DATE:20270212', 'SUMMARY:Zahlung: Posten saal (2/3)'],
      ['UID:saal:c@double-joy', 'DTSTART;VALUE=DATE:20270307', 'SUMMARY:Zahlung: Posten saal (3/3)'],
    ]);
  });
});
