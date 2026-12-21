<script lang="ts">
  import { formatNumber } from '../../lib/i18n/format';
  import { t, tn } from '../../lib/i18n/index.svelte';
  import { splitDays } from './countdown';

  interface Props {
    days: number;
    /** Hochzeitstag, für die Rechnung in Kalendermonaten. */
    date: string;
  }

  let { days, date }: Props = $props();

  // Tippen wechselt zwischen Tagen, Wochen und Monaten.
  const MODES = ['days', 'weeks', 'months'] as const;
  let mode = $state(0);

  const parts = $derived(splitDays(days, date, MODES[mode % MODES.length]!));
  const spoken = $derived(
    days > 0 ? tn('overview.countdown.until', days) : days === 0 ? t('overview.countdown.today') : tn('overview.countdown.since', -days),
  );
</script>

<button type="button" class="countdown" onclick={() => (mode += 1)}>
  <span class="visually-hidden">{t('overview.countdown.change')}</span>
  {#if days === 0}
    <span class="number type-display today" aria-hidden="true">{t('overview.countdown.today')}</span>
  {:else}
    {#each parts as part, index (part.unit)}
      <span class="part" class:minor={index > 0} aria-hidden="true">
        <span class="number type-display">{formatNumber(part.value)}</span>
        <span class="unit">
          {tn(`overview.countdown.${part.unit}`, part.value)}
          {#if days < 0 && index === parts.length - 1}{t('overview.countdown.married')}{/if}
        </span>
      </span>
    {/each}
  {/if}
</button>
<p class="visually-hidden" data-testid="countdown">{spoken}</p>

<style>
  .countdown {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 10px 14px;
    min-height: 92px;
    margin-top: 14px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--c-gilt);
    text-align: left;
  }

  .part {
    display: inline-flex;
    align-items: baseline;
    gap: 8px;
  }

  .number {
    font-size: min(27cqw, 7.5rem);
    line-height: 0.82;
  }

  .minor .number {
    font-size: min(13cqw, 3.5rem);
  }

  .today {
    font-size: min(20cqw, 5.5rem);
  }

  .unit {
    font-size: var(--fs-body);
    color: var(--c-on-lack);
  }
</style>
