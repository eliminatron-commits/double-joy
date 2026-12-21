import { describe, expect, it } from 'vitest';
import {
  addDays,
  compareDue,
  diffDays,
  effectiveDay,
  isDay,
  isTime,
  isOverdue,
  today,
} from '../../src/lib/model/dates';
import type { Due } from '../../src/lib/model/types';

describe('Kalendertage', () => {
  it('erkennt gültige Tage', () => {
    expect(isDay('2028-02-29')).toBe(true);
    expect(isDay('2027-02-29')).toBe(false);
    expect(isDay('2028-13-01')).toBe(false);
    expect(isDay('28-02-01')).toBe(false);
    expect(isDay(undefined)).toBe(false);
  });

  it('rechnet über Monats- und Jahresgrenzen', () => {
    expect(addDays('2028-01-31', 1)).toBe('2028-02-01');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
    expect(addDays('2027-12-31', 1)).toBe('2028-01-01');
    expect(addDays('2028-03-26', 7)).toBe('2028-04-02'); // über die Zeitumstellung
    expect(diffDays('2028-01-01', '2028-12-31')).toBe(365);
    expect(diffDays('2028-03-05', '2028-03-01')).toBe(-4);
  });

  it('liefert den Kalendertag des Geräts', () => {
    expect(today(new Date(2028, 1, 5, 23, 59))).toBe('2028-02-05');
    expect(today(new Date(2028, 1, 5, 0, 0))).toBe('2028-02-05');
  });
});

describe('Fristen', () => {
  const fixed: Due = { date: '2027-11-15' };
  const sixMonthsBefore: Due = { offsetDays: -180 };
  const weekAfter: Due = { offsetDays: 7 };

  it('löst relative Fristen mit Hochzeitsdatum auf', () => {
    expect(effectiveDay(sixMonthsBefore, '2028-02-05')).toBe('2027-08-09');
    expect(effectiveDay(weekAfter, '2028-02-05')).toBe('2028-02-12');
    expect(effectiveDay(fixed, '2028-02-05')).toBe('2027-11-15');
  });

  it('hat ohne Hochzeitsdatum keinen Tag für relative Fristen', () => {
    expect(effectiveDay(sixMonthsBefore, undefined)).toBeUndefined();
    expect(effectiveDay(fixed, undefined)).toBe('2027-11-15');
    expect(effectiveDay(undefined, '2028-02-05')).toBeUndefined();
  });

  it('wandert mit dem Hochzeitsdatum', () => {
    expect(effectiveDay(sixMonthsBefore, '2028-03-05')).toBe('2027-09-07');
  });

  it('ist nur mit tatsächlichem Tag überfällig', () => {
    expect(isOverdue(fixed, undefined, '2027-11-16')).toBe(true);
    expect(isOverdue(fixed, undefined, '2027-11-15')).toBe(false);
    expect(isOverdue(sixMonthsBefore, undefined, '2030-01-01')).toBe(false);
    expect(isOverdue(sixMonthsBefore, '2028-02-05', '2027-08-10')).toBe(true);
    expect(isOverdue(undefined, '2028-02-05', '2030-01-01')).toBe(false);
  });

  it('sortiert datierte Fristen zuerst, dann relative nach Abstand, zuletzt ohne Frist', () => {
    const items: (Due | undefined)[] = [undefined, weekAfter, fixed, sixMonthsBefore, { date: '2027-01-01' }];
    const sorted = [...items].sort((a, b) => compareDue(a, b, undefined));
    expect(sorted).toEqual([{ date: '2027-01-01' }, fixed, sixMonthsBefore, weekAfter, undefined]);

    const withDate = [...items].sort((a, b) => compareDue(a, b, '2028-02-05'));
    expect(withDate).toEqual([{ date: '2027-01-01' }, sixMonthsBefore, fixed, weekAfter, undefined]);
  });
});

describe('Uhrzeit', () => {
  it('nimmt nur HH:MM zwischen 00:00 und 23:59', () => {
    for (const value of ['00:00', '09:30', '19:05', '23:59']) expect(isTime(value), value).toBe(true);
    for (const value of ['24:00', '9:30', '12:60', '12:5', '', '12:30:00', 930, undefined]) expect(isTime(value), String(value)).toBe(false);
  });
});
