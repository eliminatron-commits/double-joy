// Ansicht des Budgets für diese Sitzung: Sie übersteht den Besuch eines Postens, wird aber nicht gespeichert.

import { wedding } from '../../lib/data.svelte';
import type { Currency } from '../../lib/model/types';

export const budgetView = $state({
  /** Mit dem Schalter gewählte Währung; ohne Wahl gilt die des Rahmens. */
  currency: undefined as Currency | undefined,
  /** Aufgeklappte Kategorien; '' steht für „ohne Kategorie“. */
  open: [] as string[],
  /** Eingaben des Einstiegs: Sie überstehen einen Besuch bei den Gästen und „Rückgängig“. Eigene Währung, denn der
   * Schalter im fertigen Budget rechnet nur die Anzeige um. */
  starter: { amount: null as number | null, currency: 'EUR' as Currency, off: [] as string[] },
});

/** Die Währung, in der das Budget groß steht und in der ein neuer Posten beginnt. */
export function leadCurrency(): Currency {
  return budgetView.currency ?? wedding()?.budget?.currency ?? 'EUR';
}
