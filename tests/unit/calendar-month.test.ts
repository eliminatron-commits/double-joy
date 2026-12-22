import { describe, expect, it } from 'vitest';
import { checkDay } from '../../src/lib/lunar/day-check';
import type { AgendaEntry } from '../../src/lib/model/agenda';
import type { Day, GuestRecord, TaskRecord, WeddingRecord } from '../../src/lib/model/types';
import { dayInMonth, monthCells, searchStart, shiftMonth } from '../../src/screens/calendar/month';

const base = { updatedAt: 1, deleted: false } as const;
const task: TaskRecord = { ...base, id: 't', type: 'task', title: 'Aufgabe Eins', done: false, note: '' };
const wedding: WeddingRecord = { ...base, id: 'setting:wedding', type: 'wedding', date: '2028-03-04' };

describe('Monatswechsel', () => {
  it('geht über den Jahreswechsel in beide Richtungen', () => {
    expect(shiftMonth('2027-12', 1)).toBe('2028-01');
    expect(shiftMonth('2028-01', -1)).toBe('2027-12');
    expect(shiftMonth('2028-03', 0)).toBe('2028-03');
    expect(shiftMonth('2028-03', -27)).toBe('2025-12');
  });

  it('kommt nach Hin- und Zurückblättern wieder an', () => {
    let month = '2026-05';
    for (let step = 0; step < 30; step += 1) month = shiftMonth(month, 1);
    expect(month).toBe('2028-11');
    for (let step = 0; step < 30; step += 1) month = shiftMonth(month, -1);
    expect(month).toBe('2026-05');
  });

  it('wählt im laufenden Monat heute, sonst den Ersten', () => {
    expect(dayInMonth('2027-06', '2027-06-15')).toBe('2027-06-15');
    expect(dayInMonth('2027-07', '2027-06-15')).toBe('2027-07-01');
  });

  it('sucht gute Tage nie in der Vergangenheit', () => {
    expect(searchStart('2027-05', '2027-06-15')).toBe('2027-06-15');
    expect(searchStart('2027-06', '2027-06-15')).toBe('2027-06-15');
    expect(searchStart('2028-03', '2027-06-15')).toBe('2028-03-01');
  });
});

describe('Zellen des Monatsblatts', () => {
  const guests: GuestRecord[] = [];
  const day = '2028-03-04';
  const entries = new Map<Day, AgendaEntry[]>([
    [
      day,
      [
        { kind: 'wedding', day, wedding },
        { kind: 'task', day, task },
        { kind: 'task', day, task: { ...task, id: 't2' } },
        { kind: 'arrival', day, guests, persons: 1 },
        { kind: 'departure', day, guests, persons: 1 },
      ],
    ],
  ]);
  const cells = monthCells('2028-03', entries, {});
  const cell = (wanted: Day) => cells.find((entry) => entry.day === wanted)!;

  it('zeigt je Art einen Punkt, zählt aber jeden Eintrag', () => {
    expect(cell(day)).toMatchObject({ marks: ['task', 'travel'], entries: 5 });
    expect(cell('2028-03-05')).toMatchObject({ marks: [], entries: 0 });
  });

  it('zeigt höchstens drei Punkte', () => {
    const item = { ...base, id: 'i', type: 'budgetItem', title: 'Saal', plan: 1, currency: 'EUR', note: '' } as const;
    const event = { ...base, id: 'e', type: 'event', title: 'Feier', on: { date: day }, place: '', dress: '', note: '' } as const;
    const full = new Map<Day, AgendaEntry[]>([
      [
        day,
        [
          ...entries.get(day)!,
          { kind: 'payment', day, dueDate: day, key: item.id, item, rest: 1, currency: 'EUR' },
          { kind: 'event', day, event },
        ],
      ],
    ]);
    const marks = monthCells('2028-03', full, {}).find((entry) => entry.day === day)!.marks;
    expect(marks).toEqual(['event', 'task', 'payment']);
  });

  it('kennzeichnet Nachbartage und genau die Mondtage 1 und 15', () => {
    expect(cells.filter((entry) => entry.inMonth)).toHaveLength(31);
    expect(cell('2028-02-29').inMonth).toBe(false);
    // Tết 2028 fällt auf den 26. Januar, der 1. Tag des 3. Mondmonats auf den 26. März.
    expect(cells.filter((entry) => entry.moonDay).map((entry) => [entry.day, entry.lunar.day])).toEqual([
      ['2028-03-10', 15],
      ['2028-03-26', 1],
    ]);
  });

  it('berücksichtigt bei guten Tagen die Geburtstage', () => {
    const births = { birthA: '1996-06-01', birthB: '1995-06-01' };
    const own = monthCells('2028-03', entries, births);
    expect(own.map((entry) => entry.good)).toEqual(own.map((entry) => checkDay(entry.day, births).rating === 'good'));
    expect(own.map((entry) => entry.good)).not.toEqual(cells.map((entry) => entry.good));
  });
});
