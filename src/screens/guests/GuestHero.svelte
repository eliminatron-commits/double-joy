<script lang="ts">
  // Kopf der Gästeliste: wie viele Menschen kommen, wer geantwortet hat, und die Wege zu Tischplan & Co.
  import { estimate as currentEstimate, head } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { formatNumber } from '../../lib/i18n/format';
  import { t, tn } from '../../lib/i18n/index.svelte';
  import { countGuests } from '../../lib/model/selectors';
  import Icon, { type IconName } from '../../lib/ui/Icon.svelte';
  import { push } from '../../lib/ui/nav.svelte';
  import EstimateSheet from './EstimateSheet.svelte';
  import SeatRow from './SeatRow.svelte';

  const counts = $derived(countGuests(store.list('guest')));
  const expected = $derived(head().expected);
  const estimate = $derived(currentEstimate());
  let estimating = $state(false);

  const links = $derived<{ page: string; icon: IconName; label: string }[]>([
    { page: 'seating', icon: 'seating', label: t('guests.views.seating') },
    { page: 'gifts', icon: 'envelope', label: t('guests.views.gifts') },
    { page: 'travel', icon: 'arrival', label: t('guests.views.travel') },
    { page: 'cards', icon: 'cards', label: t('guests.views.cards') },
  ]);
</script>

{#if counts.guests > 0}
  <p class="expected">
    <span class="number type-display">{formatNumber(expected)}</span>
    <span>{tn('guests.expected', expected)}</span>
  </p>
  <SeatRow confirmed={counts.confirmed} open={counts.open} declined={counts.declined} />
  <p class="replies">
    <span class="yes">{t('guests.replies.yes', { n: formatNumber(counts.confirmed) })}</span>
    <span class="open">{t('guests.replies.open', { n: formatNumber(counts.open) })}</span>
    <span class="no">{t('guests.replies.no', { n: formatNumber(counts.declined) })}</span>
  </p>
{/if}

<button type="button" class="estimate" onclick={() => (estimating = true)}>
  <span>
    {#if !estimate}
      {t('guests.estimate.set')}
    {:else if estimate.closed}
      {t('guests.estimate.closed')}
    {:else}
      {t('guests.estimate.listed', { n: formatNumber(counts.persons), of: formatNumber(estimate.total) })}
    {/if}
  </span>
  <Icon name="edit" size={18} />
</button>

<div class="links">
  {#each links as link (link.page)}
    <button type="button" onclick={() => push(link.page)}>
      <span class="medal"><Icon name={link.icon} /></span>
      <span>{link.label}</span>
    </button>
  {/each}
</div>

{#if estimating}<EstimateSheet onclose={() => (estimating = false)} />{/if}

<style>
  .expected {
    display: flex;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 0 10px;
    margin-bottom: 14px;
  }

  .number {
    font-size: 5.25rem;
    line-height: 0.9;
    color: var(--c-gilt);
  }

  .replies {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 18px;
    margin-top: 12px;
    font-size: var(--fs-small);
  }

  /* Dieselben Zeichen wie in der Sitzreihe: Die Zeile ist zugleich ihre Legende. */
  .replies span::before {
    content: '';
    display: inline-block;
    width: 10px;
    height: 10px;
    margin-right: 7px;
    border-radius: 50%;
  }

  .replies .yes::before {
    background: var(--c-gilt);
  }

  .replies .open::before {
    box-shadow: inset 0 0 0 1.5px var(--c-gilt);
  }

  .replies .no::before {
    background: var(--c-on-lack-muted);
    opacity: 0.32;
  }

  .links {
    display: flex;
    justify-content: space-between;
    gap: 6px;
  }

  /* Wie der Rahmen im Budget: eine Zeile auf Lack, die sich antippen lässt. */
  .estimate {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    width: 100%;
    min-height: var(--tap);
    margin: 14px 0 18px;
    padding: 6px 0 0;
    background: none;
    border: 0;
    border-top: 1px solid var(--c-lack-line);
    color: var(--c-on-lack);
    font-size: var(--fs-small);
    text-align: left;
    font-variant-numeric: tabular-nums;
  }

  .estimate :global(svg) {
    flex: none;
  }

  .links button {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    min-width: 60px;
    padding: 0;
    background: none;
    border: 0;
    color: inherit;
    font-size: var(--fs-small);
    line-height: 1.25;
    text-align: center;
    transition: transform 160ms var(--ease);
  }

  .links button:active {
    transform: scale(0.95);
  }

  .medal {
    display: grid;
    place-items: center;
    width: 54px;
    height: 54px;
    border-radius: 50%;
    background: var(--c-lack-well);
    box-shadow:
      inset 0 0 0 1px var(--c-lack-line),
      inset 0 0 0 4px var(--c-lack),
      inset 0 0 0 5px var(--c-lack-line);
    color: var(--c-gilt);
  }
</style>
