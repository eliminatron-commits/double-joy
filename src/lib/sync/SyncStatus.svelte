<script lang="ts">
  // Der Zustand des Abgleichs in einer Zeile: für die Übersicht und die Einstellungen.
  import { store } from '../db/store.svelte';
  import { formatDateTime } from '../i18n/format';
  import { t, tn } from '../i18n/index.svelte';
  import { sync } from './engine.svelte';

  const status = $derived(sync.status);
  const pending = $derived(store.pendingCount);

  const detail = $derived.by(() => {
    switch (status) {
      case 'pending':
        return pending > 0 ? tn('sync.detail.pending', pending) : t('sync.detail.running');
      case 'offline':
        return t('sync.detail.offline');
      case 'needsUpdate':
        return t('sync.detail.needsUpdate');
      case 'moved':
        return t('sync.detail.moved');
      case 'stopped':
        return t('sync.detail.stopped');
      case 'current':
        return sync.lastSyncAt ? t('sync.detail.lastSync', { date: formatDateTime(sync.lastSyncAt) }) : '';
      default:
        return '';
    }
  });
</script>

{#if status !== 'off'}
  <div class="status" role="status" data-sync-status={status}>
    <span class="dot {status}" aria-hidden="true"></span>
    <span class="text">
      <span class="label">{t('sync.heading')}: {t(`sync.status.${status}`)}</span>
      {#if detail}<span class="detail">{detail}</span>{/if}
      {#if sync.clockWarning}<span class="detail warn">{t('sync.detail.clock')}</span>{/if}
      {#if sync.tooLarge > 0}<span class="detail warn">{tn('sync.detail.tooLarge', sync.tooLarge)}</span>{/if}
    </span>
  </div>
{/if}

<style>
  .status {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    padding: 12px 14px;
    background: var(--c-surface);
    border: 1px solid var(--c-line);
    border-radius: var(--radius);
  }

  .dot {
    flex: none;
    width: 12px;
    height: 12px;
    margin-top: 5px;
    border-radius: 50%;
    background: var(--c-text-muted);
  }

  .dot.current {
    background: var(--c-ok);
  }

  .dot.pending {
    background: var(--c-gold);
  }

  .dot.offline,
  .dot.needsUpdate,
  .dot.moved,
  .dot.stopped {
    background: var(--c-danger);
  }

  .text {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .label {
    font-weight: 600;
  }

  .detail {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
    overflow-wrap: anywhere;
  }

  .detail.warn {
    color: var(--c-warn);
  }
</style>
