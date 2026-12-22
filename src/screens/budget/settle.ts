// „Bezahlt“ mit einem Tippen: Der offene Betrag wird als Zahlung von heute eingetragen, „Rückgängig“ nimmt sie zurück.

import { clock } from '../../lib/clock.svelte';
import { store } from '../../lib/db/store.svelte';
import { formatMoney } from '../../lib/i18n/format';
import { t } from '../../lib/i18n/index.svelte';
import type { Obligation } from '../../lib/model/instalments';
import { closesShare } from '../../lib/model/shares';
import type { DataOf, PaymentRecord } from '../../lib/model/types';
import { currentRate } from '../../lib/rates/rates.svelte';
import { dismissToast, showToast } from '../../lib/ui/toast.svelte';

/** Ohne bekannten Rest (Kurs fehlt) gibt es nichts, was sich mit einem Tippen eintragen ließe. */
export function canSettle({ rest }: Obligation): boolean {
  return rest !== undefined && rest > 0;
}

export async function settle({ item, rest, currency, part, payment }: Obligation): Promise<void> {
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
  if (closesShare(item, entered, store.list('payment'), rate)) data.settles = { plan: item.plan, ...(rate && { rate }) };
  const { id } = await store.create('payment', data);
  announce(formatMoney(rest, currency), () => store.remove(id));
}

function announce(amount: string, undo: () => Promise<unknown>): void {
  showToast(t('budget.due.paid', { amount }), t('common.undo'), () => {
    dismissToast();
    void undo();
  });
}
