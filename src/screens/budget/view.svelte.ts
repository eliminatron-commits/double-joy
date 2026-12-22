// Ansicht des Budgets für diese Sitzung: Sie übersteht den Besuch eines Postens, wird aber nicht gespeichert.

import type { Currency } from '../../lib/model/types';

export const budgetView = $state({
  /** Währung, die groß steht. */
  currency: 'EUR' as Currency,
  /** Aufgeklappte Kategorien; '' steht für „ohne Kategorie“. */
  open: [] as string[],
  /** Eingaben des Einstiegs: Sie überstehen einen Besuch bei den Gästen und „Rückgängig“. Eigene Währung, denn der
   * Schalter im fertigen Budget rechnet nur die Anzeige um. */
  starter: { amount: null as number | null, currency: 'EUR' as Currency, off: [] as string[] },
});
