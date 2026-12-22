// Vom genannten Preis zum Endpreis. Säle in Vietnam nennen den Preis je Tisch, oft ohne Service und Steuer: Erst der
// Endpreis für die eigene Gästezahl lässt sich vergleichen und planen. Gilt für Angebote wie für Budgetposten.

import type { Headcount } from './headcount';
import type { Pricing } from './types';

type Count = Pick<Headcount, 'expected' | 'tables'>;

/** Womit ein Preis malgenommen wird: Personen oder Tische, mindestens die vereinbarte Zahl. */
export function priceCount({ per, min }: Pricing, head: Count): number {
  if (!per) return 1;
  return Math.max(per === 'person' ? head.expected : head.tables, min ?? 0);
}

/** Der Preis gilt je Person oder Tisch, und es gibt noch keine Zahl, mit der er sich malnehmen ließe. */
export function needsHeadcount(pricing: Pricing, head: Count): boolean {
  return priceCount(pricing, head) === 0;
}

/**
 * (Preis × Zahl + Einmaliges) × (1 + Service) × (1 + Steuer), am Ende einmal auf die kleinste Einheit gerundet. Die
 * Steuer kommt auf den Service obendrauf, so rechnen es die Häuser („++“).
 */
export function endPrice(price: number, pricing: Pricing, head: Count): number {
  const { extra = 0, service = 0, tax = 0 } = pricing;
  const base = price * priceCount(pricing, head) + extra;
  // Mit ganzen Prozenten und Zahlen gerechnet, damit 5 % und 10 % keine Gleitkomma-Reste hinterlassen.
  return Math.round((base * (100 + service) * (100 + tax)) / 10_000);
}

/** Der genannte Preis ist schon der Endpreis. */
export function isPlainPrice({ per, extra, service, tax }: Pricing): boolean {
  return !per && !extra && !service && !tax;
}

/** Nur die Angaben zur Preisform, ohne leere: zum Übernehmen vom Angebot in den Budgetposten. */
export function pricingOf({ per, min, extra, service, tax }: Pricing): Pricing {
  return {
    ...(per && { per }),
    ...(per && min && { min }),
    ...(extra && { extra }),
    ...(service && { service }),
    ...(tax && { tax }),
  };
}
