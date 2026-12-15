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

<li class="row" class:selected data-drag-id={guest.id} data-drag-label={guest.name}>
  <button type="button" class="main" aria-pressed={selected} onclick={onselect}>
    <SideMarker side={guest.side} />
    <span class="name">{guest.name}</span>
    <span class="visually-hidden">{sideLabel(guest.side)}</span>
    {#if guest.companions > 0}
      <span class="extra" aria-hidden="true">+{guest.companions}</span>
      <span class="visually-hidden">{tn('guests.companions', guest.companions)}</span>
    {/if}
    {#if selected}<span class="check"><Icon name="check" size={20} /></span>{/if}
  </button>
  <!-- Nur der Griff nimmt auf; sein touch-action steht fest im CSS, damit die Zeile weiter scrollt. -->
  <span class="grip" data-drag-handle aria-hidden="true"><Icon name="grip" /></span>
</li>

<style>
  .row {
    display: flex;
    align-items: stretch;
    min-height: 48px;
    background: var(--c-surface);
  }

  .row.selected {
    background: var(--c-gold-soft);
    box-shadow: inset 4px 0 0 var(--c-accent);
  }

  .row:global([data-drag-origin]) {
    opacity: 0.4;
  }

  .main {
    flex: 1;
    min-width: 0;
    min-height: var(--tap);
    display: flex;
    align-items: center;
    gap: var(--gap-small);
    padding: 6px 4px 6px 14px;
    background: none;
    border: 0;
    text-align: left;
    color: inherit;
  }

  .name {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .extra {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
    font-variant-numeric: tabular-nums;
  }

  .check {
    display: flex;
    color: var(--c-accent);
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
