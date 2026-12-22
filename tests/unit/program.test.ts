import { describe, expect, it } from 'vitest';
import { eventDay, groupByDay, liveState, sortEvents } from '../../src/lib/model/program';
import type { EventRecord } from '../../src/lib/model/types';
import { isValidRecord } from '../../src/lib/model/validate';

const event = (id: string, extra: Partial<EventRecord> = {}): EventRecord => ({
  updatedAt: 1, deleted: false, id, type: 'event', title: id, on: { offsetDays: 0 }, place: '', dress: '', note: '',
  ...extra,
});
const wedding = { date: '2028-03-01' };
const ids = (events: readonly EventRecord[]) => events.map((entry) => entry.id);

describe('Reihenfolge der Programmpunkte', () => {
  const events = [
    event('abend', { start: '18:00' }),
    event('ohneZeit'),
    event('vortag', { on: { offsetDays: -1 }, start: '20:00' }),
    event('fest', { on: { date: '2028-03-02' } }),
    event('morgen', { start: '07:30' }),
  ];

  it('rechnet den Tag auch über das Schaltjahr und kennt ohne Datum keinen', () => {
    expect(eventDay(events[2]!, wedding)).toBe('2028-02-29');
    expect(eventDay(events[2]!, undefined)).toBeUndefined();
    expect(eventDay(events[3]!, undefined)).toBe('2028-03-02');
  });

  it('sortiert nach Tag und Beginn, ohne Uhrzeit zuerst', () => {
    expect(ids(sortEvents(events, wedding))).toEqual(['vortag', 'ohneZeit', 'morgen', 'abend', 'fest']);
  });

  it('stellt ohne Hochzeitsdatum die Punkte ohne Tag ans Ende', () => {
    expect(ids(sortEvents(events, undefined))).toEqual(['fest', 'vortag', 'ohneZeit', 'morgen', 'abend']);
  });

  it('gruppiert je Tag', () => {
    expect(groupByDay(events, wedding).map((group) => [group.day, ids(group.events)])).toEqual([
      ['2028-02-29', ['vortag']],
      ['2028-03-01', ['ohneZeit', 'morgen', 'abend']],
      ['2028-03-02', ['fest']],
    ]);
    expect(groupByDay(events, undefined).at(-1)!.day).toBeUndefined();
  });
});

describe('Läuft gerade und kommt als Nächstes', () => {
  const events = [
    event('a', { start: '10:00', end: '11:00' }),
    event('b', { start: '14:00' }),
    event('c', { start: '15:00' }),
    event('party', { start: '22:00', end: '02:00' }),
    event('ohneZeit'),
  ];
  const at = (time: string, day = '2028-03-01') => liveState(events, wedding, day, time);

  it('zeigt Fortschritt und Abstand zum Nächsten', () => {
    const state = at('10:15');
    expect([state.current?.id, state.progress, state.next?.id, state.minutesToNext]).toEqual(['a', 0.25, 'b', 225]);
  });

  it('beginnt mit dem Start und endet mit dem Ende', () => {
    expect(at('10:00').current?.id).toBe('a');
    expect(at('11:00').current).toBeUndefined();
  });

  it('lässt einen Punkt ohne Ende bis zum nächsten Beginn laufen', () => {
    expect(at('14:30')).toMatchObject({ current: { id: 'b' }, progress: 0.5 });
    expect(at('15:00').current?.id).toBe('c');
  });

  it('begrenzt einen Punkt ohne Ende auf zwei Stunden', () => {
    expect(at('16:59').current?.id).toBe('c');
    expect(at('17:00').current).toBeUndefined();
  });

  it('behandelt Punkte über Mitternacht, auch am Folgetag', () => {
    expect(at('23:00')).toMatchObject({ current: { id: 'party' }, progress: 0.25 });
    expect(at('01:00', '2028-03-02')).toMatchObject({ current: { id: 'party' }, progress: 0.75 });
    expect(at('02:00', '2028-03-02')).toEqual({});
  });

  it('nimmt bei Überlappung den zuletzt begonnenen Punkt', () => {
    const overlapping = [event('lang', { start: '09:00', end: '18:00' }), event('kurz', { start: '12:00', end: '13:00' })];
    expect(liveState(overlapping, wedding, '2028-03-01', '12:30').current?.id).toBe('kurz');
    expect(liveState(overlapping, wedding, '2028-03-01', '13:30').current?.id).toBe('lang');
  });

  it('nennt den nächsten Punkt auch Tage vorher', () => {
    expect(at('10:00', '2028-02-28')).toEqual({ next: events[0], minutesToNext: 2 * 1440 });
  });

  it('kennt ohne Hochzeitsdatum weder laufende noch nächste Punkte', () => {
    expect(liveState(events, undefined, '2028-03-01', '10:15')).toEqual({});
  });
});

describe('Termine', () => {
  it('laufen am Festtag nicht mit und stehen auch nicht als Nächstes an', () => {
    const events = [
      event('termin', { start: '10:00', end: '11:00', appointment: true }),
      event('spaeter', { start: '12:00', appointment: true }),
      event('trauung', { start: '14:00' }),
    ];
    expect(liveState(events, wedding, '2028-03-01', '10:30')).toEqual({ next: events[2], minutesToNext: 210 });
  });

  it('tragen ein Ja-Nein-Merkmal, das auch fehlen darf', () => {
    expect(isValidRecord(event('a'))).toBe(true);
    expect(isValidRecord(event('a', { appointment: true }))).toBe(true);
    expect(isValidRecord({ ...event('a'), appointment: 'ja' })).toBe(false);
  });

  it('dürfen den Dienstleister nennen, aber nur als Kennung', () => {
    expect(isValidRecord(event('a', { appointment: true, vendorId: 'v1' }))).toBe(true);
    expect(isValidRecord({ ...event('a'), vendorId: 1 })).toBe(false);
    expect(isValidRecord({ ...event('a'), vendorId: null })).toBe(false);
  });
});
