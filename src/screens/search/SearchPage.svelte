<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { categoryName, eventTitle, listItemTitle, listName, plannedItems, plannedTasks, taskTitle } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { formatNumber } from '../../lib/i18n/format';
  import { i18n, INTL_LOCALE, t, tn } from '../../lib/i18n/index.svelte';
  import { searchAll, type SearchData, type SearchLabels } from '../../lib/model/search';
  import EmptyState from '../../lib/ui/EmptyState.svelte';
  import List from '../../lib/ui/List.svelte';
  import { currentPage, open, pop, push } from '../../lib/ui/nav.svelte';
  import Screen from '../../lib/ui/Screen.svelte';
  import SearchField from '../../lib/ui/SearchField.svelte';
  import GiftSheet from '../guests/GiftSheet.svelte';
  import { dietText } from '../guests/guest-logic';
  import GuestSheet from '../guests/GuestSheet.svelte';
  import EventSheet from '../program/EventSheet.svelte';
  import TaskSheet from '../tasks/TaskSheet.svelte';
  import { customEntries, paperEntries, phraseEntries } from './guide';
  import HitRow from './HitRow.svelte';
  import { recentEntries, type SearchTarget } from './view';

  interface Props {
    params?: { query?: string };
  }

  let { params = {} }: Props = $props();

  const RECENT = 6;

  let query = $state(untrack(() => params.query ?? ''));
  let box = $state<HTMLElement>();
  let sheet = $state<{ kind: 'task' | 'guest' | 'gift' | 'event'; id: string }>();

  // Die Eingabe steht auch im Seitenstapel: Wer von einem Treffer zurückkommt, findet seine Suche wieder.
  const page = untrack(currentPage);
  $effect(() => {
    if (page?.name === 'search') page.params = { query };
  });

  onMount(() => box?.querySelector('input')?.focus({ preventScroll: true }));

  const data = $derived<SearchData>({
    tasks: plannedTasks(),
    guests: store.list('guest'),
    gifts: store.list('gift'),
    vendors: store.list('vendor'),
    offers: store.list('offer'),
    items: plannedItems(),
    events: store.list('event'),
    lists: store.list('list'),
    listItems: store.list('listItem'),
    tables: store.list('table'),
    categories: store.list('category'),
    papers: paperEntries(),
    customs: customEntries(),
    phrases: phraseEntries(i18n.locale),
  });
  const labels = $derived<SearchLabels>({
    taskTitle,
    eventTitle,
    listName,
    listItemTitle: (item) => listItemTitle(item, store.get('list', item.listId)),
    categoryName,
    dietText,
    locale: INTL_LOCALE[i18n.locale],
  });

  const typed = $derived(query.trim() !== '');
  const results = $derived(searchAll(data, query, labels));
  const recent = $derived(typed ? [] : recentEntries(data, labels, RECENT));

  function show({ kind, id, parentId }: SearchTarget): void {
    switch (kind) {
      case 'task':
      case 'guest':
      case 'gift':
      case 'event':
        sheet = { kind, id };
        break;
      case 'vendor':
        open('vendors', 'vendor', { id });
        break;
      case 'offer':
        open('vendors', 'vendor', { id: parentId! });
        break;
      case 'budgetItem':
        open('budget', 'budgetItem', { id });
        break;
      case 'list':
        push('list', { id });
        break;
      case 'listItem':
        push('list', { id: parentId!, item: id });
        break;
      case 'table':
        open('guests', 'seating', { table: id });
        break;
      case 'paper':
        push('papers', { paper: id });
        break;
      case 'custom':
        push('culture', { view: 'customs', custom: id });
        break;
      case 'phrase':
        push('culture', { view: 'phrases', phrase: id });
        break;
    }
  }

  function close(): void {
    sheet = undefined;
  }
</script>

{#snippet hero()}
  <div bind:this={box}><SearchField label={t('search.placeholder')} bind:value={query} /></div>
{/snippet}

<Screen title={t('search.title')} onback={pop} {hero}>
  <p class="visually-hidden" role="status">{typed ? tn('search.count', results.total) : ''}</p>

  {#if !typed}
    <p class="hint">{t('search.hint')}</p>
    {#if recent.length > 0}
      <List large heading={t('search.recent')}>
        {#each recent as target (target.id)}
          <HitRow {target} query="" onclick={() => show(target)} />
        {/each}
      </List>
    {/if}
  {:else if results.total === 0}
    <div class="none">
      <EmptyState icon="search" title={t('search.noResults', { query: query.trim() })} text={t('search.noResultsHint')} />
    </div>
  {:else}
    <div class="groups">
      {#each results.groups as group (group.kind)}
        {#snippet limited()}
          {t('search.limited', { shown: formatNumber(group.hits.length), total: formatNumber(group.total) })}
        {/snippet}
        <List
          large
          heading={t(`search.groups.${group.kind}`)}
          trailing={group.total > group.hits.length ? limited : undefined}
        >
          {#each group.hits as hit (hit.id)}
            <HitRow target={hit} {query} onclick={() => show(hit)} />
          {/each}
        </List>
      {/each}
    </div>
  {/if}
</Screen>

{#if sheet?.kind === 'task'}
  <TaskSheet taskId={sheet.id} onclose={close} />
{:else if sheet?.kind === 'guest'}
  <GuestSheet guestId={sheet.id} onclose={close} />
{:else if sheet?.kind === 'gift'}
  <GiftSheet giftId={sheet.id} onclose={close} />
{:else if sheet?.kind === 'event'}
  <EventSheet eventId={sheet.id} onclose={close} />
{/if}

<style>
  .hint {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
    text-wrap: pretty;
  }

  .groups {
    display: flex;
    flex-direction: column;
    gap: var(--gap-section);
  }

  /* Die Überschrift nennt die Eingabe; auch ein langes Wort ohne Leerzeichen bricht um. */
  .none {
    overflow-wrap: anywhere;
  }
</style>
