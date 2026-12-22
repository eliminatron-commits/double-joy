// Die Detailzeile eines Treffers: höchstens zwei Angaben, an denen man ihn erkennt.

import { categoryName, plannedItems, weddingDate } from '../../lib/data.svelte';
import { store } from '../../lib/db/store.svelte';
import { formatDay, formatDue, formatMoney, formatNumber, formatOffset } from '../../lib/i18n/format';
import { i18n, t, tn } from '../../lib/i18n/index.svelte';
import { effectiveDay } from '../../lib/model/dates';
import { listProgress } from '../../lib/model/lists';
import { statusLabel } from '../guests/labels';
import { meaningOf } from './guide';
import type { SearchTarget } from './view';

function category(id: string | undefined): string | undefined {
  const record = store.get('category', id);
  return record && categoryName(record);
}

function parts({ kind, id, parentTitle, detail }: SearchTarget): (string | undefined)[] {
  switch (kind) {
    case 'task': {
      const task = store.get('task', id);
      return [task?.done ? t('tasks.done') : formatDue(task?.due, weddingDate()), category(task?.categoryId)];
    }
    case 'guest': {
      const guest = store.get('guest', id);
      return [guest && statusLabel(guest.status), guest?.household];
    }
    case 'gift': {
      const gift = store.get('gift', id);
      return [gift && formatMoney(gift.amount, gift.currency)];
    }
    case 'vendor': {
      const vendor = store.get('vendor', id);
      return [vendor && t(`vendors.status.${vendor.status}`), category(vendor?.categoryId)];
    }
    case 'offer': {
      const offer = store.get('offer', id);
      return [parentTitle, offer && formatMoney(offer.price, offer.currency)];
    }
    case 'budgetItem': {
      const item = plannedItems().find((entry) => entry.id === id);
      return [item && formatMoney(item.plan, item.currency), category(item?.categoryId)];
    }
    case 'event': {
      const event = store.get('event', id);
      if (!event) return [];
      const day = effectiveDay(event.on, weddingDate());
      return [day ? formatDay(day) : 'offsetDays' in event.on ? formatOffset(event.on.offsetDays) : undefined, event.start];
    }
    case 'list': {
      const { done, total } = listProgress(id, store.list('listItem'), store.list('list'));
      return [t('lists.progress', { done: formatNumber(done), total: formatNumber(total) })];
    }
    case 'listItem':
      return [parentTitle];
    case 'table': {
      const table = store.get('table', id);
      return [table && tn('search.seats', table.seats)];
    }
    case 'custom':
      return [];
    case 'phrase': {
      const meaning = meaningOf(id, i18n.locale);
      // Als Fundstelle steht die Bedeutung schon darunter.
      return [meaning === detail ? undefined : meaning];
    }
  }
}

export function contextOf(target: SearchTarget): string {
  // Der Trenner bleibt am Zeilenende, wie in `ListRow`.
  return parts(target).filter(Boolean).join('\u00a0· ');
}
