// Vietnamesischer Mondkalender (âm lịch) nach dem Verfahren von Hồ Ngọc Đức: Neumonde nach Jean Meeus
// („Astronomical Algorithms“), Monatszählung über die Sonnenlänge, Tagesgrenzen in der Zeitzone UTC+7.
// Die Zeitzone ist der Grund, warum Tết manchmal nicht auf den chinesischen Neujahrstag fällt
// (China rechnet mit UTC+8). Ausgelegt für die Sonnenjahre 1900 bis 2100.

import { addDays, diffDays } from '../model/dates';
import type { Day } from '../model/types';

export interface LunarDate {
  /** 1 bis 30. */
  day: number;
  /** 1 bis 12; ein Schaltmonat trägt die Nummer des Monats davor. */
  month: number;
  /** Sonnenjahr, in dem das Mondjahr beginnt. */
  year: number;
  leap: boolean;
}

/** Die zehn Himmelsstämme in ihrer Reihenfolge; zugleich die Schlüssel unter `lunar.can`. */
export const CAN = ['giap', 'at', 'binh', 'dinh', 'mau', 'ky', 'canh', 'tan', 'nham', 'quy'] as const;

/**
 * Die zwölf Erdzweige von Tý bis Hợi; zugleich die Schlüssel unter `lunar.chi` und `lunar.zodiac`.
 * Benannt nach den Tieren, weil sich Tý und Tỵ ohne Tonzeichen nicht unterscheiden.
 */
export const CHI = [
  'rat', 'ox', 'tiger', 'cat', 'dragon', 'snake', 'horse', 'goat', 'monkey', 'rooster', 'dog', 'pig',
] as const;

/** Stamm und Zweig als Positionen in `CAN` und `CHI`. */
export interface CanChi {
  can: number;
  chi: number;
}

export type MoonPhaseName =
  | 'new'
  | 'waxingCrescent'
  | 'firstQuarter'
  | 'waxingGibbous'
  | 'full'
  | 'waningGibbous'
  | 'lastQuarter'
  | 'waningCrescent';

export interface MoonPhase {
  /** Tage seit dem letzten Neumond, 0 bis knapp 30. */
  age: number;
  /** Beleuchteter Anteil der Scheibe, 0 bis 1. */
  illumination: number;
  waxing: boolean;
  /**
   * Neumond, Vollmond und Viertel gelten für den Kalendertag in Vietnam, auf den der Zeitpunkt fällt.
   * Unsicher sind nur Zeitpunkte, die keine zwei Minuten von Mitternacht entfernt liegen.
   */
  name: MoonPhaseName;
}

const RAD = Math.PI / 180;
/** Anteil eines Tages, um den die vietnamesische Zeit der Weltzeit voraus ist. */
const TIME_ZONE = 7 / 24;
const SYNODIC_MONTH = 29.530588853;
/** Neumond vom 1. Januar 1900, der Nullpunkt der Neumondzählung (julianisches Datum). */
const FIRST_NEW_MOON = 2415021.076998695;
/** Julianische Tagesnummer des 1. Januar 1970. */
const JDN_1970 = 2440588;

const mod = (value: number, divisor: number) => ((value % divisor) + divisor) % divisor;

const toJdn = (day: Day) => JDN_1970 + diffDays('1970-01-01', day);
const fromJdn = (jdn: number): Day => addDays('1970-01-01', jdn - JDN_1970);

/** Vorsprung der gleichmäßigen Zeit vor der Weltzeit in Tagen; `T` in Jahrhunderten seit 1900. */
function deltaT(T: number): number {
  const T2 = T * T;
  return T < -11
    ? 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T2 * T - 0.000000081 * T2 * T2
    : -0.000278 + 0.000265 * T + 0.000262 * T2;
}

/** Zeitpunkt des k-ten Neumonds seit 1900 als julianisches Datum (Weltzeit). */
function newMoon(k: number): number {
  const T = k / 1236.85;
  const T2 = T * T;
  const T3 = T2 * T;
  const mean =
    2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3 +
    0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * RAD);
  const M = (359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3) * RAD;
  const Mm = (306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3) * RAD;
  const F = (21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3) * RAD;
  const correction =
    (0.1734 - 0.000393 * T) * Math.sin(M) + 0.0021 * Math.sin(2 * M) -
    0.4068 * Math.sin(Mm) + 0.0161 * Math.sin(2 * Mm) - 0.0004 * Math.sin(3 * Mm) +
    0.0104 * Math.sin(2 * F) - 0.0051 * Math.sin(M + Mm) - 0.0074 * Math.sin(M - Mm) +
    0.0004 * Math.sin(2 * F + M) - 0.0004 * Math.sin(2 * F - M) -
    0.0006 * Math.sin(2 * F + Mm) + 0.001 * Math.sin(2 * F - Mm) + 0.0005 * Math.sin(2 * Mm + M);
  // Die Formel liefert gleichmäßige Zeit; der Kalender braucht die Weltzeit.
  return mean + correction - deltaT(T);
}

/** Kalendertag in Vietnam, auf den der k-te Neumond fällt. */
const newMoonDay = (k: number) => Math.floor(newMoon(k) + 0.5 + TIME_ZONE);

/** Nummer des letzten Neumonds, dessen Kalendertag nicht nach `jdn` liegt. */
function lastNewMoon(jdn: number): number {
  let k = Math.floor((jdn - FIRST_NEW_MOON) / SYNODIC_MONTH) + 1;
  // Der wahre Neumond weicht bis zu 14 Stunden vom mittleren ab, die Schätzung also um einen Monat.
  while (newMoonDay(k) > jdn) k -= 1;
  return k;
}

/** Zwölftel der Sonnenbahn (0 bis 11) zu Beginn des Tages in Vietnam; 9 beginnt mit der Wintersonnenwende. */
function sunSector(jdn: number): number {
  const T = (jdn - 0.5 - TIME_ZONE - 2451545) / 36525;
  const T2 = T * T;
  const M = (357.5291 + 35999.0503 * T - 0.0001559 * T2 - 0.00000048 * T * T2) * RAD;
  const L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
  const center =
    (1.9146 - 0.004817 * T - 0.000014 * T2) * Math.sin(M) +
    (0.019993 - 0.000101 * T) * Math.sin(2 * M) + 0.00029 * Math.sin(3 * M);
  return Math.floor(mod(L0 + center, 360) / 30);
}

/** Neumond des 11. Mondmonats: Er enthält die Wintersonnenwende des Sonnenjahres. */
function month11(year: number): number {
  const k = lastNewMoon(toJdn(`${year}-12-31`));
  return sunSector(newMoonDay(k)) >= 9 ? k - 1 : k;
}

/**
 * Lage des Schaltmonats nach dem 11. Monat, der mit Neumond `start` beginnt: der erste Monat, in dem
 * die Sonne kein neues Zwölftel erreicht. Nur aufzurufen, wenn das Jahr 13 Monate hat.
 */
function leapOffset(start: number): number {
  let offset = 1;
  while (sunSector(newMoonDay(start + offset)) !== sunSector(newMoonDay(start + offset + 1))) offset += 1;
  return offset;
}

export function solarToLunar(day: Day): LunarDate {
  const jdn = toJdn(day);
  const solarYear = Number(day.slice(0, 4));
  const k = lastNewMoon(jdn);
  let start = month11(solarYear);
  let endYear = solarYear + 1;
  if (start > k) {
    start = month11(solarYear - 1);
    endYear = solarYear;
  }
  const offset = k - start;
  const leapAt = month11(endYear) - start === 13 ? leapOffset(start) : Infinity;
  const month = mod(10 + offset - (offset >= leapAt ? 1 : 0), 12) + 1;
  return {
    day: jdn - newMoonDay(k) + 1,
    month,
    // Die ersten Monate dieser Zählung (11, 12) gehören noch zum alten Mondjahr.
    year: month >= 11 && offset < 4 ? endYear - 1 : endYear,
    leap: offset === leapAt,
  };
}

/** Der Kalendertag zu einem Monddatum; undefined, wenn es das Datum nicht gibt (30. Tag, Schaltmonat). */
export function lunarToSolar({ day, month, year, leap }: LunarDate): Day | undefined {
  const start = month11(month >= 11 ? year : year - 1);
  const next = month11(month >= 11 ? year + 1 : year);
  let offset = mod(month - 11, 12);
  const leapAt = next - start === 13 ? leapOffset(start) : Infinity;
  if (leap) {
    if (offset + 1 !== leapAt) return undefined;
    offset = leapAt;
  } else if (offset >= leapAt) {
    offset += 1;
  }
  const first = newMoonDay(start + offset);
  if (day < 1 || first + day > newMoonDay(start + offset + 1)) return undefined;
  return fromJdn(first + day - 1);
}

/**
 * Störungen der Mondlänge nach Meeus, Tabelle 47.A, ab 0,002 Grad: Vielfache von D, M, M' und F,
 * dazu die Amplitude in Grad. Auch die kleinen Glieder zählen: Ein Zehntelgrad Fehler verschiebt die
 * Phase um zwölf Minuten, nahe Mitternacht also auf den falschen Tag.
 */
const MOON_TERMS: readonly (readonly [number, number, number, number, number])[] = [
  [0, 0, 1, 0, 6.288774], [2, 0, -1, 0, 1.274027], [2, 0, 0, 0, 0.658314], [0, 0, 2, 0, 0.213618],
  [0, 1, 0, 0, -0.185116], [0, 0, 0, 2, -0.114332], [2, 0, -2, 0, 0.058793], [2, -1, -1, 0, 0.057066],
  [2, 0, 1, 0, 0.053322], [2, -1, 0, 0, 0.045758], [0, 1, -1, 0, -0.040923], [1, 0, 0, 0, -0.03472],
  [0, 1, 1, 0, -0.030383], [2, 0, 0, -2, 0.015327], [0, 0, 1, 2, -0.012528], [0, 0, 1, -2, 0.01098],
  [4, 0, -1, 0, 0.010675], [0, 0, 3, 0, 0.010034], [4, 0, -2, 0, 0.008548], [2, 1, -1, 0, -0.007888],
  [2, 1, 0, 0, -0.006766], [1, 0, -1, 0, -0.005163], [1, 1, 0, 0, 0.004987], [2, -1, 1, 0, 0.004036],
  [2, 0, 2, 0, 0.003994], [4, 0, 0, 0, 0.003861], [2, 0, -3, 0, 0.003665], [0, 1, -2, 0, -0.002689],
  [2, 0, -1, 2, -0.002602], [2, -1, -2, 0, 0.00239], [1, 0, 1, 0, -0.002348], [2, -2, 0, 0, 0.002236],
];

/** Winkel zwischen Mond und Sonne in Grad (0 = Neumond, 180 = Vollmond) zur Weltzeit `jd`. */
function elongation(jd: number): number {
  const T = (jd + deltaT((jd - 2415020) / 36525) - 2451545) / 36525;
  const T2 = T * T;
  const D = 297.8501921 + 445267.1114034 * T - 0.0018819 * T2;
  const M = 357.5291092 + 35999.0502909 * T - 0.0001536 * T2;
  const Mm = 134.9633964 + 477198.8675055 * T + 0.0087414 * T2;
  const F = 93.272095 + 483202.0175233 * T - 0.0036539 * T2;
  const moon = MOON_TERMS.reduce(
    (sum, [d, m, mm, f, amplitude]) => sum + amplitude * Math.sin((d * D + m * M + mm * Mm + f * F) * RAD),
    0,
  );
  const sun =
    (1.914602 - 0.004817 * T) * Math.sin(M * RAD) + 0.019993 * Math.sin(2 * M * RAD) +
    0.000289 * Math.sin(3 * M * RAD);
  // Das Sonnenlicht ist acht Minuten unterwegs; die Sonne erscheint um diesen Winkel zurückversetzt.
  const aberration = 0.00569;
  return mod(D + moon - sun + aberration, 360);
}

const PRINCIPAL_PHASES = ['new', 'firstQuarter', 'full', 'lastQuarter'] as const;
const PHASES_BETWEEN = ['waxingCrescent', 'waxingGibbous', 'waningGibbous', 'waningCrescent'] as const;

/** Mondphase am Mittag vietnamesischer Zeit. */
export function moonPhase(day: Day): MoonPhase {
  const jdn = toJdn(day);
  const noon = jdn - TIME_ZONE;
  const k = lastNewMoon(jdn);
  // Fällt der Neumond auf den Nachmittag, zählt mittags noch der Umlauf davor.
  const age = noon - newMoon(newMoon(k) > noon ? k - 1 : k);
  const angle = elongation(noon);

  const quarterBefore = Math.floor(elongation(noon - 0.5) / 90);
  const quarterAfter = Math.floor(elongation(noon + 0.5) / 90);
  let name: MoonPhaseName = PHASES_BETWEEN[Math.floor(angle / 90) as 0 | 1 | 2 | 3];
  // Der Neumond richtet sich nach dem Kalender, damit er immer auf den 1. Mondtag fällt.
  if (newMoonDay(k) === jdn) name = 'new';
  else if (quarterBefore !== quarterAfter && quarterAfter !== 0) {
    name = PRINCIPAL_PHASES[quarterAfter as 1 | 2 | 3];
  }

  return { age, illumination: (1 - Math.cos(angle * RAD)) / 2, waxing: angle < 180, name };
}

/** Can Chi eines Mondjahres (nicht des Sonnenjahres). */
export function canChiYear(lunarYear: number): CanChi {
  return { can: mod(lunarYear + 6, 10), chi: mod(lunarYear + 8, 12) };
}

/** Can Chi eines Mondmonats; ein Schaltmonat übernimmt das des Monats davor. */
export function canChiMonth({ month, year }: Pick<LunarDate, 'month' | 'year'>): CanChi {
  return { can: mod(year * 12 + month + 3, 10), chi: mod(month + 1, 12) };
}

export function canChiDay(day: Day): CanChi {
  const jdn = toJdn(day);
  return { can: mod(jdn + 9, 10), chi: mod(jdn + 1, 12) };
}
