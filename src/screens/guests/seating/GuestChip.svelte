<script lang="ts">
  import { tn } from '../../../lib/i18n/index.svelte';
  import type { GuestRecord } from '../../../lib/model/types';
  import Icon from '../../../lib/ui/Icon.svelte';
  import { sideLabel } from '../labels';
  import SideMarker from './SideMarker.svelte';

  interface Props {
    guest: GuestRecord;
    selected: boolean;
    onselect: () => void;
  }

  let { guest, selected, onselect }: Props = $props();
</script>

<li class="chip" class:selected data-drag-id={guest.id} data-drag-label={guest.name}>
  <button type="button" class="main" aria-pressed={selected} onclick={onselect}>
    <SideMarker side={guest.side} />
    <span class="name">{guest.name}</span>
    <span class="visually-hidden">{sideLabel(guest.side)}</span>
    {#if guest.companions > 0}
      <span class="extra" aria-hidden="true">+{guest.companions}</span>
      <span class="visually-hidden">{tn('guests.companions', guest.companions)}</span>
    {/if}
  </button>
  <!-- Nur der Griff nimmt auf; sein touch-action steht fest im CSS, damit die Seite weiter scrollt. -->
  <span class="grip" data-drag-handle aria-hidden="true"><Icon name="grip" size={20} /></span>
</li>

<style>
  .chip {
    display: flex;
    align-items: stretch;
    max-width: 100%;
    min-height: 46px;
    background: var(--c-surface);
    border: 1px solid var(--c-line);
    border-radius: 23px;
    transition:
      background 180ms var(--ease),
      box-shadow 180ms var(--ease);
  }

  /* Rahmen statt Haken: Die Breite bleibt gleich, die Reihen darunter springen beim Wählen nicht um. */
  .chip.selected {
    background: var(--c-gold-soft);
    border-color: var(--c-accent);
    box-shadow: 0 0 0 1.5px var(--c-accent);
  }

  .chip:global([data-drag-origin]) {
    opacity: 0.4;
  }

  .main {
    min-width: var(--tap);
    min-height: var(--tap);
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 4px 0 4px 14px;
    background: none;
    border: 0;
    border-radius: 23px 0 0 23px;
    text-align: left;
    color: inherit;
    font-size: var(--fs-small);
    line-height: 1.25;
  }

  .name {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .extra {
    color: var(--c-text-muted);
    font-variant-numeric: tabular-nums;
  }

  .grip {
    flex-shrink: 0;
    width: var(--tap);
    min-height: var(--tap);
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--c-text-muted);
    cursor: grab;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
  }
</style>
