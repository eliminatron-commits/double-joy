<script lang="ts">
  // Der Zustand des Abgleichs als ruhige Zeile: Punkt, Wort, Zeitpunkt oder Grund.
  import { store } from '../db/store.svelte';
  import { formatDateTime } from '../i18n/format';
  import { t, tn } from '../i18n/index.svelte';
  import { sync } from './engine.svelte';

  interface Props {
    /** Steht auf Lack: helle Schrift; den Zustand zeigt dort schon das Bild, der Punkt entfällt. */
    onLack?: boolean;
  }

  let { onLack = false }: Props = $props();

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
  <div class="status" class:on-lack={onLack} role="status" data-sync-status={status}>
    {#if !onLack}<span class="dot {status}" aria-hidden="true"></span>{/if}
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
    min-width: 0;
    font-size: var(--fs-small);
    color: var(--c-text-muted);
  }

  .dot {
    flex: none;
    width: 9px;
    height: 9px;
    margin-top: 6px;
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
    overflow-wrap: anywhere;
  }

  .label {
    font-weight: 600;
    color: var(--c-text);
  }

  .warn {
    color: var(--c-warn);
  }

  .on-lack {
    color: var(--c-on-lack-muted);
  }

  .on-lack .label {
    font-size: var(--fs-body);
    color: var(--c-on-lack);
  }

  .on-lack .warn {
    color: var(--c-gilt);
  }
</style>
