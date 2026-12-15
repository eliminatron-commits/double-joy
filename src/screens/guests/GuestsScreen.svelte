<script lang="ts">
  import { store } from '../../lib/db/store.svelte';
  import { t } from '../../lib/i18n/index.svelte';
  import { NO_GUEST_FILTER, type GuestFilter } from '../../lib/model/selectors';
  import Icon from '../../lib/ui/Icon.svelte';
  import Screen from '../../lib/ui/Screen.svelte';
  import Segmented from '../../lib/ui/Segmented.svelte';
  import GiftSheet from './GiftSheet.svelte';
  import GiftsView from './GiftsView.svelte';
  import GuestListView from './GuestListView.svelte';
  import GuestSheet from './GuestSheet.svelte';
  import SeatingView from './seating/SeatingView.svelte';

  type View = 'list' | 'seating' | 'gifts';

  let view = $state<View>('list');
  // Der Filter bleibt beim Wechsel der Ansicht erhalten.
  let filter = $state<GuestFilter>({ ...NO_GUEST_FILTER });
  /** undefined = Formular zu; { id: undefined } = neu. */
  let guestSheet = $state<{ id: string | undefined } | undefined>();
  let giftSheet = $state<{ id: string | undefined } | undefined>();

  const views = $derived([
    { value: 'list' as View, label: t('guests.views.list') },
    { value: 'seating' as View, label: t('guests.views.seating') },
    { value: 'gifts' as View, label: t('guests.views.gifts') },
  ]);
  // Geschenke brauchen einen Gast: ohne Gäste gibt es dort nichts zu ergänzen.
  const canAdd = $derived(view === 'list' || (view === 'gifts' && store.list('guest').length > 0));

  function add(): void {
    if (view === 'list') guestSheet = { id: undefined };
    else giftSheet = { id: undefined };
  }
</script>

<Screen title={t('common.tabs.guests')}>
  {#snippet actions()}
    {#if canAdd}
      <button
        class="icon-button"
        type="button"
        aria-label={view === 'gifts' ? t('gifts.add') : t('guests.add')}
        onclick={add}
      >
        <Icon name="plus" />
      </button>
    {/if}
  {/snippet}

  <Segmented label={t('guests.views.label')} options={views} bind:value={view} />

  {#if view === 'list'}
    <GuestListView bind:filter onadd={add} onedit={(id) => (guestSheet = { id })} />
  {:else if view === 'seating'}
    <SeatingView />
  {:else}
    <GiftsView onadd={add} onedit={(id) => (giftSheet = { id })} />
  {/if}
</Screen>

{#if guestSheet}
  {#key guestSheet.id}
    <GuestSheet guestId={guestSheet.id} onclose={() => (guestSheet = undefined)} />
  {/key}
{/if}

{#if giftSheet}
  {#key giftSheet.id}
    <GiftSheet giftId={giftSheet.id} onclose={() => (giftSheet = undefined)} />
  {/key}
{/if}
