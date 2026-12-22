// „Reicht das Geld?“ in Worten: dieselbe Aussage auf der Karte im Budget, auf der Seite und auf der Startseite.

import { forecast, needsGuests, savings, weddingDate } from '../../lib/data.svelte';
import { formatMonth, formatRoughMoney } from '../../lib/i18n/format';
import { t } from '../../lib/i18n/index.svelte';
import type { Forecast } from '../../lib/model/forecast';

export interface Verdict {
  /** Die Antwort in einem Satz. */
  title: string;
  /** Was sie bedeutet und was hilft. */
  text: string;
  short: boolean;
}

export function verdictOf({ currency, months, tightest, short }: Forecast): Verdict {
  const money = (amount: number): string => formatRoughMoney(amount, currency);
  if (short) {
    const parts = [
      short.most > short.amount &&
        t('budget.forecast.most', { month: formatMonth(tightest.month), amount: money(short.most) }),
      short.extra === undefined ? t('budget.forecast.tooSoon') : t('budget.forecast.extra', { amount: money(short.extra) }),
    ];
    return {
      title: t('budget.forecast.short', { month: formatMonth(short.month), amount: money(short.amount) }),
      text: parts.filter(Boolean).join(' '),
      short: true,
    };
  }
  const left = months.at(-1)!;
  const parts = [t('budget.forecast.left', { amount: money(left.balance) })];
  if (tightest !== left && tightest.balance < left.balance) {
    parts.push(t('budget.forecast.tightest', { month: formatMonth(tightest.month), amount: money(tightest.balance) }));
  }
  return { title: t('budget.forecast.enough'), text: parts.join(' '), short: false };
}

export interface Gap {
  kind: 'savings' | 'date' | 'guests' | 'rate';
  /** Der Schritt, der jetzt dran ist, und warum. */
  title: string;
  text: string;
}

/** Was fehlt, damit sich die Frage beantworten lässt; undefined, wenn es eine Antwort gibt. */
export function forecastGap(): Gap | undefined {
  if (!savings()) return { kind: 'savings', title: t('budget.forecast.setUp'), text: t('budget.forecast.ask') };
  if (!weddingDate()) return { kind: 'date', title: t('overview.setDate'), text: t('budget.forecast.noDate') };
  if (needsGuests()) return { kind: 'guests', title: t('guests.estimate.set'), text: t('budget.forecast.noGuests') };
  if (forecast()) return undefined;
  return { kind: 'rate', title: t('budget.forecast.setRate'), text: t('budget.forecast.noRate') };
}
