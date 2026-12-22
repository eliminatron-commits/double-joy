<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { SvelteSet } from 'svelte/reactivity';
  import { listItemTitle, listName } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { formatNumber } from '../../lib/i18n/format';
  import { t, tn, type TextKey } from '../../lib/i18n/index.svelte';
  import { itemsOf, listProgress, nextOrder } from '../../lib/model/lists';
  import { MAX_LENGTH, type ListItemRecord } from '../../lib/model/types';
  import Button from '../../lib/ui/Button.svelte';
  import EmptyState from '../../lib/ui/EmptyState.svelte';
  import Icon from '../../lib/ui/Icon.svelte';
  import List from '../../lib/ui/List.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';
  import { pop } from '../../lib/ui/nav.svelte';
  import Screen from '../../lib/ui/Screen.svelte';
  import TaskCheck from '../../lib/ui/TaskCheck.svelte';
  import { dismissToast, removeWithUndo, showToast } from '../../lib/ui/toast.svelte';
  import Basket from './Basket.svelte';
  import EntrySheet from './EntrySheet.svelte';
  import { parseLines } from './lines';
  import ListNameSheet from './ListNameSheet.svelte';

  interface Props {
    /** `item` zeigt einen bestimmten Eintrag, z. B. einen Treffer der Suche. */
    params: { id: string; item?: string };
  }

  let { params }: Props = $props();

  /** So lange bleibt ein abgehakter Eintrag stehen, damit man seine Laterne angehen sieht. */
  const HOLD_MS = 600;

  let renaming = $state(false);
  let editing = $state.raw<ListItemRecord>();
  let draft = $state('');
  let field = $state<HTMLInputElement>();
  let showDone = $state(untrack(() => store.get('listItem', params.item)?.done ?? false));
  /** Schon als erledigt gespeichert, steht aber noch zwischen den offenen. */
  const held = new SvelteSet<string>();

  const list = $derived(store.get('list', params.id));
  const items = $derived(itemsOf(params.id, store.list('listItem'), store.list('list')));
  const progress = $derived(listProgress(params.id, store.list('listItem'), store.list('list')));
  const openItems = $derived(items.filter((item) => !item.done || held.has(item.id)));
  const doneItems = $derived(items.filter((item) => item.done && !held.has(item.id)));

  // Wurde die Liste gelöscht (auch auf dem anderen Gerät), gibt es hier nichts mehr zu zeigen.
  $effect(() => {
    // `pop` liest den Seitenstapel: Ohne `untrack` liefe der Effekt danach noch einmal.
    if (!list) untrack(pop);
  });

  onMount(() => {
    if (params.item) void reveal(params.item);
  });

  const moves = (): boolean =>
    typeof Element.prototype.animate === 'function' && !matchMedia('(prefers-reduced-motion: reduce)').matches;

  const rowOf = (id: string): HTMLElement | null | undefined =>
    [...document.querySelectorAll<HTMLElement>('[data-item]')].find((mark) => mark.dataset.item === id)?.closest('li');

  /** Holt eine Zeile ins Bild und lässt sie kurz aufleuchten. */
  async function reveal(id: string): Promise<void> {
    await tick();
    const row = rowOf(id);
    row?.scrollIntoView?.({ block: 'center' });
    if (!row || !moves()) return;
    const glow = getComputedStyle(row).getPropertyValue('--c-gold-soft');
    row.animate([{ backgroundColor: glow }, { backgroundColor: 'transparent' }], { duration: 1200, easing: 'ease-in' });
  }

  function create(title: string, order: number): Promise<ListItemRecord> {
    return store.create('listItem', { listId: params.id, title, done: false, order });
  }

  async function add(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    // Noch innerhalb des Tippens: Danach öffnet iOS die Tastatur nicht mehr.
    field?.focus();
    const title = draft.trim();
    if (title === '') return;
    draft = '';
    const item = await create(title, nextOrder(items));
    await reveal(item.id);
  }

  /** Ein einzeiliges Feld würde aus vielen Zeilen eine machen; hier wird aus jeder ein Eintrag. */
  async function onpaste(event: ClipboardEvent): Promise<void> {
    const titles = parseLines(event.clipboardData?.getData('text/plain') ?? '');
    if (titles.length < 2) return;
    event.preventDefault();
    // Die Liste ist eingefügt: Ohne Tastatur ist „Rückgängig“ am unteren Rand zu sehen.
    field?.blur();
    const first = nextOrder(items);
    const created = await Promise.all(titles.map((title, index) => create(title, first + index)));
    showToast(tn('lists.added', created.length), t('common.undo'), () => {
      void store.removeMany(created.map((item) => item.id));
      dismissToast();
    });
    await reveal(created[0]!.id);
  }

  function toggle(item: ListItemRecord): void {
    if (item.done) {
      held.delete(item.id);
      void store.update('listItem', item.id, { done: false });
      return;
    }
    if (moves()) {
      held.add(item.id);
      setTimeout(() => void release(item.id), HOLD_MS);
    }
    void store.update('listItem', item.id, { done: true });
  }

  /** Die Zeile schließt sich, erst dann wandert der Eintrag zu den erledigten. */
  async function release(id: string): Promise<void> {
    const row = rowOf(id);
    if (held.has(id) && row) {
      const height = `${row.offsetHeight}px`;
      await row.animate(
        [
          { height, minHeight: 0, overflow: 'hidden' },
          { height: 0, minHeight: 0, overflow: 'hidden', opacity: 0 },
        ],
        { duration: 240, easing: 'ease-in-out' },
      ).finished;
    }
    held.delete(id);
  }

  async function setDone(ids: readonly string[], done: boolean): Promise<void> {
    await Promise.all(ids.map((id) => store.update('listItem', id, { done })));
  }

  async function resetAll(): Promise<void> {
    const ids = items.filter((item) => item.done).map((item) => item.id);
    held.clear();
    await setDone(ids, false);
    showToast(t('lists.resetDone'), t('common.undo'), () => {
      void setDone(ids, true);
      dismissToast();
    });
  }
</script>

{#snippet rows(entries: readonly ListItemRecord[])}
  <List>
    {#each entries as item (item.id)}
      {@const title = listItemTitle(item, list)}
      <ListRow {title} muted={item.done} chevron={false} onclick={() => (editing = item)}>
        {#snippet action()}
          <span class="check" data-item={item.id}>
            <TaskCheck done={item.done} label={title} onclick={() => toggle(item)} />
          </span>
        {/snippet}
      </ListRow>
    {/each}
  </List>
{/snippet}

{#if list}
  <Screen title={listName(list)} onback={pop}>
    {#snippet actions()}
      <button class="icon-button" type="button" onclick={() => (renaming = true)} aria-label={t('lists.renameTitle')}>
        <Icon name="edit" />
      </button>
    {/snippet}

    {#snippet hero()}
      <div class="standing">
        <Basket {...progress} tpl={list.tpl} size={132} onLack />
        {#if progress.total > 0}
          {@const left = progress.total - progress.done}
          <div class="words">
            <p class="count type-display">
              {t('lists.progress', { done: formatNumber(progress.done), total: formatNumber(progress.total) })}
            </p>
            <p>{left === 0 ? t('lists.allDone') : `${formatNumber(left)} ${tn('lists.open', left)}`}</p>
          </div>
        {/if}
      </div>
      {#if list.tpl}<p class="hint">{t(`lists.templates.${list.tpl}.hint` as TextKey)}</p>{/if}
    {/snippet}

    <!-- Bleibt beim Scrollen unter dem Kopf stehen: Beim Sammeln folgt ein Eintrag auf den anderen. -->
    <form class="quick" onsubmit={add}>
      <input
        bind:this={field}
        bind:value={draft}
        {onpaste}
        aria-label={t('lists.addItem')}
        placeholder={t('lists.addItem')}
        maxlength={MAX_LENGTH.title}
        enterkeyhint="next"
        autocomplete="off"
      />
      <Button variant="primary" small type="submit">{t('common.add')}</Button>
    </form>

    {#if items.length === 0}
      <EmptyState icon="lists" title={t('lists.itemsEmptyTitle')} text={t('lists.itemsEmptyText')} />
    {:else if openItems.length > 0}
      {@render rows(openItems)}
    {:else}
      <p>{t('lists.allDone')}</p>
    {/if}

    {#if doneItems.length > 0}
      <Button block aria-expanded={showDone} onclick={() => (showDone = !showDone)}>
        {showDone ? t('lists.hideDone') : tn('lists.showDone', doneItems.length)}
      </Button>
      {#if showDone}{@render rows(doneItems)}{/if}
    {/if}

    <div class="manage">
      {#if progress.done > 0}
        <Button variant="plain" onclick={() => void resetAll()}>{t('lists.resetAll')}</Button>
      {/if}
      <Button variant="danger" onclick={() => void removeWithUndo(list)}>{t('lists.delete')}</Button>
      {#if list.tpl}<p>{t('lists.confirmDeleteTemplate')}</p>{/if}
    </div>
  </Screen>
{/if}

{#if renaming}
  <ListNameSheet listId={params.id} onclose={() => (renaming = false)} />
{:else if editing}
  <EntrySheet item={editing} onclose={() => (editing = undefined)} />
{/if}

<style>
  .standing {
    display: flex;
    align-items: center;
    gap: 20px;
    padding-top: 4px;
  }

  .words {
    flex: 1;
    min-width: 0;
  }

  .count {
    font-size: var(--fs-hero);
    color: var(--c-gilt);
  }

  .hint {
    margin-top: 16px;
    font-size: var(--fs-small);
    color: var(--c-on-lack-muted);
    text-wrap: pretty;
  }

  /* Schließt an den Kopf an und hebt dafür den Innenabstand des Inhalts auf. */
  .quick {
    position: sticky;
    top: 0;
    z-index: 1;
    display: flex;
    align-items: center;
    gap: 10px;
    margin: -22px calc(-1 * var(--bleed-right)) 0 calc(-1 * var(--bleed-left));
    padding: 10px var(--bleed-right) 10px var(--bleed-left);
    background: var(--c-surface-2);
    border-bottom: 1px solid var(--c-line);
  }

  input {
    flex: 1;
    min-width: 0;
    min-height: 46px;
    padding: 8px 16px;
    border: 1px solid var(--c-line);
    border-radius: 999px;
    background: var(--c-surface);
  }

  .check {
    display: flex;
  }

  .manage {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
    margin-top: 12px;
  }

  /* Die Schrift der Knöpfe steht auf der Textkante. */
  .manage :global(.button) {
    padding-inline: 0;
  }

  .manage p {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
    text-wrap: pretty;
  }
</style>
