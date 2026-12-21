<script lang="ts">
  import { store } from '../../../lib/db/store.svelte';
  import { i18n, INTL_LOCALE, t, tn } from '../../../lib/i18n/index.svelte';
  import { DEFAULT_TABLE_SEATS, type GuestRecord } from '../../../lib/model/types';
  import Badge from '../../../lib/ui/Badge.svelte';
  import List from '../../../lib/ui/List.svelte';
  import ListRow from '../../../lib/ui/ListRow.svelte';
  import Sheet from '../../../lib/ui/Sheet.svelte';
  import { dismissToast, showToast } from '../../../lib/ui/toast.svelte';
  import Toggle from '../../../lib/ui/Toggle.svelte';
  import { applyProposal, propose, type Proposal } from './proposal';
  import TableDisc from './TableDisc.svelte';

  interface Props {
    onclose: () => void;
  }

  let { onclose }: Props = $props();

  let addTables = $state(true);
  // Übernommen: Die Vorschau bleibt stehen, während das Sheet weggleitet.
  let applied = $state.raw<Proposal | undefined>();

  // Folgt dem Bestand: Setzt das andere Gerät inzwischen jemanden, gilt der Vorschlag für den Rest.
  const proposal = $derived(
    applied ?? propose(
      { guests: store.list('guest'), tables: store.list('table'), seats: store.list('seat') },
      { addTables, tableName: (n) => t('seating.defaultName', { n }), locale: INTL_LOCALE[i18n.locale] },
    ),
  );

  function namesOf(guests: readonly GuestRecord[]): string {
    return guests
      .map((guest) => (guest.companions > 0 ? t('seating.withCompanions', { name: guest.name, n: guest.companions }) : guest.name))
      .join(', ');
  }

  async function apply(): Promise<void> {
    applied = proposal;
    const undo = await applyProposal(applied);
    onclose();
    showToast(tn('seating.suggest.applied', applied.persons), t('common.undo'), () => {
      void undo();
      dismissToast();
    });
  }
</script>

<Sheet
  open
  title={t('seating.suggest.title')}
  {onclose}
  primaryLabel={t('seating.suggest.apply')}
  onprimary={apply}
  primaryDisabled={proposal.assign.length === 0}
>
  <p>{t('seating.suggest.text')}</p>

  {#if proposal.missingTables > 0}
    <div class="missing">
      <Toggle label={tn('seating.suggest.addTables', proposal.missingTables)} bind:checked={addTables} />
      <p class="muted">{tn('seating.suggest.missing', proposal.missingPersons)}</p>
    </div>
  {/if}

  {#if proposal.tables.length > 0}
    <List large heading={t('seating.suggest.preview')}>
      {#each proposal.tables as entry (entry.seating.table.id)}
        <ListRow title={entry.seating.table.name} subtitle={namesOf(entry.newcomers)}>
          {#snippet leading()}<span class="mini"><TableDisc seating={entry.seating} /></span>{/snippet}
          {#snippet trailing()}
            <span class="occupancy">
              <span aria-hidden="true">{entry.seating.occupied}/{entry.seating.table.seats}</span>
              <span class="visually-hidden">
                {t('seating.occupancy', { occupied: entry.seating.occupied, seats: entry.seating.table.seats })}
              </span>
            </span>
            {#if entry.isNew}<Badge label={t('seating.suggest.isNew')} tone="ok" />{/if}
          {/snippet}
        </ListRow>
      {/each}
    </List>
  {/if}

  {#if proposal.unplaced.length > 0}
    <section class="left">
      <h2 class="type-display">{t('seating.suggest.left')}</h2>
      <p>{namesOf(proposal.unplaced)}</p>
      <!-- Mit den neuen Tischen bleibt nur übrig, wer allein mehr Plätze braucht, als einer davon hat. -->
      {#if addTables || proposal.missingTables === 0}
        <p class="muted">{t('seating.suggest.tooBig', { seats: DEFAULT_TABLE_SEATS })}</p>
      {/if}
    </section>
  {/if}
</Sheet>

<style>
  .missing,
  .left {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .left p {
    overflow-wrap: anywhere;
  }

  .muted {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
  }

  .mini {
    width: 40px;
  }

  .occupancy {
    font-size: var(--fs-body);
    font-weight: 600;
    color: var(--c-text);
    font-variant-numeric: tabular-nums;
  }
</style>
