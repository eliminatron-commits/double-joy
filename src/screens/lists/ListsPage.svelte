<script lang="ts">
  import { listName } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { formatNumber } from '../../lib/i18n/format';
  import { t, tn } from '../../lib/i18n/index.svelte';
  import { templateListId } from '../../lib/model/ids';
  import { listProgress, sortLists, type ListProgress } from '../../lib/model/lists';
  import { LIST_TEMPLATES, type ListTemplateKey } from '../../lib/template/list-templates';
  import { applyListTemplate } from '../../lib/template/lists';
  import Button from '../../lib/ui/Button.svelte';
  import EmptyStage from '../../lib/ui/EmptyStage.svelte';
  import Icon from '../../lib/ui/Icon.svelte';
  import List from '../../lib/ui/List.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';
  import { pop, push } from '../../lib/ui/nav.svelte';
  import Screen from '../../lib/ui/Screen.svelte';
  import { showToast } from '../../lib/ui/toast.svelte';
  import Basket from './Basket.svelte';
  import ListNameSheet from './ListNameSheet.svelte';

  let creating = $state(false);

  const lists = $derived(sortLists(store.list('list')));
  const rows = $derived.by(() => {
    const items = store.list('listItem');
    return lists.map((list) => ({ list, progress: listProgress(list.id, items, lists) }));
  });
  const all = $derived(
    rows.reduce<ListProgress>(
      (sum, { progress }) => ({ done: sum.done + progress.done, total: sum.total + progress.total }),
      { done: 0, total: 0 },
    ),
  );
  // Auch eine gelöschte Liste zählt als übernommen: Ihre Vorlage lässt sich nicht noch einmal laden.
  const templates = $derived.by(() => {
    const known = new Set(store.everything().map((record) => record.id));
    return LIST_TEMPLATES.filter(({ key }) => !known.has(templateListId(key)));
  });

  function progressText({ done, total }: ListProgress): string {
    if (total === 0) return t('lists.itemsEmptyTitle');
    return done === total ? t('lists.allDone') : t('lists.progress', { done: formatNumber(done), total: formatNumber(total) });
  }

  async function take(key: ListTemplateKey): Promise<void> {
    await applyListTemplate(key);
    showToast(t('lists.templateTaken', { name: t(`lists.templates.${key}.name`) }));
  }
</script>

{#snippet hero()}
  <p class="open">
    {#if all.done === all.total}
      <span class="done type-display">{t('lists.allDone')}</span>
    {:else}
      <span class="number type-display">{formatNumber(all.total - all.done)}</span>
      {tn('lists.open', all.total - all.done)}
    {/if}
  </p>
  <p class="progress">{t('lists.progressAll', { done: formatNumber(all.done), total: formatNumber(all.total) })}</p>
{/snippet}

{#snippet emptyHero()}
  <EmptyStage title={t('lists.emptyTitle')} text={t('lists.emptyText')}>
    {#snippet art()}
      <div class="trays">
        <Basket done={0} total={0} tpl="suitcase" size={92} onLack />
        <Basket done={0} total={0} tpl="betrothalGifts" size={132} onLack />
        <Basket done={0} total={0} tpl="music" size={92} onLack />
      </div>
    {/snippet}
  </EmptyStage>
{/snippet}

<Screen title={t('lists.title')} onback={pop} hero={all.total > 0 ? hero : rows.length === 0 ? emptyHero : undefined}>
  {#snippet actions()}
    <button class="icon-button" type="button" onclick={() => (creating = true)} aria-label={t('lists.add')}>
      <Icon name="plus" />
    </button>
  {/snippet}

  {#if rows.length > 0}
    <div class="lists">
      <List>
        {#each rows as { list, progress } (list.id)}
          <ListRow title={listName(list)} subtitle={progressText(progress)} onclick={() => push('list', { id: list.id })}>
            {#snippet leading()}
              <span class="basket"><Basket {...progress} tpl={list.tpl} size={68} /></span>
            {/snippet}
          </ListRow>
        {/each}
      </List>
    </div>
  {/if}

  {#if templates.length > 0}
    <section class="templates">
      <div class="intro">
        <h2 class="type-display">{t('lists.templatesTitle')}</h2>
        <p>{t('lists.templatesHint')}</p>
      </div>
      <List>
        {#each templates as { key, items } (key)}
          {@const name = t(`lists.templates.${key}.name`)}
          <ListRow title={name} subtitle={tn('lists.itemCount', items.length)}>
            {#snippet leading()}<Basket done={0} total={0} tpl={key} size={56} />{/snippet}
            {#snippet action()}
              <span class="take">
                <Button small onclick={() => void take(key)} aria-label="{t('lists.useTemplate')}: {name}">
                  {t('lists.useTemplate')}
                </Button>
              </span>
            {/snippet}
          </ListRow>
        {/each}
      </List>
    </section>
  {/if}

  <Button block onclick={() => (creating = true)}><Icon name="plus" size={20} />{t('lists.own')}</Button>
</Screen>

{#if creating}
  <ListNameSheet oncreated={(id) => push('list', { id })} onclose={() => (creating = false)} />
{/if}

<style>
  .number {
    margin-right: 6px;
    font-size: 4.5rem;
    line-height: 1;
    color: var(--c-gilt);
  }

  .done {
    font-size: var(--fs-display);
    color: var(--c-gilt);
  }

  .progress {
    font-size: var(--fs-small);
    color: var(--c-on-lack-muted);
  }

  .basket {
    display: flex;
    padding: 12px 4px 12px 0;
  }

  /* Große Zeilen: Der Name trägt, der Stand steht darunter in Lesegröße. */
  .lists :global(.title) {
    font-weight: 600;
  }

  .lists :global(.subtitle) {
    font-size: var(--fs-small);
  }

  /* Die Haarlinie beginnt erst neben dem Korb. */
  .lists :global(.row:has(> .leading) + .row:has(> .leading))::before {
    left: calc(var(--bleed-left) + 84px);
  }

  .trays {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 14px;
    margin-top: 6px;
  }

  .templates {
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin-top: 12px;
  }

  .templates :global(.row:has(> .leading) + .row:has(> .leading))::before {
    left: calc(var(--bleed-left) + 68px);
  }

  .intro {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .intro p {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
    text-wrap: pretty;
  }

  .take {
    display: flex;
    padding-inline: 10px 8px;
  }
</style>
