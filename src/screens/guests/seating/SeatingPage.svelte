<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { store } from '../../../lib/db/store.svelte';
  import { formatNumber } from '../../../lib/i18n/format';
  import { i18n, INTL_LOCALE, t, tn } from '../../../lib/i18n/index.svelte';
  import { overBy, seatingPlan, type SeatingPlan, type TableSeating } from '../../../lib/model/selectors';
  import { DEFAULT_TABLE_SEATS, type Side } from '../../../lib/model/types';
  import { createDrag } from '../../../lib/seating/drag';
  import Button from '../../../lib/ui/Button.svelte';
  import EmptyStage from '../../../lib/ui/EmptyStage.svelte';
  import Icon from '../../../lib/ui/Icon.svelte';
  import { currentPage, pop } from '../../../lib/ui/nav.svelte';
  import Screen from '../../../lib/ui/Screen.svelte';
  import ProgramSymbol from '../../program/ProgramSymbol.svelte';
  import { sideLabel } from '../labels';
  import { freeSeats } from './chairs';
  import GuestChip from './GuestChip.svelte';
  import { NO_TABLE, seatGuest } from './seat';
  import { sharePdf } from './share-pdf';
  import SideMarker from './SideMarker.svelte';
  import SuggestSheet from './SuggestSheet.svelte';
  import TableCircle from './TableCircle.svelte';
  import TableDetailSheet from './TableDetailSheet.svelte';
  import TableDisc from './TableDisc.svelte';
  import TableSheet from './TableSheet.svelte';

  interface Props {
    /** `table` öffnet diesen Tisch gleich (aus der Suche). */
    params?: { table?: string };
  }

  let { params = {} }: Props = $props();

  /** Der gedeckte Tisch im leeren Saal; nur Bild. */
  const EMPTY_TABLE: TableSeating = {
    table: { id: '', type: 'table', updatedAt: 0, deleted: false, name: '', seats: DEFAULT_TABLE_SEATS, order: 0 },
    guests: [],
    occupied: 0,
    over: false,
  };

  const SIDES: readonly Side[] = ['bride', 'groom', 'both'];

  // V24: Während des Ziehens zeigt die Ansicht den Stand vom Beginn des Ziehens. Eingehende
  // Änderungen erscheinen erst nach dem Loslassen – verschwände der Chip unter dem Finger,
  // bräche das Ziehen ab.
  let frozen = $state.raw<SeatingPlan | null>(null);
  const plan = $derived(frozen ?? seatingPlan(store.list('guest'), store.list('seat'), store.list('table'), INTL_LOCALE[i18n.locale]));
  const seatedGroups = $derived(plan.tables.filter((entry) => entry.guests.length > 0));
  const persons = $derived(plan.occupied + plan.unassignedPersons);
  const free = $derived(freeSeats(plan));
  /** So viele Stühle fehlen für alle Gäste – auch für die, die an einem überbelegten Tisch sitzen. */
  const short = $derived(persons - plan.seats);

  let selectedId = $state<string | null>(null);
  // Gewählt bleibt nur, wer im Plan steht: Sagt der Gast auf dem anderen Gerät ab oder wird er
  // gelöscht, verschwindet die Anweisung, und das nächste Tippen öffnet wieder den Tisch.
  const selected = $derived(
    selectedId === null
      ? undefined
      : [...plan.unassigned, ...plan.tables.flatMap((entry) => entry.guests)].find((guest) => guest.id === selectedId),
  );
  let dragging = $state(false);
  /** undefined = zu; { id: undefined } = neue Tische. */
  let tableSheet = $state<{ id: string | undefined } | undefined>();
  let detailId = $state<string | undefined>(untrack(() => params.table));
  const page = untrack(currentPage);
  // Gilt nur einmal: Wer den Bereich wechselt und zurückkommt, findet den Saal und nicht wieder den Tisch.
  onMount(() => {
    if (page?.name === 'seating') delete page.params?.table;
  });
  let suggesting = $state(false);
  let sharing = $state(false);

  const drag = createDrag({
    onStart: () => {
      frozen = plan;
      dragging = true;
      selectedId = null;
    },
    onDrop: (guestId, dropId) => seatGuest(guestId, dropId === NO_TABLE ? undefined : dropId),
    onEnd: () => {
      frozen = null;
      dragging = false;
    },
  });

  function toggle(guestId: string): void {
    selectedId = selectedId === guestId ? null : guestId;
  }

  function tapTable(tableId: string): void {
    if (selected) {
      seatGuest(selected.id, tableId);
      selectedId = null;
    } else {
      detailId = tableId;
    }
  }

  function addTable(): void {
    tableSheet = { id: undefined };
  }

  async function share(): Promise<void> {
    sharing = true;
    await sharePdf();
    sharing = false;
  }
</script>

{#snippet seatedHero()}
  {#if persons === 0}
    <p>{t('seating.heroNoGuests')}</p>
  {:else}
    <p class="seated-count">
      <span class="figure type-display">{formatNumber(plan.occupied)}</span>
      <span class="of">{tn('seating.hero', persons)}</span>
    </p>
    {#if plan.tables.length > 0}
      {@const state = free > 0 ? tn('seating.free', free) : t('seating.full')}
      <p class="free" class:short={short > 0}>{short > 0 ? tn('seating.short', short, { state }) : state}</p>
    {/if}
  {/if}
{/snippet}

{#snippet emptyHero()}
  <EmptyStage
    title={t('seating.emptyTitle')}
    text={persons === 0 ? t('seating.emptyText') : tn('seating.emptyWaiting', persons)}
    hills
  >
    {#snippet art()}
      <div class="table">
        <TableDisc seating={EMPTY_TABLE} />
        <span class="pot"><ProgramSymbol name="teapot" size={64} /></span>
      </div>
    {/snippet}
    <Button variant="primary" onclick={addTable}>{t('seating.addTable')}</Button>
    {#if plan.unassigned.length > 0}
      <Button onclick={() => (suggesting = true)}><Icon name="wand" size={20} />{t('seating.suggest.open')}</Button>
    {/if}
  </EmptyStage>
{/snippet}

<Screen title={t('seating.title')} onback={pop} hero={plan.tables.length > 0 ? seatedHero : emptyHero} full={plan.tables.length === 0}>
  {#snippet actions()}
    {#if plan.tables.length > 0}
      {#if plan.unassigned.length > 0}
        <button class="icon-button" type="button" onclick={() => (suggesting = true)} aria-label={t('seating.suggest.open')}>
          <Icon name="wand" />
        </button>
      {/if}
      <button class="icon-button" type="button" onclick={() => void share()} disabled={sharing} aria-label={t('seating.sharePdf')}>
        <Icon name="share" />
      </button>
    {/if}
  {/snippet}

  <div class="seating" data-drag-state={dragging ? 'dragging' : 'idle'} {@attach drag.attach}>
    <!-- Liegt über dem Saal, statt ihn zu verschieben: Beim Wählen eines Gasts springt nichts. Bleibt
         oben im Scrollbereich stehen, während man zu den Tischen scrollt. -->
    <div class="instruction" role="status">
      {#if selected}
        <div class="bar">
          <span class="text">{t('seating.tapTableTo', { name: selected.name })}</span>
          <Button variant="plain" onclick={() => (selectedId = null)}>{t('common.cancel')}</Button>
        </div>
      {/if}
    </div>

    <div class="hall">
      <p class="stage">{t('seating.stage')}</p>
      <div class="floor">
        <div class="grid" role="group" aria-label={t('seating.tables')}>
          {#each plan.tables as entry (entry.table.id)}
            <TableCircle seating={entry} selecting={!!selected} onclick={() => tapTable(entry.table.id)} />
          {/each}
        </div>
      </div>
      <ul class="legend" aria-label={t('seating.legend')}>
        {#each SIDES as side (side)}
          <li><SideMarker {side} />{sideLabel(side)}</li>
        {/each}
      </ul>
      <Button small onclick={addTable}><Icon name="plus" size={18} />{t('seating.addTable')}</Button>
    </div>

    <section class="drop unseated" data-drop-id={NO_TABLE}>
      <div class="heading">
        <h2 class="type-display">{t('seating.unassigned')}</h2>
        {#if plan.unassigned.length > 0}<span class="count">{tn('seating.persons', plan.unassignedPersons)}</span>{/if}
      </div>
      {#if plan.unassigned.length > 0}
        <p class="hint">{t('seating.hint')}</p>
        <ul class="chips">
          {#each plan.unassigned as guest (guest.id)}
            <GuestChip {guest} selected={selectedId === guest.id} onselect={() => toggle(guest.id)} />
          {/each}
        </ul>
      {:else}
        <p class="hint">{persons === 0 ? t('seating.noGuests') : t('seating.allSeated')}</p>
      {/if}
    </section>

    {#if seatedGroups.length > 0}
      <h2 class="type-display seated">{t('seating.seated')}</h2>
      {#each seatedGroups as entry (entry.table.id)}
        <section class="drop" data-drop-id={entry.table.id}>
          <div class="heading">
            <h3>{entry.table.name}</h3>
            <span class="count" class:over={entry.over}>
              {entry.occupied}/{entry.table.seats}{#if entry.over}
                · {t('seating.overBy', { n: overBy(entry) })}{/if}
            </span>
          </div>
          <ul class="chips">
            {#each entry.guests as guest (guest.id)}
              <GuestChip {guest} selected={selectedId === guest.id} onselect={() => toggle(guest.id)} />
            {/each}
          </ul>
        </section>
      {/each}
    {/if}
  </div>
</Screen>

{#if tableSheet}
  {#key tableSheet.id}
    <TableSheet tableId={tableSheet.id} onclose={() => (tableSheet = undefined)} />
  {/key}
{/if}

{#if suggesting}
  <SuggestSheet onclose={() => (suggesting = false)} />
{/if}

{#if detailId}
  {#key detailId}
    <TableDetailSheet
      tableId={detailId}
      {plan}
      onclose={() => (detailId = undefined)}
      onedit={() => {
        tableSheet = { id: detailId };
        detailId = undefined;
      }}
    />
  {/key}
{/if}

<style>
  .seated-count {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    column-gap: 10px;
  }

  .figure {
    font-size: 4rem;
    line-height: 0.95;
    color: var(--c-gilt);
  }

  .free {
    margin-top: 4px;
    font-size: var(--fs-small);
    color: var(--c-on-lack-muted);
  }

  .free.short {
    color: var(--c-gilt);
  }

  .seating {
    display: flex;
    flex-direction: column;
  }

  .seating[data-drag-state='dragging'] {
    user-select: none;
    -webkit-user-select: none;
  }

  .table {
    position: relative;
    width: 232px;
  }

  .table :global(.free) {
    fill: var(--c-lack-knob);
  }

  .pot {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    color: var(--c-gilt);
  }

  .instruction {
    position: sticky;
    top: 8px;
    z-index: 2;
    height: 0;
    margin-top: -14px;
  }

  .bar {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    min-height: 56px;
    display: flex;
    align-items: center;
    gap: var(--gap-small);
    padding: 4px 8px 4px 16px;
    border: 1.5px solid var(--c-gold);
    border-radius: var(--radius);
    background: var(--c-gold-soft);
    box-shadow: var(--shadow);
    font-size: var(--fs-small);
    font-weight: 600;
  }

  .bar .text {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  /* Der Saal läuft über die ganze Breite und schließt an den Lackkopf an: Mit dem Abstand der Anweisung
     (14 px) hebt er die 22 px Innenabstand von Screen auf. */
  .hall {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 16px;
    margin: -8px calc(-1 * var(--bleed-right)) 0 calc(-1 * var(--bleed-left));
    padding: 0 var(--bleed-right) 20px var(--bleed-left);
    background: var(--c-surface);
    border-bottom: 1px solid var(--c-line);
  }

  /* Bühne: eine schmale Lackbahn, die vorn in den Saal ragt. */
  .stage {
    width: 62%;
    padding: 5px 12px 9px;
    border: 2px solid var(--c-gold);
    border-top: 0;
    border-radius: 0 0 50% 50% / 0 0 24px 24px;
    background: var(--c-lack);
    color: var(--c-on-lack);
    font-size: var(--fs-small);
    line-height: 1.3;
    text-align: center;
  }

  .floor {
    position: relative;
    width: 100%;
    margin-top: -16px;
    padding-top: 18px;
  }

  /* Der Gang führt zwischen den Tischen zur Bühne. */
  .floor::before {
    content: '';
    position: absolute;
    inset: 0 calc(50% - 8px);
    background: var(--c-accent-soft);
    border-inline: 1px solid var(--c-gold);
  }

  .grid {
    position: relative;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
    gap: 14px 30px;
  }

  /* Im Querformat stehen mehr als zwei Tische nebeneinander, der Gang liefe durch einen hindurch. */
  @media (min-width: 540px) {
    .floor::before {
      display: none;
    }
  }

  .legend {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 4px 18px;
    font-size: var(--fs-small);
    color: var(--c-text-muted);
  }

  .legend li {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .drop {
    display: flex;
    flex-direction: column;
    gap: 10px;
    border-radius: var(--radius-small);
    margin-top: 18px;
  }

  .unseated {
    margin-top: 26px;
  }

  .drop:global([data-drag-over]) {
    outline: 3px solid var(--c-gold);
    outline-offset: 5px;
  }

  .heading {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
  }

  h3 {
    min-width: 0;
    font-size: var(--fs-body);
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  .count {
    flex-shrink: 0;
    font-size: var(--fs-small);
    color: var(--c-text-muted);
    font-variant-numeric: tabular-nums;
  }

  .count.over {
    color: var(--c-danger);
    font-weight: 600;
  }

  .hint {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
  }

  .chips {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .seated {
    margin-top: var(--gap-section);
  }

  /* Der Chip am Finger hängt am body, außerhalb dieser Komponente. */
  :global(.drag-chip) {
    position: fixed;
    left: 0;
    top: 0;
    z-index: 1000;
    max-width: 70vw;
    padding: 10px 16px;
    border-radius: 999px;
    background: var(--c-accent);
    color: var(--c-on-accent);
    font-family: var(--font);
    font-size: var(--fs-body);
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    box-shadow: var(--shadow);
    pointer-events: none;
    will-change: transform;
  }
</style>
