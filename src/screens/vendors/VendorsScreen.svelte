<script lang="ts">
  import { categories, categoryName } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { t } from '../../lib/i18n/index.svelte';
  import { categoryOf } from '../../lib/model/selectors';
  import type { CategoryRecord, VendorRecord } from '../../lib/model/types';
  import Badge from '../../lib/ui/Badge.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import EmptyState from '../../lib/ui/EmptyState.svelte';
  import Icon from '../../lib/ui/Icon.svelte';
  import List from '../../lib/ui/List.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';
  import { push } from '../../lib/ui/nav.svelte';
  import Screen from '../../lib/ui/Screen.svelte';
  import Stars from './Stars.svelte';
  import VendorSheet from './VendorSheet.svelte';

  let adding = $state(false);

  const vendors = $derived(store.list('vendor'));
  const allCategories = $derived(store.list('category'));

  interface Group {
    category: CategoryRecord | undefined;
    vendors: VendorRecord[];
  }

  // Ein Dienstleister mit gelöschter Kategorie gilt als „ohne Kategorie“.
  const groups = $derived.by(() => {
    // Dieselbe Ordnung wie compareVendors, damit Liste und Vergleich nie unterschiedlich sortieren.
    const byName = (a: VendorRecord, b: VendorRecord) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
    const result: Group[] = [];
    for (const category of categories()) {
      const inCategory = vendors.filter((vendor) => categoryOf(vendor.categoryId, allCategories)?.id === category.id);
      if (inCategory.length > 0) result.push({ category, vendors: inCategory.sort(byName) });
    }
    const without = vendors.filter((vendor) => !categoryOf(vendor.categoryId, allCategories));
    if (without.length > 0) result.push({ category: undefined, vendors: without.sort(byName) });
    return result;
  });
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
          <Button variant="plain" onclick={() => push('vendorCompare', { categoryId: group.category?.id ?? '' })}>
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
              {#if vendor.rating}<Stars rating={vendor.rating} />{/if}
              <Badge label={t(`vendors.status.${vendor.status}`)} tone={vendor.status === 'booked' ? 'ok' : 'neutral'} />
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
