import { t } from '../../lib/i18n/index.svelte';
import type { GuestStatus, Side } from '../../lib/model/types';

export function sideLabel(side: Side): string {
  if (side === 'bride') return t('common.sides.bride');
  if (side === 'groom') return t('common.sides.groom');
  return t('common.sides.both');
}

/** Farbfamilie von `Avatar` je Seite. */
export function sideTone(side: Side): 'red' | 'jade' | 'gold' {
  if (side === 'bride') return 'red';
  return side === 'groom' ? 'jade' : 'gold';
}

export function statusLabel(status: GuestStatus): string {
  if (status === 'yes') return t('guests.status.yes');
  if (status === 'no') return t('guests.status.no');
  return t('guests.status.open');
}

export function sideOptions(): { value: Side; label: string }[] {
  return (['bride', 'groom', 'both'] as const).map((value) => ({ value, label: sideLabel(value) }));
}

export function statusOptions(): { value: GuestStatus; label: string }[] {
  return (['open', 'yes', 'no'] as const).map((value) => ({ value, label: statusLabel(value) }));
}
