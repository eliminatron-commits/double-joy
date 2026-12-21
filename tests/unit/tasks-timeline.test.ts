import { describe, expect, it } from 'vitest';
import type { TaskRecord } from '../../src/lib/model/types';
import { sameDayNextMonth } from '../../src/screens/tasks/due';
import { LANTERN_SPOTS, LANTERNS, litLanterns } from '../../src/screens/tasks/lanterns';
import { timeline } from '../../src/screens/tasks/timeline';

const TODAY = '2026-12-21';
const WEDDING = '2028-03-04';

const task = (id: string, due?: TaskRecord['due'], done = false): TaskRecord => ({
  id, type: 'task', updatedAt: 1, deleted: false, title: id, note: '', done, due,
});

/** Kurzform einer Gruppe: Art, Beschriftungsgrundlage und Kennungen der Aufgaben. */
function brief(tasks: TaskRecord[], wedding: string | undefined = undefined, today = TODAY) {
  return timeline(tasks, wedding, today).map((group) => {
    switch (group.kind) {
      case 'wedding':
        return `wedding ${group.day}`;
      case 'month':
        return `${group.month} (${group.distance}): ${group.tasks.map(({ id }) => id).join(',')}`;
      case 'offset':
        return `offset ${group.offsetDays}: ${group.tasks.map(({ id }) => id).join(',')}`;
      default:
        return `${group.kind}: ${group.tasks.map(({ id }) => id).join(',')}`;
    }
  });
}

describe('Zeitstrahl der Aufgaben', () => {
  it('stellt Überfälliges voran, dann Monate, Hochzeitstag und zuletzt Aufgaben ohne Frist', () => {
    expect(
      brief(
        [
          task('ohne'),
          task('danach', { offsetDays: 30 }),
          task('januar-b', { date: '2027-01-20' }),
          task('januar-a', { date: '2027-01-02' }),
          task('spät', { date: '2026-12-20' }),
          task('heute', { date: TODAY }),
          task('februar', { offsetDays: -30 }),
          task('fertig', { date: '2027-01-05' }, true),
        ],
        WEDDING,
      ),
    ).toEqual([
      'overdue: spät',
      '2026-12 (-15): heute',
      '2027-01 (-14): januar-a,januar-b',
      '2028-02 (-1): februar',
      'wedding 2028-03-04',
      '2028-04 (1): danach',
      'none: ohne',
    ]);
  });

  it('teilt den Monat der Hochzeit am Hochzeitstag und vergibt verschiedene Schlüssel', () => {
    const tasks = [task('vor', { offsetDays: -1 }), task('am-tag', { offsetDays: 0 }), task('nach', { offsetDays: 7 })];
    expect(brief(tasks, WEDDING)).toEqual(['2028-03 (0): vor', 'wedding 2028-03-04', '2028-03 (0): am-tag,nach']);
    const keys = timeline(tasks, WEDDING, TODAY).map(({ key }) => key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('zeigt den Hochzeitstag auch ohne spätere und ohne jede offene Aufgabe', () => {
    expect(brief([task('eins', { date: '2027-01-02' })], WEDDING)).toEqual(['2027-01 (-14): eins', 'wedding 2028-03-04']);
    expect(brief([task('fertig', undefined, true)], WEDDING)).toEqual(['wedding 2028-03-04']);
    expect(brief([])).toEqual([]);
  });

  it('hält nach der Hochzeit alles Überfällige oben zusammen', () => {
    const tasks = [
      task('vorher', { offsetDays: -5 }),
      task('dank', { offsetDays: 7 }),
      task('anerkennung', { offsetDays: 40 }),
    ];
    expect(brief(tasks, WEDDING, '2028-03-20')).toEqual([
      'overdue: vorher,dank',
      'wedding 2028-03-04',
      '2028-04 (1): anerkennung',
    ]);
  });

  it('gruppiert ohne Hochzeitsdatum nach gleich benanntem Abstand, feste Tage zuerst', () => {
    expect(
      brief([
        task('ohne'),
        task('nach', { offsetDays: 7 }),
        task('c', { offsetDays: -420 }),
        task('b', { offsetDays: -540 }),
        task('a', { offsetDays: -545 }),
        task('fest', { date: '2027-01-02' }),
        task('spät', { date: '2026-12-01' }),
      ]),
    ).toEqual([
      'overdue: spät',
      '2027-01 (undefined): fest',
      'offset -545: a,b',
      'offset -420: c',
      'offset 7: nach',
      'none: ohne',
    ]);
  });
});

describe('Frist in einem Monat', () => {
  it.each([
    ['2026-12-21', '2027-01-21'],
    ['2027-01-31', '2027-02-28'],
    ['2028-01-30', '2028-02-29'],
    ['2027-02-28', '2027-03-28'],
  ])('%s wird %s', (day, expected) => {
    expect(sameDayNextMonth(day)).toBe(expected);
  });
});

describe('Lichterkette', () => {
  it('zündet mit der ersten Aufgabe eine Laterne an und alle erst am Ziel', () => {
    expect(litLanterns(0, 32)).toBe(0);
    expect(litLanterns(1, 400)).toBe(1);
    expect(litLanterns(16, 32)).toBe(6);
    expect(litLanterns(399, 400)).toBe(11);
    expect(litLanterns(32, 32)).toBe(12);
  });

  it('hängt zwölf Laternen von links nach rechts in gleichmäßigem Abstand auf', () => {
    expect(LANTERNS).toBe(12);
    const gaps = LANTERN_SPOTS.slice(1).map((spot, index) => spot.x - LANTERN_SPOTS[index]!.x);
    // 390 pt Breite: mindestens eine Laternenbreite (26 px) Abstand, also keine Überlappung.
    expect(Math.min(...gaps) * 3.9).toBeGreaterThan(26);
  });
});
