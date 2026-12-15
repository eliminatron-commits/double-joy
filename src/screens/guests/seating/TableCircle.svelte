<script lang="ts">
  import { t } from '../../../lib/i18n/index.svelte';
  import { overBy, type TableSeating } from '../../../lib/model/selectors';
  import Icon from '../../../lib/ui/Icon.svelte';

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
  <span class="name" aria-hidden="true">{seating.table.name}</span>
  <!-- Belegung und Überbelegung nennt die Beschriftung des Knopfs in Worten; die Kurzform ist nur fürs Auge. -->
  <span class="occupancy" aria-hidden="true">{seating.occupied}/{seating.table.seats}</span>
  {#if seating.over}
    <!-- Überbelegung nie nur über die Farbe: Zeichen und Text dazu. -->
    <span class="over-mark" aria-hidden="true"><Icon name="warn" size={14} /><span>{overText}</span></span>
  {/if}
</button>

<style>
  .table {
    width: 100%;
    min-width: 96px;
    aspect-ratio: 1;
    border-radius: 50%;
    border: 2px solid var(--c-line);
    background: var(--c-surface);
    box-shadow: var(--shadow);
    color: var(--c-text);
    /* Der Inhalt liegt im eingeschriebenen Quadrat (Seite = Durchmesser / √2): So schneidet die
       Rundung nie Text ab, und lange Namen enden mit Auslassungspunkten. Prozentangaben beim
       Innenabstand beziehen sich auf die Breite der Rasterzelle, also auf den Durchmesser. */
    padding: 14.7%;
    /* Die Schrift schrumpft mit dem Kreis (cqi, bezogen auf das Quadrat; bei 440 pt Breite gelten
       genau die Tokens), damit derselbe Inhalt auch auf schmaleren Geräten hineinpasst. Ohne
       Container-Einheiten gelten die festen Größen davor. */
    container-type: inline-size;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    overflow: hidden;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
    transition: transform 120ms ease-out;
  }

  .table.selecting {
    border-color: var(--c-gold);
    border-style: dashed;
  }

  .table.over {
    border: 3px solid var(--c-danger);
  }

  .table:global([data-drag-over]) {
    background: var(--c-gold-soft);
    border-color: var(--c-gold);
    border-style: solid;
    transform: scale(1.06);
  }

  .name {
    max-width: 100%;
    font-size: var(--fs-small);
    font-size: min(var(--fs-small), 17.4cqi);
    line-height: 1.25;
    font-weight: 600;
    text-align: center;
    overflow-wrap: anywhere;
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
  }

  /* Überbelegt braucht die Markierung den Platz der zweiten Namenszeile. */
  .over .name {
    -webkit-line-clamp: 1;
    line-clamp: 1;
  }

  .occupancy {
    font-size: var(--fs-title);
    font-size: min(var(--fs-title), 23.1cqi);
    line-height: 1.15;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .over .occupancy {
    color: var(--c-danger);
  }

  .over-mark {
    max-width: 100%;
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 0 2px;
    font-size: var(--fs-caption);
    font-size: min(var(--fs-caption), 15cqi);
    line-height: 1.2;
    font-weight: 600;
    color: var(--c-danger);
    text-align: center;
    overflow-wrap: anywhere;
  }
</style>
