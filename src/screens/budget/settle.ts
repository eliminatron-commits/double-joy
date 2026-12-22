// „Bezahlt“ mit einem Tippen: Der offene Betrag wird als Zahlung von heute eingetragen, „Rückgängig“ nimmt sie zurück.

import { clock } from '../../lib/clock.svelte';
import { head, itemTitle, plannedItems } from '../../lib/data.svelte';
import { store } from '../../lib/db/store.svelte';
import { formatMoney } from '../../lib/i18n/format';
import { t } from '../../lib/i18n/index.svelte';
import { settledPaymentId } from '../../lib/model/ids';
import { partsPaidBy, spreadPayments, type Obligation } from '../../lib/model/instalments';
import { paymentsOf } from '../../lib/model/selectors';
import { closesShare } from '../../lib/model/shares';
import type { DataOf, PaidPart, PaymentRecord } from '../../lib/model/types';
import { currentRate } from '../../lib/rates/rates.svelte';
import { dismissToast, showToast } from '../../lib/ui/toast.svelte';
import { obligationNote } from './amounts';

/** Ohne bekannten Rest (Kurs fehlt) gibt es nichts, was sich mit einem Tippen eintragen ließe. */
export function canSettle({ rest }: Obligation): boolean {
  return rest !== undefined && rest > 0;
}

/** Wofür der Knopf steht, auch wenn mehrere Raten eines Postens untereinander stehen. */
export function dueName(due: Obligation): string {
  return [itemTitle(due.item), obligationNote(due)].filter(Boolean).join(', ');
}

export async function settle(due: Obligation): Promise<void> {
  const { item, rest, currency, part, payment } = due;
  if (rest === undefined) return;
  if (payment) {
    // Eine geplante Zahlung ist schon eingetragen: Sie ist nur früher geleistet worden.
    const { id, date } = payment;
    await store.update('payment', id, { date: clock.today });
    announce(formatMoney(payment.amount, payment.currency), () => store.update('payment', id, { date }));
    return;
  }
  const last = !part || part.index === part.count - 1;
  const data: DataOf<'payment'> = {
    budgetItemId: item.id,
    amount: rest,
    currency,
    date: clock.today,
    kind: last ? 'rest' : 'deposit',
  };
  const entered: PaymentRecord = { ...data, id: '', type: 'payment', updatedAt: 0, deleted: false };
  const rate = currentRate();
  const others = paymentsOf(item.id, store.list('payment'));
  if (closesShare(item, entered, others, rate)) data.settles = { plan: item.plan, ...(rate && { rate }) };
  const parts = partsPaidBy(item, entered, others, head(), rate, due);
  if (parts.length > 0) data.parts = parts;
  let already = 0;
  while (store.get('payment', settledPaymentId(item.id, part?.id, already))) already += 1;
  const { id } = await store.create('payment', data, settledPaymentId(item.id, part?.id, already));
  announce(formatMoney(rest, currency), () => store.remove(id));
}

/**
 * Verteilt das Gezahlte neu auf die Raten eines Postens, nach einer neuen Vereinbarung oder in einer anderen Währung.
 * `kept`: was von einem alten Vermerk weiter gilt.
 */
export async function respread(itemId: string, kept: (part: PaidPart) => PaidPart | undefined): Promise<void> {
  const item = plannedItems().find(({ id }) => id === itemId);
  if (!item) return;
  const own = paymentsOf(itemId, store.list('payment'));
  const marked = own.map((payment) => ({ ...payment, parts: payment.parts?.flatMap((part) => kept(part) ?? []) }));
  const spread = spreadPayments(item, marked, head(), currentRate());
  for (const [index, { id, parts }] of spread.entries()) {
    if (JSON.stringify(parts) !== JSON.stringify(own[index]!.parts)) await store.update('payment', id, { parts });
  }
}

function announce(amount: string, undo: () => Promise<unknown>): void {
  showToast(t('budget.due.paid', { amount }), t('common.undo'), () => {
    dismissToast();
    void undo();
  });
}
