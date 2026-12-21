<script lang="ts">
  import { t, tn } from '../../../lib/i18n/index.svelte';
  import { overBy, type SeatingPlan, type TableSeating } from '../../../lib/model/selectors';
  import type { GuestRecord } from '../../../lib/model/types';
  import Avatar from '../../../lib/ui/Avatar.svelte';
  import Button from '../../../lib/ui/Button.svelte';
  import Icon from '../../../lib/ui/Icon.svelte';
  import List from '../../../lib/ui/List.svelte';
  import ListRow from '../../../lib/ui/ListRow.svelte';
  import Sheet from '../../../lib/ui/Sheet.svelte';
  import { sideLabel, sideTone } from '../labels';
  import { seatGuest } from './seat';
  import TableDisc from './TableDisc.svelte';

  interface Props {
    tableId: string;
    plan: SeatingPlan;
    onclose: () => void;
    onedit: () => void;
  }

  let { tableId, plan, onclose, onedit }: Props = $props();

  const seating = $derived(plan.tables.find((entry) => entry.table.id === tableId));
  /** Gast, für den gerade ein anderer Tisch gewählt wird. */
  let moving = $state<GuestRecord | undefined>();

  // Auf dem anderen Gerät gelöscht: Das Sheet hat nichts mehr zu zeigen.
  $effect(() => {
    if (!seating) onclose();
  });

  function occupancy(entry: TableSeating): string {
    const text = t('seating.occupancy', { occupied: entry.occupied, seats: entry.table.seats });
    return entry.over ? `${text} · ${t('seating.overBy', { n: overBy(entry) })}` : text;
  }

  function moveTo(target: string | undefined): void {
    if (moving) seatGuest(moving.id, target);
    moving = undefined;
  }
</script>

<Sheet open title={seating?.table.name ?? ''} {onclose} closeLabel={t('common.done')}>
  {#if seating}
    {#if moving}
      <List heading={t('seating.moveTitle', { name: moving.name })}>
        {#each plan.tables as entry (entry.table.id)}
          {#if entry.table.id !== tableId}
            <ListRow title={entry.table.name} subtitle={occupancy(entry)} onclick={() => moveTo(entry.table.id)}>
              {#snippet leading()}<span class="mini"><TableDisc seating={entry} /></span>{/snippet}
            </ListRow>
          {/if}
        {/each}
        <ListRow title={t('seating.noTable')} onclick={() => moveTo(undefined)} />
      </List>
      <Button block onclick={() => (moving = undefined)}>{t('common.cancel')}</Button>
    {:else}
      <div class="picture"><TableDisc {seating} named /></div>
      <p class="occupancy" class:over={seating.over}>
        {#if seating.over}<Icon name="warn" size={18} />{/if}
        {occupancy(seating)}
      </p>
      {#if seating.guests.length === 0}
        <p class="nobody">{t('seating.nobodyAtTable')}</p>
      {:else}
        <List>
          {#each seating.guests as guest (guest.id)}
            <li class="guest">
              <Avatar name={guest.name} tone={sideTone(guest.side)} />
              <span class="who">
                <span class="name">{guest.name}</span>
                <span class="details">
                  <span>{sideLabel(guest.side)}</span>
                  {#if guest.companions > 0}<span>{tn('guests.companions', guest.companions)}</span>{/if}
                </span>
              </span>
              <span class="actions">
                <Button
                  variant="plain"
                  small
                  aria-label={t('seating.moveGuest', { name: guest.name })}
                  onclick={() => (moving = guest)}
                >
                  {t('seating.move')}
                </Button>
                <Button
                  variant="plain"
                  small
                  aria-label={t('seating.removeGuest', { name: guest.name })}
                  onclick={() => seatGuest(guest.id, undefined)}
                >
                  {t('seating.remove')}
                </Button>
              </span>
            </li>
          {/each}
        </List>
      {/if}
      <Button block onclick={onedit}>{t('seating.editTable')}</Button>
    {/if}
  {/if}
</Sheet>

<style>
  .picture {
    width: min(64%, 260px);
    margin-inline: auto;
  }

  .mini {
    width: 40px;
  }

  .occupancy {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    font-weight: 600;
    text-align: center;
    overflow-wrap: anywhere;
  }

  .occupancy.over {
    color: var(--c-danger);
  }

  .nobody {
    color: var(--c-text-muted);
    text-align: center;
  }

  .guest {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 2px 12px;
    padding: 9px calc(var(--bleed-right) - 8px) 9px var(--bleed-left);
  }

  .guest + .guest {
    border-top: 1px solid var(--c-line);
  }

  .who {
    flex: 1 1 8rem;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .name {
    line-height: 1.3;
    overflow-wrap: anywhere;
  }

  .details {
    display: flex;
    flex-wrap: wrap;
    column-gap: 10px;
    font-size: var(--fs-caption);
    color: var(--c-text-muted);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    margin-left: auto;
  }
</style>
