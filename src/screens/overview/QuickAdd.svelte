<script lang="ts">
  import { clock } from '../../lib/clock.svelte';
  import { weddingDate } from '../../lib/data.svelte';
  import { t } from '../../lib/i18n/index.svelte';
  import Icon, { type IconName } from '../../lib/ui/Icon.svelte';
  import List from '../../lib/ui/List.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';
  import Sheet from '../../lib/ui/Sheet.svelte';
  import ItemSheet from '../budget/ItemSheet.svelte';
  import GiftSheet from '../guests/GiftSheet.svelte';
  import GuestSheet from '../guests/GuestSheet.svelte';
  import EventSheet from '../program/EventSheet.svelte';
  import TaskSheet from '../tasks/TaskSheet.svelte';
  import VendorSheet from '../vendors/VendorSheet.svelte';

  interface Props {
    onclose: () => void;
  }

  let { onclose }: Props = $props();

  const KINDS = [
    { key: 'task', icon: 'tasks' },
    { key: 'guest', icon: 'guests' },
    { key: 'budget', icon: 'budget' },
    { key: 'vendor', icon: 'vendors' },
    { key: 'event', icon: 'program' },
  ] as const satisfies readonly { key: string; icon: IconName }[];
  const GIFT = { key: 'gift', icon: 'envelope' } as const;

  /** Ab dem Hochzeitstag werden Umschläge gezählt: Dann stehen sie an erster Stelle. */
  const kinds = $derived.by(() => {
    const date = weddingDate();
    return date !== undefined && date <= clock.today ? [GIFT, ...KINDS] : KINDS;
  });

  let kind = $state<(typeof KINDS)[number]['key'] | typeof GIFT.key>();
</script>

{#if !kind}
  <Sheet open title={t('overview.quickAdd')} {onclose}>
    <List>
      {#each kinds as entry (entry.key)}
        <ListRow title={t(`overview.quick.${entry.key}`)} onclick={() => (kind = entry.key)}>
          {#snippet leading()}<span class="icon"><Icon name={entry.icon} /></span>{/snippet}
        </ListRow>
      {/each}
    </List>
  </Sheet>
{:else if kind === 'gift'}
  <GiftSheet {onclose} />
{:else if kind === 'task'}
  <TaskSheet {onclose} />
{:else if kind === 'guest'}
  <GuestSheet {onclose} />
{:else if kind === 'budget'}
  <ItemSheet {onclose} />
{:else if kind === 'vendor'}
  <VendorSheet {onclose} />
{:else}
  <EventSheet {onclose} />
{/if}

<style>
  .icon {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    border-radius: 50%;
    background: var(--c-accent-soft);
    color: var(--c-accent);
  }
</style>
