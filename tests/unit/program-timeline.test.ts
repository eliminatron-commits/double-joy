import { afterEach, describe, expect, it } from 'vitest';
import { applyLocale } from '../../src/lib/i18n/index.svelte';
import type { EventRecord } from '../../src/lib/model/types';
import { PROGRAM_TEMPLATE } from '../../src/lib/template/program';
import { dayTitle, durationText, offsetLabel } from '../../src/screens/program/labels';
import { programText } from '../../src/screens/program/share-text';
import { SYMBOL_OF, SYMBOLS } from '../../src/screens/program/symbols';
import { dayKey, durationOf, gapHeight, programDays, tailFor, timeline, upcomingRows, type Now } from '../../src/screens/program/timeline';

const event = (id: string, extra: Partial<EventRecord> = {}): EventRecord => ({
  updatedAt: 1, deleted: false, id, type: 'event', title: id, on: { offsetDays: 0 }, place: '', dress: '', note: '',
  ...extra,
});
const wedding = { date: '2028-03-01' };

afterEach(() => applyLocale('de'));

describe('Tage des Programms', () => {
  const events = [
    event('fest', { start: '10:00' }),
    event('vorabend', { on: { offsetDays: -1 } }),
    event('datum', { on: { date: '2028-02-29' }, start: '20:00' }),
  ];

  it('legt festes Datum und Abstand auf denselben Tag', () => {
    const days = programDays(events, wedding);
    expect(days.map((day) => [day.key, day.offset, day.events.map(({ id }) => id)])).toEqual([
      ['2028-02-29', -1, ['vorabend', 'datum']],
      ['2028-03-01', 0, ['fest']],
    ]);
  });

  it('trennt ohne Hochzeitsdatum nach dem Abstand', () => {
    expect(programDays(events, undefined).map((day) => [day.day, day.offset])).toEqual([
      ['2028-02-29', undefined],
      [undefined, -1],
      [undefined, 0],
    ]);
  });

  it('lässt Termine aus, auch wenn sie den einzigen Eintrag eines Tages bilden', () => {
    const withAppointments = [
      ...events,
      event('besichtigung', { on: { date: '2027-01-05' }, appointment: true }),
      event('probeessen', { appointment: true }),
    ];
    expect(programDays(withAppointments, wedding)).toEqual(programDays(events, wedding));
  });

  it('findet den Tag eines Punkts über denselben Schlüssel', () => {
    for (const date of ['2028-03-01', undefined]) {
      for (const day of programDays(events, { date })) {
        for (const entry of day.events) expect(dayKey(entry.on, date)).toBe(day.key);
      }
    }
  });
});

describe('Dauer und Länge', () => {
  it('rechnet über Mitternacht und kennt ohne Ende keine Dauer', () => {
    expect(durationOf({ start: '09:05', end: '09:45' })).toBe(40);
    expect(durationOf({ start: '22:30', end: '01:00' })).toBe(150);
    expect(durationOf({ start: '22:30' })).toBeUndefined();
    expect(durationOf({ end: '10:00' })).toBeUndefined();
  });

  it('macht längere Punkte und längere Pausen höher, aber nicht endlos', () => {
    const tails = [undefined, 20, 60, 150, 240].map(tailFor);
    expect(tails).toEqual([...tails].sort((a, b) => a - b));
    expect(new Set(tails).size).toBe(tails.length);
    expect(tailFor(900)).toBe(tailFor(240));
    expect(gapHeight(300)).toBeGreaterThan(gapHeight(120));
  });
});

describe('Zeilen eines Tages', () => {
  const day = [
    event('ohneZeit'),
    event('a', { start: '08:00', end: '09:00' }),
    event('b', { start: '10:30', end: '11:00' }),
    event('c', { start: '14:00', end: '15:00' }),
  ];
  const shape = (events: EventRecord[], now?: Now) =>
    timeline(events, now).map((row) => (row.kind === 'event' ? [row.event.id, row.state, row.nowAt] : row.kind === 'gap' ? ['gap', row.minutes, row.nowAt] : ['now']));

  it('zeigt freie Zeit erst ab mehr als anderthalb Stunden', () => {
    expect(shape(day)).toEqual([
      ['ohneZeit', undefined, undefined],
      ['a', undefined, undefined],
      ['b', undefined, undefined],
      ['gap', 180, undefined],
      ['c', undefined, undefined],
    ]);
  });

  it('rechnet Pausen ab dem spätesten Ende, auch bei Überschneidung', () => {
    const rows = timeline([
      event('lang', { start: '08:00', end: '12:00' }),
      event('kurz', { start: '08:30', end: '09:00' }),
      event('danach', { start: '13:00', end: '14:00' }),
    ]);
    expect(rows.filter((row) => row.kind === 'gap')).toEqual([]);
  });

  it('behauptet nach einem Punkt ohne Ende keine freie Zeit', () => {
    const rows = timeline([event('offen', { start: '08:00' }), event('spaet', { start: '18:00' })]);
    expect(rows.every((row) => row.kind === 'event')).toBe(true);
  });

  it('setzt die Jetzt-Linie in den laufenden Punkt', () => {
    expect(shape(day, { minute: 10 * 60 + 45, currentId: 'b', progress: 0.5 })).toEqual([
      ['ohneZeit', undefined, undefined],
      ['a', 'past', undefined],
      ['b', 'now', 0.5],
      ['gap', 180, undefined],
      ['c', undefined, undefined],
    ]);
  });

  it('setzt sie in freier Zeit anteilig, sonst zwischen, vor oder hinter die Punkte', () => {
    expect(shape(day, { minute: 11 * 60 + 45 })[3]).toEqual(['gap', 180, 0.25]);
    expect(shape(day, { minute: 9 * 60 + 30 }).map(([kind]) => kind)).toEqual(['ohneZeit', 'a', 'now', 'b', 'gap', 'c']);
    expect(shape(day, { minute: 6 * 60 }).map(([kind]) => kind)).toEqual(['ohneZeit', 'now', 'a', 'b', 'gap', 'c']);
    expect(shape(day, { minute: 20 * 60 }).map(([kind]) => kind)).toEqual(['ohneZeit', 'a', 'b', 'gap', 'c', 'now']);
  });

  it('hält einen Punkt über Mitternacht am Vortag am Laufen', () => {
    const night = [event('a', { start: '18:00', end: '19:00' }), event('party', { start: '19:00', end: '02:00' })];
    expect(shape(night, { minute: 1440 + 60, currentId: 'party', progress: 6 / 7 })).toEqual([
      ['a', 'past', undefined],
      ['party', 'now', 6 / 7],
    ]);
  });
});

describe('Symbole', () => {
  it('jeder Vorlagenpunkt hat eines, und keines ist übrig', () => {
    const used = new Set(PROGRAM_TEMPLATE.map(({ key }) => SYMBOL_OF[key]));
    expect([...used].sort()).toEqual(Object.keys(SYMBOLS).sort());
    expect(used.size).toBe(16);
  });
});

describe('Beschriftungen', () => {
  it('nennt Dauer und Abstand in beiden Sprachen', () => {
    expect([35, 120, 95].map(durationText)).toEqual(['35 Min.', '2 Std.', '1 Std. 35 Min.']);
    expect([-2, -1, 0, 1].map(offsetLabel)).toEqual(['2 Tage vorher', '1 Tag vorher', 'Hochzeitstag', '1 Tag nachher']);
    applyLocale('vi');
    expect(durationText(95)).toBe('1 tiếng 35 phút');
    expect(offsetLabel(-2)).toBe('Trước 2 ngày');
  });
});

describe('Programm als Nachricht', () => {
  const texts = {
    heading: ['Programm', 'Eins & Zwei'],
    dayTitle: (day: Parameters<typeof dayTitle>[0]) => dayTitle(day, true),
    eventTitle: ({ title }: EventRecord) => title,
    dress: (dress: string) => `Kleidung: ${dress}`,
  };

  it('nennt Zeiten, Ort und Kleidung, aber keine Notizen', () => {
    const days = programDays(
      [
        event('Tee', { start: '09:05', end: '09:45', place: 'Haus Eins', dress: 'Áo dài', note: 'nur für uns' }),
        event('Fotos', { start: '15:00' }),
        event('Ankunft', { on: { offsetDays: -1 } }),
      ],
      wedding,
    );
    expect(programText(days, texts)).toBe(
      [
        'Programm',
        'Eins & Zwei',
        '',
        'Dienstag, 29. Februar 2028',
        'Ankunft',
        '',
        'Mittwoch, 1. März 2028',
        '09:05–09:45 Tee',
        'Haus Eins',
        'Kleidung: Áo dài',
        '15:00 Fotos',
      ].join('\n'),
    );
  });

  it('nennt ohne Hochzeitsdatum den Abstand', () => {
    expect(programText(programDays([event('Probe', { on: { offsetDays: -1 } })], undefined), texts)).toContain('1 Tag vorher\nProbe');
  });
});

describe('Ausschnitt für die Startseite', () => {
  const events = [
    event('a', { start: '08:00', end: '09:00' }),
    event('b', { start: '09:00', end: '10:00' }),
    event('c', { start: '13:00', end: '14:00' }),
    event('d', { start: '14:00', end: '15:00' }),
  ];
  const shown = (now: Now, max: number) =>
    upcomingRows(timeline(events, now), max).map((row) => (row.kind === 'event' ? row.event.id : row.kind));

  it('beginnt beim laufenden Punkt und zählt nur Punkte, nicht die Pausen', () => {
    expect(shown({ minute: 9.5 * 60, currentId: 'b', progress: 0.5 }, 2)).toEqual(['b', 'gap', 'c']);
  });

  it('beginnt zwischen zwei Punkten beim nächsten', () => {
    expect(shown({ minute: 12 * 60 }, 3)).toEqual(['c', 'd']);
  });

  it('ist nach dem letzten Punkt leer', () => {
    expect(shown({ minute: 20 * 60 }, 3)).toEqual([]);
  });

  it('beginnt nicht mit einem Punkt ohne Uhrzeit, der am Anfang des Tages steht', () => {
    const open = [event('irgendwann'), event('früh', { start: '07:00', end: '08:00' }), event('tee', { start: '09:00', end: '10:00' })];
    const rows = timeline(open, { minute: 9.5 * 60, currentId: 'tee', progress: 0.5 });
    expect(upcomingRows(rows, 1).map((row) => row.kind === 'event' && row.event.id)).toEqual(['tee']);
  });
});
