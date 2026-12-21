import { describe, expect, it } from 'vitest';
import { addDays } from '../../src/lib/model/dates';
import { travelBoard } from '../../src/lib/model/travel';
import type { GuestRecord } from '../../src/lib/model/types';
import { missingTravel, timelineDays } from '../../src/screens/guests/travel-logic';

const WEDDING = '2028-03-04';

function traveller(id: string, data: Partial<GuestRecord> = {}): GuestRecord {
  return {
    id,
    type: 'guest',
    updatedAt: 1,
    deleted: false,
    name: `Gast ${id}`,
    side: 'both',
    household: '',
    status: 'yes',
    companions: 0,
    note: '',
    fromGermany: true,
    ...data,
  };
}

describe('Zeitachse der Festwoche', () => {
  it('ist ohne Reisetage leer', () => {
    expect(timelineDays([], WEDDING)).toEqual([]);
  });

  it('zeigt lückenlos mindestens drei Tage vor bis drei Tage nach der Hochzeit', () => {
    const days = timelineDays(['2028-03-03'], WEDDING);
    expect(days[0]).toBe('2028-03-01');
    expect(days.at(-1)).toBe('2028-03-07');
    expect(days).toHaveLength(7);
    // Über den Schalttag hinweg fehlt kein Tag.
    expect(timelineDays(['2028-02-27', '2028-03-08'], WEDDING)).toContain('2028-02-29');
  });

  it('reicht von der ersten Ankunft bis zur letzten Abreise', () => {
    const days = timelineDays(['2028-02-26', '2028-03-10'], WEDDING);
    expect([days[0], days.at(-1)]).toEqual(['2028-02-26', '2028-03-10']);
  });

  it('bleibt bei einem vertippten Jahr nahe der Hochzeit und enthält sie immer', () => {
    for (const typo of [['2027-03-01', '2028-03-08'], ['2028-03-01', '2029-03-08'], ['2029-01-01']]) {
      const days = timelineDays(typo, WEDDING);
      expect(days).toContain(WEDDING);
      expect(days.length).toBeLessThanOrEqual(29);
    }
  });

  it('beginnt ohne Hochzeitsdatum mit der ersten Ankunft', () => {
    const days = timelineDays(['2028-03-01'], undefined);
    expect(days[0]).toBe('2028-03-01');
    expect(days).toHaveLength(7);
    expect(timelineDays(['2028-03-01', '2030-01-01'], undefined).at(-1)).toBe(addDays('2028-03-01', 28));
  });
});

describe('Fehlende Reisedaten', () => {
  it('nennt je Gast die fehlenden Angaben, die größte Lücke zuerst', () => {
    const board = travelBoard(
      [
        traveller('eins', { arrival: '2028-03-01', departure: '2028-03-09' }),
        traveller('zwei'),
        traveller('drei', { arrival: '2028-03-01', departure: '2028-03-09', lodging: 'Hotel Beispiel' }),
      ],
      { date: WEDDING },
    );
    expect(missingTravel(board.missing).map((entry) => [entry.guest.id, entry.fields])).toEqual([
      ['zwei', ['arrival', 'departure', 'lodging']],
      ['eins', ['lodging']],
    ]);
  });
});
