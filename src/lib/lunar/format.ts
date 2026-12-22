// Monddatum und Can Chi in der Sprache der Oberfläche.

import { currentLocale, t } from '../i18n/index.svelte';
import type { Day } from '../model/types';
import { CAN, canChiYear, CHI, solarToLunar, type CanChi, type LunarDate } from './lunar';

/** Stamm und Zweig als Name, z. B. „Mậu Thân“. */
export function formatCanChi({ can, chi }: CanChi): string {
  return `${t(`lunar.can.${CAN[can]!}`)} ${t(`lunar.chi.${CHI[chi]!}`)}`;
}

/** Tierkreiszeichen, z. B. „Affe“ bzw. „Khỉ“. */
export function formatZodiac(chi: number): string {
  return t(`lunar.zodiac.${CHI[chi]!}`);
}

/** Vietnamesisch heißen die ersten zehn Tage „mùng“ und der 15. „rằm“. */
function lunarDayText(day: number): string {
  if (day === 15) return t('lunar.format.dayMid');
  return t(day <= 10 ? 'lunar.format.dayEarly' : 'lunar.format.dayLate', { n: day });
}

/** Can Chi als Name eines Tages oder Jahres, auf Deutsch „Kỷ Tỵ (Schlange)“. */
export function formatNamedCanChi(canChi: CanChi): string {
  const name = formatCanChi(canChi);
  // Im Vietnamesischen nennt der Name das Tier schon; auf Deutsch muss es dabeistehen.
  return currentLocale() === 'de' ? `${name} (${formatZodiac(canChi.chi)})` : name;
}

/**
 * Das Zeichen, wie man es beim Tagewählen nennt: auf Deutsch das Tier, auf Vietnamesisch der Zweig
 * („ngày Tỵ xung tuổi Hợi“, nie „con giáp Rắn“).
 */
export function formatSign(chi: number): string {
  return currentLocale() === 'de' ? formatZodiac(chi) : t(`lunar.chi.${CHI[chi]!}`);
}

/**
 * Das Monddatum eines Kalendertags: lang „9. Tag im 2. Mondmonat, Jahr Mậu Thân (Affe)“ bzw.
 * „mùng 9 tháng 2 năm Mậu Thân“, kurz „9. Tag im 2. Mondmonat“ bzw. „9/2 ÂL“. Die deutsche Kurzform
 * steht ausgeschrieben, weil „9.2. âm lịch“ wie ein falsches Sonnendatum aussieht.
 */
export function formatLunar(day: Day, style: 'long' | 'short' = 'long'): string {
  const lunar = solarToLunar(day);
  if (style === 'short') {
    return t(lunar.leap ? 'lunar.format.shortLeap' : 'lunar.format.short', {
      day: lunar.day,
      month: lunar.month,
    });
  }
  return t('lunar.format.long', {
    day: lunarDayText(lunar.day),
    month: t(lunar.leap ? 'lunar.format.monthLeap' : 'lunar.format.month', { n: lunar.month }),
    year: formatNamedCanChi(canChiYear(lunar.year)),
  });
}
