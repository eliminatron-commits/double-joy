// Tagesprüfung nach vietnamesischem Brauch (xem ngày). Liefert nur Schlüssel und Zahlen; die Texte
// stehen in den Sprachdateien unter `lunar`.

import { addDays, dayToLocalDate } from '../model/dates';
import type { Day, Time } from '../model/types';
import {
  canChiDay,
  canChiMonth,
  canChiYear,
  solarToLunar,
  type CanChi,
  type LunarDate,
} from './lunar';

/** Die zwölf Sterne in fester Folge; zugleich die Schlüssel unter `lunar.star`. */
export const STARS = [
  'thanhLong', 'minhDuong', 'thienHinh', 'chuTuoc', 'kimQuy', 'baoQuang',
  'bachHo', 'ngocDuong', 'thienLao', 'huyenVu', 'tuMenh', 'cauTran',
] as const;

export type Star = (typeof STARS)[number];

const AUSPICIOUS_STARS: ReadonlySet<Star> = new Set([
  'thanhLong', 'minhDuong', 'kimQuy', 'baoQuang', 'ngocDuong', 'tuMenh',
]);

const TAM_NUONG_DAYS: readonly number[] = [3, 7, 13, 18, 22, 27];
const NGUYET_KY_DAYS: readonly number[] = [5, 14, 23];

/** Geburtstage des Paars; die Namen entsprechen den Feldern von `WeddingRecord`. */
export interface BirthDays {
  birthA?: Day | undefined;
  birthB?: Day | undefined;
}

export interface DoubleHour {
  /** Position in `CHI`, 0 = Tý. */
  chi: number;
  /** Die Stunde Tý beginnt um 23:00 des Vorabends. */
  start: Time;
  end: Time;
  /** Wahr für giờ hoàng đạo. */
  good: boolean;
}

export interface DayFlags {
  tamNuong: boolean;
  nguyetKy: boolean;
  /** Das Tageszeichen steht dem Geburtszeichen gegenüber (xung tuổi). */
  clashA: boolean;
  clashB: boolean;
}

export type DayRating = 'good' | 'mixed' | 'avoid';

export interface DayCheck {
  day: Day;
  lunar: LunarDate;
  canChi: { day: CanChi; month: CanChi; year: CanChi };
  star: Star;
  /** Wahr für hoàng đạo, falsch für hắc đạo. */
  auspicious: boolean;
  /** Alle zwölf Doppelstunden, beginnend mit Tý. */
  hours: DoubleHour[];
  flags: DayFlags;
  rating: DayRating;
}

/** Der Stern auf einem Zweig, wenn Thanh Long auf `start` steht und die Folge von dort weiterläuft. */
function starAt(chi: number, start: number): Star {
  return STARS[(chi - start + 12) % 12] as Star;
}

function doubleHours(dayChi: number): DoubleHour[] {
  // Tage Tý und Ngọ beginnen bei der Stunde Thân, jedes weitere Paar zwei Stunden später.
  const start = (8 + 2 * (dayChi % 6)) % 12;
  const clock = (hour: number): Time => `${String(hour % 24).padStart(2, '0')}:00`;
  return Array.from({ length: 12 }, (_, chi) => ({
    chi,
    start: clock(23 + 2 * chi),
    end: clock(25 + 2 * chi),
    good: AUSPICIOUS_STARS.has(starAt(chi, start)),
  }));
}

/**
 * Tierkreiszeichen einer Person als Position in `CHI`. Es zählt das Mondjahr: Wer im Januar oder
 * Februar vor Tết geboren ist, gehört noch zum Zeichen des Vorjahres.
 */
export function birthChi(birth: Day): number {
  return canChiYear(solarToLunar(birth).year).chi;
}

/**
 * Gesamteinordnung:
 * - `avoid`: Der Tag steht gegen das Zeichen einer der beiden Personen, oder zwei Vorbehalte treffen
 *   zusammen (hắc đạo und dazu Tam Nương oder Nguyệt Kỵ).
 * - `mixed`: genau ein Vorbehalt (hắc đạo, Tam Nương oder Nguyệt Kỵ).
 * - `good`: hoàng đạo ohne jeden Vorbehalt.
 * Xung tuổi wiegt am schwersten, weil es das Paar selbst betrifft und nicht den Tag für alle.
 */
function rate(auspicious: boolean, flags: DayFlags): DayRating {
  if (flags.clashA || flags.clashB) return 'avoid';
  const concerns = [!auspicious, flags.tamNuong, flags.nguyetKy].filter(Boolean).length;
  if (concerns === 0) return 'good';
  return concerns === 1 ? 'mixed' : 'avoid';
}

export function checkDay(day: Day, { birthA, birthB }: BirthDays = {}): DayCheck {
  const lunar = solarToLunar(day);
  const dayCanChi = canChiDay(day);
  // Im 1. und 7. Mondmonat steht Thanh Long auf Tý, danach je Monat zwei Zweige weiter.
  const star = starAt(dayCanChi.chi, (2 * (lunar.month - 1)) % 12);
  const auspicious = AUSPICIOUS_STARS.has(star);
  const clashes = (birth: Day | undefined) =>
    birth !== undefined && (birthChi(birth) + 6) % 12 === dayCanChi.chi;
  const flags: DayFlags = {
    tamNuong: TAM_NUONG_DAYS.includes(lunar.day),
    nguyetKy: NGUYET_KY_DAYS.includes(lunar.day),
    clashA: clashes(birthA),
    clashB: clashes(birthB),
  };
  return {
    day,
    lunar,
    canChi: { day: dayCanChi, month: canChiMonth(lunar), year: canChiYear(lunar.year) },
    star,
    auspicious,
    hours: doubleHours(dayCanChi.chi),
    flags,
    rating: rate(auspicious, flags),
  };
}

/** Die nächsten `count` Tage mit der Einordnung `good`, ab `from` (einschließlich). */
export function nextGoodDays(
  from: Day,
  count: number,
  births: BirthDays = {},
  filter: { weekendOnly?: boolean } = {},
): DayCheck[] {
  const found: DayCheck[] = [];
  for (let day = from; found.length < count; day = addDays(day, 1)) {
    if (filter.weekendOnly && dayToLocalDate(day).getDay() % 6 !== 0) continue;
    const check = checkDay(day, births);
    if (check.rating === 'good') found.push(check);
  }
  return found;
}
