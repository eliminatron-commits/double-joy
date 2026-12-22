import { afterEach, describe, expect, it } from 'vitest';
import { applyLocale, dictionaries } from '../../src/lib/i18n/index.svelte';
import { birthChi, checkDay, kimLau, nextGoodDays, STARS } from '../../src/lib/lunar/day-check';
import { formatCanChi, formatLunar, formatNamedCanChi, formatSign, formatZodiac } from '../../src/lib/lunar/format';
import {
  canChiDay,
  canChiMonth,
  canChiYear,
  CHI,
  lunarToSolar,
  moonPhase,
  solarToLunar,
} from '../../src/lib/lunar/lunar';
import { addDays, dayToLocalDate, diffDays } from '../../src/lib/model/dates';
import type { Day } from '../../src/lib/model/types';

/** Alle Tage von `from` bis `to` einschließlich. */
function daysBetween(from: Day, to: Day): Day[] {
  return Array.from({ length: diffDays(from, to) + 1 }, (_, i) => addDays(from, i));
}

const chi = (name: (typeof CHI)[number]) => CHI.indexOf(name);

afterEach(() => applyLocale('de'));

describe('Mondkalender: Umrechnung', () => {
  it.each([
    '1968-01-29', // China: 30. Januar
    '1985-01-21', // China: 20. Februar
    '2007-02-17', // China: 18. Februar
    '2020-01-25',
    '2021-02-12',
    '2022-02-01',
    '2023-01-22',
    '2024-02-10',
    '2025-01-29',
    '2026-02-17',
    '2027-02-06',
    '2028-01-26',
    '2029-02-13',
    '2030-02-02', // China: 3. Februar
  ])('Tết fällt auf den %s', (day) => {
    const year = Number(day.slice(0, 4));
    expect(solarToLunar(day)).toEqual({ day: 1, month: 1, year, leap: false });
    expect(lunarToSolar({ day: 1, month: 1, year, leap: false })).toBe(day);
    expect(solarToLunar(addDays(day, -1))).toMatchObject({ month: 12, year: year - 1 });
  });

  it('kennt die Schaltmonate', () => {
    const leapMonths: Record<number, number> = {};
    for (let year = 2020; year <= 2033; year += 1) {
      for (let month = 1; month <= 12; month += 1) {
        if (lunarToSolar({ day: 1, month, year, leap: true })) leapMonths[year] = month;
      }
    }
    expect(leapMonths).toEqual({ 2020: 4, 2023: 2, 2025: 6, 2028: 5, 2031: 3, 2033: 11 });
  });

  it('setzt den Schaltmonat hinter den gleichnamigen Monat', () => {
    expect(solarToLunar('2023-03-21')).toEqual({ day: 30, month: 2, year: 2023, leap: false });
    expect(solarToLunar('2023-03-22')).toEqual({ day: 1, month: 2, year: 2023, leap: true });
    expect(solarToLunar('2025-07-25')).toEqual({ day: 1, month: 6, year: 2025, leap: true });
    // China schaltete schon Ende 1984, Vietnam erst 1985; daher lag Tết 1985 einen Monat auseinander.
    expect(lunarToSolar({ day: 1, month: 2, year: 1985, leap: true })).toBeDefined();
  });

  it('lehnt Monddaten ab, die es nicht gibt', () => {
    expect(lunarToSolar({ day: 1, month: 3, year: 2023, leap: true })).toBeUndefined();
    expect(lunarToSolar({ day: 1, month: 2, year: 2024, leap: true })).toBeUndefined();
    expect(lunarToSolar({ day: 0, month: 1, year: 2024, leap: false })).toBeUndefined();
    // Der 12. Mondmonat 2024 hat nur 29 Tage.
    expect(lunarToSolar({ day: 29, month: 12, year: 2024, leap: false })).toBe('2025-01-28');
    expect(lunarToSolar({ day: 30, month: 12, year: 2024, leap: false })).toBeUndefined();
  });

  it('läuft von 1900 bis 2100 lückenlos und ist an jedem Tag umkehrbar', () => {
    const broken: string[] = [];
    let previous = solarToLunar('1899-12-31');
    for (const day of daysBetween('1900-01-01', '2100-12-31')) {
      const lunar = solarToLunar(day);
      const follows =
        lunar.day === previous.day + 1
          ? lunar.month === previous.month && lunar.leap === previous.leap && lunar.year === previous.year
          : lunar.day === 1 &&
            (previous.day === 29 || previous.day === 30) &&
            (lunar.leap
              ? lunar.month === previous.month && lunar.year === previous.year
              : lunar.month === (previous.month % 12) + 1 &&
                lunar.year === previous.year + (previous.month === 12 ? 1 : 0));
      if (!follows || lunarToSolar(lunar) !== day) broken.push(day);
      previous = lunar;
    }
    expect(broken).toEqual([]);
  });

  it('liegt höchstens einen Tag vor dem chinesischen Kalender der Laufzeitumgebung', () => {
    // Unabhängige Gegenprobe: Der Neumond ist derselbe, nur die Tagesgrenze liegt eine Stunde anders.
    const chinese = new Intl.DateTimeFormat('en-u-ca-chinese', { timeZone: 'UTC', day: 'numeric' });
    const chineseDay = (day: Day) =>
      Number(chinese.formatToParts(new Date(day)).find((part) => part.type === 'day')?.value);
    const months = daysBetween('1970-01-01', '2060-12-31').filter((day) => solarToLunar(day).day === 1);
    const sameDay = months.filter((day) => chineseDay(day) === 1);
    const other = months.filter((day) => chineseDay(day) !== 1);
    expect(other.filter((day) => chineseDay(addDays(day, 1)) !== 1)).toEqual([]);
    // Eine von 24 Stunden: rund 4 Prozent der Monate beginnen in Vietnam früher.
    expect(other.length / months.length).toBeGreaterThan(0.02);
    expect(other.length / months.length).toBeLessThan(0.07);
    expect(sameDay.length + other.length).toBe(months.length);
  });
});

describe('Mondkalender: Can Chi', () => {
  it('benennt bekannte Tage', () => {
    expect(formatCanChi(canChiDay('2000-01-01'))).toBe('Mậu Ngọ');
    expect(formatCanChi(canChiDay('2024-02-10'))).toBe('Giáp Thìn');
  });

  it('benennt bekannte Jahre', () => {
    expect(formatCanChi(canChiYear(1968))).toBe('Mậu Thân');
    expect(formatCanChi(canChiYear(2024))).toBe('Giáp Thìn');
    expect(formatCanChi(canChiYear(2026))).toBe('Bính Ngọ');
  });

  it('beginnt das Mondjahr mit dem Monat Dần und dem Stamm des Jahres', () => {
    // Ngũ Hổ Độn: Jahre Giáp und Kỷ beginnen mit Bính Dần, Jahre Bính und Tân mit Canh Dần.
    expect(formatCanChi(canChiMonth({ month: 1, year: 2024 }))).toBe('Bính Dần');
    expect(formatCanChi(canChiMonth({ month: 1, year: 2026 }))).toBe('Canh Dần');
    expect(formatCanChi(canChiMonth({ month: 11, year: 2024 }))).toBe('Bính Tý');
  });
});

describe('Mondkalender: Mondphase', () => {
  const days = daysBetween('2024-01-01', '2033-12-31');

  it('hat den Vollmond um den 15. Mondtag und den Neumond am ersten', () => {
    for (const day of days) {
      const { name, illumination } = moonPhase(day);
      const lunarDay = solarToLunar(day).day;
      if (name === 'full') {
        expect([14, 15, 16, 17], day).toContain(lunarDay);
        expect(illumination, day).toBeGreaterThan(0.99);
      }
      expect(name === 'new', day).toBe(lunarDay === 1);
      if (name === 'new') expect(illumination, day).toBeLessThan(0.01);
    }
  });

  it('nennt jede Hauptphase genau einmal je Umlauf', () => {
    const principal = days
      .map((day) => moonPhase(day).name)
      .filter((name) => ['new', 'firstQuarter', 'full', 'lastQuarter'].includes(name));
    const order = ['new', 'firstQuarter', 'full', 'lastQuarter'];
    principal.forEach((name, i) => {
      if (i > 0) expect(order.indexOf(name)).toBe((order.indexOf(principal[i - 1]!) + 1) % 4);
    });
  });

  it('hält Alter und Beleuchtung im gültigen Bereich', () => {
    for (const day of days) {
      const { age, illumination } = moonPhase(day);
      expect(age, day).toBeGreaterThanOrEqual(0);
      expect(age, day).toBeLessThan(29.9);
      expect(illumination, day).toBeGreaterThanOrEqual(0);
      expect(illumination, day).toBeLessThanOrEqual(1);
    }
  });

  it('trifft bekannte Finsternisse und Viertel', () => {
    // Sonnenfinsternis am 8. April 2024 um 18:21 Weltzeit, in Vietnam schon der 9. April.
    expect(moonPhase('2024-04-09').name).toBe('new');
    // Totale Mondfinsternis am 14. März 2025 um 6:55 Weltzeit.
    expect(moonPhase('2025-03-14')).toMatchObject({ name: 'full' });
    // Erstes Viertel am 6. März 2025 um 16:32 Weltzeit, in Vietnam kurz vor Mitternacht.
    expect(moonPhase('2025-03-06')).toMatchObject({ name: 'firstQuarter', waxing: true });
    expect(moonPhase('2025-03-22')).toMatchObject({ name: 'lastQuarter', waxing: false });
  });

  // Zeitpunkte in vietnamesischer Zeit aus einer unabhängigen Ephemeride (PyEphem 4.2.1).
  it.each([
    ['2001-03-10', '00:23', 'full'],
    ['2008-12-12', '23:37', 'full'],
    ['2016-05-14', '00:02', 'firstQuarter'],
    ['2020-08-11', '23:44', 'lastQuarter'],
    ['2027-07-26', '23:54', 'lastQuarter'],
    ['2029-03-01', '00:10', 'full'],
    ['2033-07-05', '00:11', 'firstQuarter'],
    ['2034-08-29', '23:49', 'full'],
    ['2035-04-30', '23:53', 'lastQuarter'],
  ] as const)('legt die Phase nahe Mitternacht auf den richtigen Tag: %s um %s', (day, _time, name) => {
    expect(moonPhase(day).name).toBe(name);
    expect(moonPhase(addDays(day, -1)).name).not.toBe(name);
    expect(moonPhase(addDays(day, 1)).name).not.toBe(name);
  });
});

describe('Tagesprüfung', () => {
  /** Ein Tag im gewünschten Mondmonat mit dem gewünschten Tageszeichen. */
  function dayWith(month: number, sign: (typeof CHI)[number]): Day {
    const first = lunarToSolar({ day: 1, month, year: 2026, leap: false })!;
    return daysBetween(first, addDays(first, 11)).find((day) => canChiDay(day).chi === chi(sign))!;
  }

  it('beginnt die Sternfolge je Mondmonat auf dem richtigen Zweig', () => {
    const starts = ['rat', 'tiger', 'dragon', 'horse', 'monkey', 'dog'] as const;
    for (let month = 1; month <= 12; month += 1) {
      const check = checkDay(dayWith(month, starts[(month - 1) % 6]!));
      expect(check, `Monat ${month}`).toMatchObject({ star: 'thanhLong', auspicious: true });
    }
  });

  it('zählt sechs günstige und sechs ungünstige Sterne', () => {
    const inJanuary = CHI.map((sign) => checkDay(dayWith(1, sign)));
    expect(inJanuary.map((check) => check.star)).toEqual([...STARS]);
    // Merkregel der Kalender für den 1. Mondmonat: Tý, Sửu, Thìn, Tỵ, Mùi, Tuất sind hoàng đạo.
    expect(inJanuary.filter((check) => check.auspicious).map((check) => CHI[check.canChi.day.chi])).toEqual([
      'rat', 'ox', 'dragon', 'snake', 'goat', 'dog',
    ]);
  });

  it.each([
    ['rat', 'horse', ['rat', 'ox', 'cat', 'horse', 'monkey', 'rooster']],
    ['ox', 'goat', ['tiger', 'cat', 'snake', 'monkey', 'dog', 'pig']],
    ['tiger', 'monkey', ['rat', 'ox', 'dragon', 'snake', 'goat', 'dog']],
    ['cat', 'rooster', ['rat', 'tiger', 'cat', 'horse', 'goat', 'rooster']],
    ['dragon', 'dog', ['tiger', 'dragon', 'snake', 'monkey', 'rooster', 'pig']],
    ['snake', 'pig', ['ox', 'dragon', 'horse', 'goat', 'dog', 'pig']],
  ] as const)('kennt die günstigen Stunden an Tagen %s und %s', (first, second, expected) => {
    for (const sign of [first, second]) {
      const good = checkDay(dayWith(3, sign)).hours.filter((hour) => hour.good);
      expect(good.map((hour) => CHI[hour.chi])).toEqual(expected);
    }
  });

  it('gibt die Doppelstunden mit Uhrzeiten aus', () => {
    const { hours } = checkDay('2026-03-01');
    expect(hours).toHaveLength(12);
    expect(hours[0]).toMatchObject({ chi: 0, start: '23:00', end: '01:00' });
    expect(hours[1]).toMatchObject({ chi: 1, start: '01:00', end: '03:00' });
    expect(hours[11]).toMatchObject({ chi: 11, start: '21:00', end: '23:00' });
  });

  it('meldet Tam Nương und Nguyệt Kỵ nach dem Mondtag', () => {
    const month = Array.from({ length: 29 }, (_, i) =>
      checkDay(lunarToSolar({ day: i + 1, month: 3, year: 2026, leap: false })!),
    );
    const flagged = (flag: 'tamNuong' | 'nguyetKy') =>
      month.filter((check) => check.flags[flag]).map((check) => check.lunar.day);
    expect(flagged('tamNuong')).toEqual([3, 7, 13, 18, 22, 27]);
    expect(flagged('nguyetKy')).toEqual([5, 14, 23]);
  });

  it('bestimmt das Geburtszeichen nach dem Mondjahr', () => {
    expect(CHI[birthChi('2000-02-04')]).toBe('cat');
    expect(CHI[birthChi('2000-02-05')]).toBe('dragon');
  });

  it('meldet das Gegenzeichen je Person und rät dann ab', () => {
    const day = dayWith(1, 'dog');
    const births = { birthA: '2000-06-15', birthB: '2001-06-15' };
    expect(checkDay(day, births)).toMatchObject({
      auspicious: true,
      flags: { clashA: true, clashB: false },
      rating: 'avoid',
    });
    expect(checkDay(day, { birthB: births.birthA }).flags).toMatchObject({ clashA: false, clashB: true });
    expect(checkDay(day).flags).toMatchObject({ clashA: false, clashB: false });
  });

  it('ordnet nach der Zahl der Vorbehalte ein', () => {
    for (const day of daysBetween('2026-01-01', '2027-12-31')) {
      const { auspicious, flags, rating } = checkDay(day);
      const concerns = [!auspicious, flags.tamNuong, flags.nguyetKy, flags.tet || flags.month7].filter(Boolean).length;
      expect(rating, day).toBe(concerns === 0 ? 'good' : concerns === 1 ? 'mixed' : 'avoid');
    }
  });

  it('zählt die Tage um Tết vom 28.12. bis zum 5.1. des Mondkalenders', () => {
    const tet = lunarToSolar({ day: 1, month: 1, year: 2028, leap: false })!;
    const flagged = daysBetween(addDays(tet, -10), addDays(tet, 10)).filter((day) => checkDay(day).flags.tet);
    const expected = daysBetween(addDays(tet, -10), addDays(tet, 10)).filter((day) => {
      const lunar = solarToLunar(day);
      return (lunar.month === 12 && lunar.day >= 28) || (lunar.month === 1 && lunar.day <= 5);
    });
    expect(flagged).toEqual(expected);
    expect(flagged).toContain(tet);
    expect(flagged).not.toContain(addDays(tet, 5));
  });

  it('schlägt weder Neujahr noch den 7. Mondmonat vor', () => {
    // 26. und 29. Januar 2028 sind mùng 1 und mùng 4: hoàng đạo, aber niemand heiratet dann.
    for (const day of ['2028-01-26', '2028-01-29']) {
      expect(checkDay(day), day).toMatchObject({ auspicious: true, flags: { tet: true }, rating: 'mixed' });
      expect(nextGoodDays(day, 1)[0]!.day, day).not.toBe(day);
    }
    const month7 = daysBetween('2027-08-02', '2027-08-31').map((day) => checkDay(day));
    expect(month7.every((check) => check.flags.month7 && check.rating !== 'good')).toBe(true);
    expect(checkDay('2027-08-01').flags.month7).toBe(false);
    expect(checkDay('2027-09-01').flags.month7).toBe(false);
    expect(nextGoodDays('2027-08-02', 1)[0]!.day > '2027-08-31').toBe(true);
  });

  it.each([
    ['1995-06-15', 34, false],
    ['1996-06-15', 33, true],
    ['1998-06-15', 31, false],
    ['1999-06-15', 30, true],
    ['2000-06-15', 29, false],
    ['2001-06-15', 28, true],
    // Vor Tết 1999 geboren: Es zählt noch das Mondjahr 1998.
    ['1999-01-20', 31, false],
  ] as const)('prüft Kim Lâu der Braut, geboren am %s, für 2028', (bride, age, affected) => {
    expect(kimLau(bride, '2028-03-04')).toEqual({ age, affected });
  });

  it('lässt Kim Lâu aus dem Urteil über den Tag heraus', () => {
    expect(kimLau('1996-06-15', '2028-03-04').affected).toBe(true);
    expect(checkDay('2028-03-04', { birthA: '1995-06-15' }).rating).toBe(
      checkDay('2028-03-04', { birthA: '1999-06-15' }).rating,
    );
  });

  it('schlägt die nächsten guten Tage lückenlos vor', () => {
    const births = { birthA: '1996-05-10', birthB: '1998-09-20' };
    const found = nextGoodDays('2026-03-01', 10, births).map((check) => check.day);
    expect(found).toHaveLength(10);
    const expected = daysBetween('2026-03-01', found.at(-1)!).filter(
      (day) => checkDay(day, births).rating === 'good',
    );
    expect(found).toEqual(expected);
    expect(nextGoodDays(found[0]!, 1, births)[0]?.day).toBe(found[0]);
  });

  it('schlägt auf Wunsch nur Wochenenden vor', () => {
    const weekend = nextGoodDays('2026-03-01', 12, {}, { weekendOnly: true });
    expect(weekend).toHaveLength(12);
    for (const { day, rating } of weekend) {
      expect([0, 6], day).toContain(dayToLocalDate(day).getDay());
      expect(rating, day).toBe('good');
    }
  });
});

describe('Mondkalender: Texte', () => {
  it('schreibt das Monddatum auf Deutsch', () => {
    const day = lunarToSolar({ day: 9, month: 2, year: 1968, leap: false })!;
    expect(formatLunar(day)).toBe('9. Tag im 2. Mondmonat, Jahr Mậu Thân (Affe)');
    expect(formatLunar(day, 'short')).toBe('9. Tag im 2. Mondmonat');
    expect(formatLunar('2023-03-22')).toBe('1. Tag im 2. Mondmonat (Schaltmonat), Jahr Quý Mão (Katze)');
    expect(formatLunar('2023-03-22', 'short')).toBe('1. Tag im 2. Mondmonat (Schaltmonat)');
  });

  it('schreibt das Monddatum auf Vietnamesisch', () => {
    applyLocale('vi');
    const on = (day: number) => lunarToSolar({ day, month: 2, year: 1968, leap: false })!;
    expect(formatLunar(on(9))).toBe('mùng 9 tháng 2 năm Mậu Thân');
    expect(formatLunar(on(10))).toBe('mùng 10 tháng 2 năm Mậu Thân');
    expect(formatLunar(on(11))).toBe('ngày 11 tháng 2 năm Mậu Thân');
    expect(formatLunar(on(15))).toBe('rằm tháng 2 năm Mậu Thân');
    expect(formatLunar(on(9), 'short')).toBe('9/2 ÂL');
    expect(formatLunar('2023-03-22')).toBe('mùng 1 tháng 2 nhuận năm Quý Mão');
    expect(formatLunar('2023-03-22', 'short')).toBe('1/2 nhuận ÂL');
  });

  it('nennt beim Tagewählen auf Deutsch das Tier, auf Vietnamesisch den Zweig', () => {
    const day = canChiYear(2025);
    expect(formatNamedCanChi(day)).toBe('Ất Tỵ (Schlange)');
    expect(formatSign(day.chi)).toBe('Schlange');
    applyLocale('vi');
    expect(formatNamedCanChi(day)).toBe('Ất Tỵ');
    expect(formatSign(day.chi)).toBe('Tỵ');
  });

  it('nennt das vierte Tierkreiszeichen Katze, nicht Hase', () => {
    expect(formatZodiac(chi('cat'))).toBe('Katze');
    applyLocale('vi');
    expect(formatZodiac(chi('cat'))).toBe('Mèo');
  });

  it('hat für jeden Stern einen Namen', () => {
    for (const { lunar } of Object.values(dictionaries)) {
      expect(Object.keys(lunar.star)).toEqual([...STARS]);
    }
  });
});
