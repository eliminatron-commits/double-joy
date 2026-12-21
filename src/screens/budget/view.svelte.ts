// Ansicht des Budgets für diese Sitzung: Sie übersteht den Besuch eines Postens, wird aber nicht gespeichert.

import type { Currency } from '../../lib/model/types';

export const budgetView = $state({
  /** Währung, die groß steht. */
  currency: 'EUR' as Currency,
  /** Aufgeklappte Kategorien; '' steht für „ohne Kategorie“. */
  open: [] as string[],
});
