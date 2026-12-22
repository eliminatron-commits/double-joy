// „Bezahlt“ mit einem Tippen: Der offene Betrag wird als Zahlung von heute eingetragen, „Rückgängig“ nimmt sie zurück.

import { clock } from '../../lib/clock.svelte';
import { head, itemTitle } from '../../lib/data.svelte';
import { store } from '../../lib/db/store.svelte';
import { formatMoney } from '../../lib/i18n/format';
import { t } from '../../lib/i18n/index.svelte';
import { settledPaymentId } from '../../lib/model/ids';
import { partsPaidBy, type Obligation } from '../../lib/model/instalments';
import { paymentsOf } from '../../lib/model/selectors';
import { closesShare } from '../../lib/model/shares';
import type { DataOf, PaymentRecord } from '../../lib/model/types';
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
  // Vergeben ist die Kennung nur, wenn eine frühere Zahlung danach geändert wurde: Sie darf niemand überschreiben.
  const fixed = settledPaymentId(item.id, part?.id, others.length);
  const { id } = await store.create('payment', data, store.get('payment', fixed) ? undefined : fixed);
  announce(formatMoney(rest, currency), () => store.remove(id));
}

function announce(amount: string, undo: () => Promise<unknown>): void {
  showToast(t('budget.due.paid', { amount }), t('common.undo'), () => {
    dismissToast();
    void undo();
  });
}
