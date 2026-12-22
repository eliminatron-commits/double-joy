<script lang="ts">
  import { store } from '../../lib/db/store.svelte';
  import { t } from '../../lib/i18n/index.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import EmptyStage from '../../lib/ui/EmptyStage.svelte';
  import Icon from '../../lib/ui/Icon.svelte';
  import Screen from '../../lib/ui/Screen.svelte';
  import GuestHero from './GuestHero.svelte';
  import GuestListView from './GuestListView.svelte';
  import GuestSheet from './GuestSheet.svelte';
  import Junks from './Junks.svelte';
  import PasteSheet from './PasteSheet.svelte';

  /** undefined = Formular zu; { id: undefined } = neu. */
  let guestSheet = $state<{ id: string | undefined } | undefined>();
  let pasting = $state(false);

  const empty = $derived(store.list('guest').length === 0);
</script>

<Screen title={t('common.tabs.guests')} full={empty}>
  {#snippet actions()}
    <!-- Ohne Gäste steht „Mehrere einfügen“ groß im leeren Zustand. -->
    {#if !empty}
      <button class="icon-button" type="button" aria-label={t('guests.paste.action')} onclick={() => (pasting = true)}>
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.6"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M4 6.5h13M4 11.5h13M4 16.5h6.5M17 14.5v6M14 17.5h6" />
        </svg>
      </button>
    {/if}
    <button class="icon-button" type="button" aria-label={t('guests.add')} onclick={() => (guestSheet = { id: undefined })}>
      <Icon name="plus" />
    </button>
  {/snippet}

  {#snippet hero()}
    {#if empty}
      <EmptyStage title={t('guests.emptyTitle')} text={t('guests.emptyText')}>
        {#snippet art()}<Junks />{/snippet}
        <Button variant="primary" onclick={() => (pasting = true)}>{t('guests.paste.action')}</Button>
        <Button onclick={() => (guestSheet = { id: undefined })}>{t('common.add')}</Button>
        {#snippet foot()}<GuestHero />{/snippet}
      </EmptyStage>
    {:else}
      <GuestHero />
    {/if}
  {/snippet}

  <GuestListView onedit={(id) => (guestSheet = { id })} />
</Screen>

{#if guestSheet}
  {#key guestSheet.id}
    <GuestSheet guestId={guestSheet.id} onclose={() => (guestSheet = undefined)} />
  {/key}
{/if}

{#if pasting}
  <PasteSheet onclose={() => (pasting = false)} />
{/if}
