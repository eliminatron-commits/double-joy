<script lang="ts">
  import { t } from '../../../lib/i18n/index.svelte';
  import { overBy, type TableSeating } from '../../../lib/model/selectors';
  import TableDisc from './TableDisc.svelte';

  interface Props {
    seating: TableSeating;
    /** Ein Gast ist zum Setzen gewählt: Der Tisch ist das nächste Ziel. */
    selecting: boolean;
    onclick: () => void;
  }

  let { seating, selecting, onclick }: Props = $props();

  const overText = $derived(t('seating.overBy', { n: overBy(seating) }));
  // Vorgelesen wird die Belegung in Worten; die Kurzform „3/10“ ist nur fürs Auge.
  const spoken = $derived(
    [t('seating.occupancy', { occupied: seating.occupied, seats: seating.table.seats }), seating.over ? overText : '']
      .filter((part) => part !== '')
      .join(' · '),
  );
</script>

<button
  type="button"
  class="table"
  class:over={seating.over}
  class:selecting
  data-drop-id={seating.table.id}
  {onclick}
>
  <!-- Vorgelesen wird ein einziges Textstück, das mit dem sichtbaren Tischnamen beginnt; so lautet
       der Name des Knopfs in jedem Browser gleich. Die sichtbaren Teile sind nur fürs Auge. -->
  <span class="visually-hidden">{seating.table.name}: {spoken}</span>
  <TableDisc {seating} named />
  <span class="label" aria-hidden="true">
    <span class="name">{seating.table.name}</span>
    <span class="occupancy type-display">{seating.occupied}/{seating.table.seats}</span>
  </span>
  <!-- Überbelegung nie nur über die Farbe: Sie steht als Wort auf dem Tisch. -->
  {#if seating.over}<span class="over-mark" aria-hidden="true">{overText}</span>{/if}
</button>

<style>
  .table {
    position: relative;
    display: block;
    width: 100%;
    min-width: 96px;
    aspect-ratio: 1;
    padding: 0;
    background: none;
    border: 0;
    border-radius: 50%;
    transition: transform 240ms var(--ease-spring);
  }

  .table:active {
    transform: scale(0.97);
  }

  /* Bereit zum Setzen: Die Tische rahmen sich in Gold. */
  .table.selecting :global(.plate) {
    stroke: var(--c-gold);
    stroke-width: 7;
  }

  .table.over :global(.rim) {
    stroke: var(--c-lantern-core);
    stroke-width: 4;
  }

  .table:global([data-drag-over]) {
    transform: scale(1.07);
  }

  .table:global([data-drag-over]) :global(.plate) {
    fill: var(--c-accent);
    stroke: var(--c-gold);
    stroke-width: 9;
  }

  /* Eingeschriebenes Quadrat der Scheibe: So schneidet die Rundung nie Text ab. */
  .label {
    position: absolute;
    inset: 27.5%;
    /* Die Schrift schrumpft mit dem Tisch (cqi, bezogen auf dieses Quadrat). */
    container-type: inline-size;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    color: var(--c-on-lack);
  }

  .over .label {
    bottom: 34%;
  }

  .name {
    max-width: 100%;
    font-size: var(--fs-small);
    font-size: min(var(--fs-small), 18cqi);
    line-height: 1.2;
    font-weight: 600;
    text-align: center;
    overflow-wrap: anywhere;
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
  }

  /* Überbelegt braucht die Marke den Platz der zweiten Namenszeile. */
  .over .name {
    -webkit-line-clamp: 1;
    line-clamp: 1;
  }

  .occupancy {
    font-size: 1.75rem;
    font-size: min(1.75rem, 34cqi);
    line-height: 1;
    color: var(--c-gilt);
  }

  .over-mark {
    position: absolute;
    bottom: 21%;
    left: 50%;
    transform: translateX(-50%);
    padding: 1px 8px;
    border-radius: 999px;
    background: var(--c-danger-soft);
    color: var(--c-danger);
    font-size: var(--fs-caption);
    font-weight: 600;
    white-space: nowrap;
  }
</style>
