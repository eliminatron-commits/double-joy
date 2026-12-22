// Die Detailzeile eines Treffers: höchstens zwei Angaben, an denen man ihn erkennt.

import { categoryName, head, papers, plannedItems, plannedTasks, weddingDate } from '../../lib/data.svelte';
import { store } from '../../lib/db/store.svelte';
import { formatDay, formatDue, formatMoney, formatNumber, formatOffset } from '../../lib/i18n/format';
import { i18n, t, tn } from '../../lib/i18n/index.svelte';
import { effectiveDay } from '../../lib/model/dates';
import { listProgress } from '../../lib/model/lists';
import { offerTotal, statusOf } from '../../lib/model/selectors';
import { statusLabel } from '../guests/labels';
import { listPrice } from '../vendors/vendor-logic';
import { paperState } from '../papers/labels';
import { meaningOf } from './guide';
import type { SearchTarget } from './view';

function category(id: string | undefined): string | undefined {
  const record = store.get('category', id);
  return record && categoryName(record);
}

function parts({ kind, id, parentTitle }: SearchTarget): (string | undefined)[] {
  switch (kind) {
    case 'task': {
      const task = plannedTasks().find((entry) => entry.id === id);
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
      return [vendor && t(`vendors.status.${statusOf(vendor, store.list('offer'))}`), category(vendor?.categoryId)];
    }
    case 'offer': {
      const offer = store.get('offer', id);
      const total = offer && offerTotal(offer, head());
      return [parentTitle, offer && (total === undefined ? listPrice(offer) : formatMoney(total, offer.currency))];
    }
    case 'budgetItem': {
      const item = plannedItems().find((entry) => entry.id === id);
      // Ohne eigenen Titel steht die Kategorie schon als Titel da.
      return [item && formatMoney(item.plan, item.currency), item?.title.trim() ? category(item.categoryId) : undefined];
    }
    case 'event': {
      const event = store.get('event', id);
      if (!event) return [];
      const day = effectiveDay(event.on, weddingDate());
      return [day ? formatDay(day) : 'offsetDays' in event.on ? formatOffset(event.on.offsetDays) : undefined, event.start];
    }
    case 'list': {
      const { done, total } = listProgress(id, store.list('listItem'), store.list('list'));
      if (total === 0) return [t('lists.itemsEmptyTitle')];
      return [t('lists.progress', { done: formatNumber(done), total: formatNumber(total) })];
    }
    case 'listItem':
      return [store.get('listItem', id)?.done ? t('tasks.done') : undefined, parentTitle];
    case 'table': {
      const table = store.get('table', id);
      return [table && tn('search.seats', table.seats)];
    }
    case 'paper': {
      const paper = papers().find((entry) => entry.id === id);
      return [paper && paperState(paper)];
    }
    case 'custom':
      return [];
    case 'phrase':
      return [meaningOf(id, i18n.locale)];
  }
}

export function contextOf(target: SearchTarget): string {
  // Der Trenner bleibt am Zeilenende, wie in `ListRow`.
  // Was als Fundstelle schon darunter steht (Kategorie, Bedeutung), steht hier nicht noch einmal.
  return parts(target).filter((part) => part && part !== target.detail).join('\u00a0· ');
}
