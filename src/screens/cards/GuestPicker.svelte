<script lang="ts">
  import { store } from '../../lib/db/store.svelte';
  import { formatDay } from '../../lib/i18n/format';
  import { i18n, INTL_LOCALE, t } from '../../lib/i18n/index.svelte';
  import { matchesSearch, sortGuests } from '../../lib/model/selectors';
  import Avatar from '../../lib/ui/Avatar.svelte';
  import List from '../../lib/ui/List.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';
  import SearchField from '../../lib/ui/SearchField.svelte';
  import Sheet from '../../lib/ui/Sheet.svelte';
  import { sideTone } from '../guests/labels';

  interface Props {
    onchoose: (id: string | undefined) => void;
    onclose: () => void;
  }

  let { onchoose, onclose }: Props = $props();

  let query = $state('');

  const guests = $derived(
    sortGuests(store.list('guest'), INTL_LOCALE[i18n.locale])
      .filter((guest) => matchesSearch([guest.name, guest.household], query))
      // Wer noch keine Karte hat, steht oben.
      .sort((a, b) => Number(Boolean(a.invited)) - Number(Boolean(b.invited))),
  );

  function choose(id: string | undefined): void {
    onchoose(id);
    onclose();
  }
</script>

<Sheet open title={t('cards.guest.label')} {onclose}>
  <SearchField label={t('cards.guest.search')} bind:value={query} />
  <List>
    {#if query === ''}
      <ListRow title={t('cards.guest.everyone')} chevron={false} onclick={() => choose(undefined)} />
    {/if}
    {#each guests as guest (guest.id)}
      <ListRow
        title={guest.name}
        subtitle={guest.invited ? t('cards.guest.invited', { date: formatDay(guest.invited) }) : guest.household}
        chevron={false}
        onclick={() => choose(guest.id)}
      >
        {#snippet leading()}<Avatar name={guest.name} tone={sideTone(guest.side)} dim={guest.status === 'no'} />{/snippet}
      </ListRow>
    {/each}
  </List>
  {#if guests.length === 0 && query !== ''}
    <p class="none">{t('cards.guest.none')}</p>
  {/if}
</Sheet>

<style>
  .none {
    color: var(--c-text-muted);
  }
</style>
