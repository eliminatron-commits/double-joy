<script lang="ts">
  import { t } from '../../lib/i18n/index.svelte';
  import type { VendorStatus } from '../../lib/model/types';
  import { showToast } from '../../lib/ui/toast.svelte';
  import Seal from './Seal.svelte';
  import { PATH, type Station } from './vendor-logic';

  interface Props {
    label: string;
    /**
     * Dienstleister je Station: Die Stationen filtern dann die Liste. Ohne Angabe zeigt der Weg den
     * Status eines Dienstleisters und ändert ihn beim Antippen.
     */
    counts?: Record<Station, number>;
    value: VendorStatus | undefined;
    /** Angebote sind eingetragen: Die Stationen davor sind kein erreichbarer Stand mehr. */
    offered?: boolean;
    onselect: (status: VendorStatus) => void;
  }

  let { label, counts, value, offered = false, onselect }: Props = $props();

  /** Bis hierhin ist der Weg gegangen; eine Übersicht zeigt ihn immer ganz. */
  const reached = $derived(counts ? PATH.length - 1 : PATH.findIndex((station) => station === value));
</script>

{#snippet face(station: Station, index: number)}
  {#if index > 0}<span class="link" class:done={index <= reached} aria-hidden="true"></span>{/if}
  <!-- Mit Anzahl nennt der unsichtbare Text des Knopfs schon beides. -->
  <span class="mark" aria-hidden={counts ? 'true' : undefined}>
    <Seal {station} count={counts?.[station]} faint={counts ? counts[station] === 0 : index > reached} />
  </span>
  <span class="word" aria-hidden={counts ? 'true' : undefined}>{t(`vendors.status.${station}`)}</span>
{/snippet}

<div class="path">
  <div class="stations" role={counts ? 'group' : 'radiogroup'} aria-label={label}>
    {#each PATH as station, index (station)}
      {#if counts}
        <button
          type="button"
          class="station"
          aria-pressed={value === station}
          disabled={counts[station] === 0}
          onclick={() => onselect(station)}
        >
          <span class="visually-hidden">
            {t('vendors.path.station', { status: t(`vendors.status.${station}`), n: counts[station] })}
          </span>
          {@render face(station, index)}
        </button>
      {:else}
        {@const locked = offered && index < PATH.indexOf('offer')}
        <!-- Gesperrt, aber antippbar: Ohne die Antwort wirkte der Tipp wie ein Fehler. -->
        <button
          type="button"
          class="station"
          role="radio"
          aria-checked={value === station}
          aria-disabled={locked}
          onclick={() => (locked ? showToast(t('vendors.path.offered')) : onselect(station))}
        >
          {@render face(station, index)}
        </button>
      {/if}
    {/each}
  </div>
  <!-- Außerhalb der Auswahlgruppe: Eine gefüllte Kapsel „Abgesagt“ läse sich als Stand. Zurück geht
       es über ein Siegel. -->
  {#if !counts}
    {#if value === 'cancelled'}
      <p class="cancelled">{t('vendors.status.cancelled')}</p>
    {:else}
      <button type="button" class="cancel" onclick={() => onselect('cancelled')}>
        {t('vendors.markCancelled')}
      </button>
    {/if}
  {/if}
</div>

<style>
  .path {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
  }

  /* Etwas breiter als der Text darüber: So bleibt den Wörtern unter den Siegeln Platz. */
  .stations {
    align-self: stretch;
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    margin-inline: -10px;
  }

  .station {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    padding: 8px 2px;
    background: none;
    border: 0;
    border-radius: var(--radius);
    color: var(--c-on-lack);
    font-size: var(--fs-small);
    line-height: 1.25;
    text-align: center;
    transition: background 260ms var(--ease);
  }

  .station:disabled,
  .station[aria-disabled='true'] {
    cursor: default;
  }

  .mark {
    color: var(--c-gilt);
    transition: transform 320ms var(--ease-spring);
  }

  .station:active:not(:disabled, [aria-disabled='true']) .mark {
    transform: scale(0.92);
  }

  .word {
    overflow-wrap: anywhere;
  }

  /* Das Stück Weg vom Siegel davor bis zu diesem. */
  .link {
    position: absolute;
    top: 37px;
    left: calc(-50% + 33px);
    width: calc(100% - 66px);
    height: 2px;
    border-radius: 2px;
    background: var(--c-lack-line);
  }

  .link::before {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: inherit;
    background: var(--c-gilt);
    transform: scaleX(0);
    transform-origin: left;
    transition: transform 320ms var(--ease);
  }

  .link.done::before {
    transform: none;
  }

  .station[aria-pressed='true'] {
    background: var(--c-lack-well);
    box-shadow: inset 0 0 0 1px var(--c-lack-line);
  }

  .station[aria-pressed='true'] .word,
  .station[aria-checked='true'] .word {
    font-weight: 600;
  }

  .station[aria-pressed='true'] .mark,
  .station[aria-checked='true'] .mark {
    transform: scale(1.1);
  }

  .cancel {
    min-height: var(--tap);
    padding: 6px 12px;
    background: none;
    border: 0;
    color: var(--c-on-lack-muted);
    font-size: var(--fs-small);
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  .cancelled {
    margin: 0;
    padding: 6px 20px;
    background: var(--c-on-lack);
    border-radius: 999px;
    color: var(--c-accent-strong);
    font-size: var(--fs-small);
    font-weight: 600;
  }
</style>
