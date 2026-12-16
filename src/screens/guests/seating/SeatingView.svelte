<script lang="ts">
  import { store } from '../../../lib/db/store.svelte';
  import { i18n, INTL_LOCALE, t } from '../../../lib/i18n/index.svelte';
  import { overBy, partySize, seatingPlan, type SeatingPlan } from '../../../lib/model/selectors';
  import type { Side } from '../../../lib/model/types';
  import { createDrag } from '../../../lib/seating/drag';
  import Button from '../../../lib/ui/Button.svelte';
  import EmptyState from '../../../lib/ui/EmptyState.svelte';
  import List from '../../../lib/ui/List.svelte';
  import { sideLabel } from '../labels';
  import GuestRow from './GuestRow.svelte';
  import { NO_TABLE, seatGuest } from './seat';
  import SideMarker from './SideMarker.svelte';
  import TableCircle from './TableCircle.svelte';
  import TableDetailSheet from './TableDetailSheet.svelte';
  import TableSheet from './TableSheet.svelte';

  const SIDES: readonly Side[] = ['bride', 'groom', 'both'];

  // V24: Während des Ziehens zeigt die Ansicht den Stand vom Beginn des Ziehens. Eingehende
  // Änderungen erscheinen erst nach dem Loslassen – verschwände die Zeile unter dem Finger,
  // bräche das Ziehen ab.
  let frozen = $state.raw<SeatingPlan | null>(null);
  const plan = $derived(frozen ?? seatingPlan(store.list('guest'), store.list('seat'), store.list('table'), INTL_LOCALE[i18n.locale]));
  // Belegte Plätze zählen Personen; „ohne Tisch“ muss dieselbe Einheit zählen (Begleitung eingeschlossen).
  const unassignedPersons = $derived(plan.unassigned.reduce((sum, guest) => sum + partySize(guest), 0));
  const seatedGroups = $derived(plan.tables.filter((entry) => entry.guests.length > 0));

  let selectedId = $state<string | null>(null);
  // Gewählt bleibt nur, wer im Plan steht: Sagt der Gast auf dem anderen Gerät ab oder wird er
  // gelöscht, verschwindet die Anweisung, und das nächste Tippen öffnet wieder den Tisch.
  const selected = $derived(
    selectedId === null
      ? undefined
      : [...plan.unassigned, ...plan.tables.flatMap((entry) => entry.guests)].find((guest) => guest.id === selectedId),
  );
  let dragging = $state(false);
  /** undefined = zu; { id: undefined } = neuer Tisch. */
  let tableSheet = $state<{ id: string | undefined } | undefined>();
  let detailId = $state<string | undefined>();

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
</script>

<div class="seating" data-drag-state={dragging ? 'dragging' : 'idle'} {@attach drag.attach}>
  {#if plan.tables.length === 0}
    <EmptyState title={t('seating.emptyTitle')} text={t('seating.emptyText')}>
      <Button variant="primary" onclick={addTable}>{t('seating.addTable')}</Button>
    </EmptyState>
  {:else}
    <p class="summary">
      {t('seating.summary', { occupied: plan.occupied, seats: plan.seats, unassigned: unassignedPersons })}
    </p>
    <ul class="legend" aria-label={t('seating.legend')}>
      {#each SIDES as side (side)}
        <li><SideMarker {side} />{sideLabel(side)}</li>
      {/each}
    </ul>
    <Button block onclick={addTable}>{t('seating.addTable')}</Button>

    <div class="instruction" class:active={!!selected} role="status">
      {#if selected}
        <span class="text">{t('seating.tapTableTo', { name: selected.name })}</span>
        <Button variant="plain" onclick={() => (selectedId = null)}>{t('common.cancel')}</Button>
      {:else}
        <span class="text">{t('seating.hint')}</span>
      {/if}
    </div>

    <div class="grid" role="group" aria-label={t('seating.tables')}>
      {#each plan.tables as entry (entry.table.id)}
        <TableCircle seating={entry} selecting={!!selected} onclick={() => tapTable(entry.table.id)} />
      {/each}
    </div>

    <section class="drop" data-drop-id={NO_TABLE}>
      <List heading={t('seating.unassigned', { n: plan.unassigned.length })}>
        {#each plan.unassigned as guest (guest.id)}
          <GuestRow {guest} selected={selectedId === guest.id} onselect={() => toggle(guest.id)} />
        {:else}
          <li class="none">{t('seating.allSeated')}</li>
        {/each}
      </List>
    </section>

    {#if seatedGroups.length > 0}
      <h2 class="seated">{t('seating.seated')}</h2>
      {#each seatedGroups as entry (entry.table.id)}
        <section class="drop" data-drop-id={entry.table.id}>
          <List heading={entry.table.name}>
            {#snippet trailing()}
              <span class:over={entry.over}>
                {entry.occupied}/{entry.table.seats}{#if entry.over}
                  · {t('seating.overBy', { n: overBy(entry) })}{/if}
              </span>
            {/snippet}
            {#each entry.guests as guest (guest.id)}
              <GuestRow {guest} selected={selectedId === guest.id} onselect={() => toggle(guest.id)} />
            {/each}
          </List>
        </section>
      {/each}
    {/if}
  {/if}
</div>

{#if tableSheet}
  {#key tableSheet.id}
    <TableSheet tableId={tableSheet.id} onclose={() => (tableSheet = undefined)} />
  {/key}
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
  .seating {
    display: flex;
    flex-direction: column;
    gap: var(--gap);
  }

  .seating[data-drag-state='dragging'] {
    user-select: none;
    -webkit-user-select: none;
  }

  .summary {
    font-size: var(--fs-small);
    font-weight: 600;
    color: var(--c-text-muted);
    overflow-wrap: anywhere;
  }

  .legend {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 4px 16px;
    font-size: var(--fs-small);
    color: var(--c-text-muted);
  }

  .legend li {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .instruction {
    min-height: 60px;
    display: flex;
    align-items: center;
    gap: var(--gap-small);
    padding: 6px 6px 6px 14px;
    border: 2px solid transparent;
    border-radius: var(--radius);
    font-size: var(--fs-small);
    color: var(--c-text-muted);
  }

  /* Bleibt oben im Scrollbereich stehen, während man zu den Tischen scrollt. */
  .instruction.active {
    position: sticky;
    top: 0;
    z-index: 2;
    background: var(--c-gold-soft);
    border-color: var(--c-gold);
    color: var(--c-text);
    font-weight: 600;
    box-shadow: var(--shadow);
  }

  .instruction .text {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
    gap: 12px;
  }

  .drop {
    border-radius: var(--radius);
  }

  .drop:global([data-drag-over]) {
    outline: 3px solid var(--c-gold);
    outline-offset: 2px;
  }

  .none {
    padding: 14px;
    color: var(--c-text-muted);
  }

  .seated {
    font-size: var(--fs-body);
    font-weight: 600;
  }

  .over {
    color: var(--c-danger);
    font-weight: 600;
  }

  /* Der Chip hängt am body, außerhalb dieser Komponente. */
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
