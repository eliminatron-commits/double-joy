<script lang="ts">
  import { categoryName } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { i18n, INTL_LOCALE, t } from '../../lib/i18n/index.svelte';
  import { groupVendors } from '../../lib/model/selectors';
  import Badge from '../../lib/ui/Badge.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import EmptyState from '../../lib/ui/EmptyState.svelte';
  import Icon from '../../lib/ui/Icon.svelte';
  import List from '../../lib/ui/List.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';
  import { push } from '../../lib/ui/nav.svelte';
  import Screen from '../../lib/ui/Screen.svelte';
  import Stars from './Stars.svelte';
  import { STATUS_TONE } from './status';
  import VendorSheet from './VendorSheet.svelte';

  let adding = $state(false);

  const vendors = $derived(store.list('vendor'));
  const groups = $derived(groupVendors(vendors, store.list('category'), INTL_LOCALE[i18n.locale]));
</script>

<Screen title={t('common.tabs.vendors')}>
  {#snippet actions()}
    <button class="icon-button" type="button" aria-label={t('vendors.add')} onclick={() => (adding = true)}>
      <Icon name="plus" />
    </button>
  {/snippet}

  {#if vendors.length === 0}
    <EmptyState title={t('vendors.emptyTitle')} text={t('vendors.emptyText')}>
      <Button variant="primary" onclick={() => (adding = true)}>{t('common.add')}</Button>
    </EmptyState>
  {:else}
    {#each groups as group (group.category?.id ?? '')}
      <List heading={categoryName(group.category)}>
        {#snippet trailing()}
          <Button variant="plain" small onclick={() => push('vendorCompare', { categoryId: group.category?.id ?? '' })}>
            {t('vendors.compare')}
          </Button>
        {/snippet}
        {#each group.vendors as vendor (vendor.id)}
          <ListRow
            title={vendor.name}
            muted={vendor.status === 'cancelled'}
            onclick={() => push('vendor', { id: vendor.id })}
          >
            {#snippet trailing()}
              <span class="meta">
                {#if vendor.rating}<Stars rating={vendor.rating} />{/if}
                <Badge label={t(`vendors.status.${vendor.status}`)} tone={STATUS_TONE[vendor.status]} />
              </span>
            {/snippet}
          </ListRow>
        {/each}
      </List>
    {/each}
  {/if}
</Screen>

{#if adding}
  <VendorSheet onclose={() => (adding = false)} />
{/if}

<style>
  /* Sterne und Status nebeneinander: Jede Zeile bleibt gleich hoch. */
  .meta {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 4px 8px;
  }
</style>
