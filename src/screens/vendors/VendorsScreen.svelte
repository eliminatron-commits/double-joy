<script lang="ts">
  import { categories, categoryName } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { formatNumber } from '../../lib/i18n/format';
  import { i18n, INTL_LOCALE, t, tn } from '../../lib/i18n/index.svelte';
  import {
    areaStanding,
    categoryOf,
    groupVendors,
    sortVendors,
    statusOf,
    type AreaStanding,
  } from '../../lib/model/selectors';
  import type { VendorRecord } from '../../lib/model/types';
  import Button from '../../lib/ui/Button.svelte';
  import CategoryMark from '../../lib/ui/CategoryMark.svelte';
  import EmptyStage from '../../lib/ui/EmptyStage.svelte';
  import Icon from '../../lib/ui/Icon.svelte';
  import List from '../../lib/ui/List.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';
  import { push } from '../../lib/ui/nav.svelte';
  import Screen from '../../lib/ui/Screen.svelte';
  import AreaButtons from './AreaButtons.svelte';
  import BookingPath from './BookingPath.svelte';
  import FirstAreas from './FirstAreas.svelte';
  import Seal from './Seal.svelte';
  import { bookingAreas, comparable, PATH, pathCounts, type Station } from './vendor-logic';
  import VendorRow from './VendorRow.svelte';
  import VendorSheet from './VendorSheet.svelte';

  /** undefined = Formular zu; sonst mit vorgewählter Kategorie. */
  let adding = $state<{ categoryId?: string }>();
  let filter = $state<Station>();
  let showCancelled = $state(false);

  const all = $derived(store.list('vendor'));
  const offers = $derived(store.list('offer'));
  /** Kopien mit dem angezeigten Stand für Filter, Reihenfolge und Zeile; sie werden nie gespeichert. */
  const active = $derived(
    all
      .filter((vendor) => vendor.status !== 'cancelled')
      .map((vendor): VendorRecord & { status: Station } => ({ ...vendor, status: statusOf(vendor, offers) as Station })),
  );
  const cancelled = $derived(
    sortVendors(
      all.filter((vendor) => vendor.status === 'cancelled'),
      INTL_LOCALE[i18n.locale],
    ),
  );
  const counts = $derived(pathCounts(all, offers));
  /** Leert sich die gewählte Station (auch vom anderen Telefon aus), gilt wieder die ganze Liste. */
  const chosen = $derived(filter && counts[filter] > 0 ? filter : undefined);
  const groups = $derived(
    groupVendors(active, store.list('category'), INTL_LOCALE[i18n.locale])
      .map((group) => ({
        ...group,
        // Wen das Paar hat, steht oben; bei gleichem Stand bleibt die Namensfolge (`sort` ist stabil).
        shown: (group.vendors as typeof active)
          .filter((vendor) => !chosen || vendor.status === chosen)
          .sort((a, b) => PATH.indexOf(b.status) - PATH.indexOf(a.status)),
      }))
      .filter((group) => group.shown.length > 0),
  );

  const areas = $derived(bookingAreas(categories(), all));
  const booked = $derived(areas.filter((area) => area.booked).length);
  const open = $derived(areas.filter((area) => !area.started).map((area) => area.category));

  function standingText(state: AreaStanding): string {
    return state.kind === 'offers' ? tn('vendors.standing.offers', state.count) : t(`vendors.standing.${state.kind}`);
  }
</script>

{#snippet hero()}
  {#if areas.length > 0}
    <p class="summary">
      <span class="number type-display">{formatNumber(booked)}</span>
      <span>{tn('vendors.path.areas', areas.length)}</span>
    </p>
  {/if}
  <BookingPath
    label={t('vendors.path.filter')}
    {counts}
    value={chosen}
    onselect={(status) => (filter = status === chosen ? undefined : (status as Station))}
  />
{/snippet}

{#snippet emptyHero()}
  <EmptyStage
    title={t('vendors.emptyTitle')}
    text={t(open.length > 0 ? 'vendors.emptyAreas' : 'vendors.emptyText')}
    hills={open.length === 0}
  >
    {#snippet art()}
      <div class="seals">
        {#each PATH as station (station)}
          <span><Seal {station} size={72} />{t(`vendors.status.${station}`)}</span>
        {/each}
      </div>
    {/snippet}
    <Button variant="primary" onclick={() => (adding = {})}>{t('common.add')}</Button>
  </EmptyStage>
{/snippet}

<Screen
  title={t('common.tabs.vendors')}
  hero={all.length > 0 ? hero : emptyHero}
  full={all.length === 0 && open.length === 0}
>
  {#snippet actions()}
    <button class="icon-button" type="button" aria-label={t('vendors.add')} onclick={() => (adding = {})}>
      <Icon name="plus" />
    </button>
  {/snippet}

  {#if all.length === 0}
    <FirstAreas categories={open} onselect={(category) => (adding = { categoryId: category.id })} />
  {:else}
    {#each groups as group (group.category?.id ?? '')}
      {@const state = areaStanding(group.vendors, offers)}
      <section class="area">
        <header>
          <CategoryMark category={group.category} />
          <div>
            <h2 class="type-display">{categoryName(group.category)}</h2>
            <p class="standing" class:booked={state.kind === 'booked'}>
              {#if state.kind === 'booked'}<Seal station="booked" size={22} />{/if}
              {standingText(state)}
            </p>
          </div>
        </header>
        <List>
          {#each group.shown as vendor (vendor.id)}
            <VendorRow {vendor} quiet={state.kind === 'booked' && vendor.status !== 'booked'} />
          {/each}
          {#if comparable(group.vendors, offers)}
            <li class="compare">
              <Button
                variant="plain"
                small
                onclick={() => push('vendorCompare', { categoryId: group.category?.id ?? '' })}
              >
                {t('vendors.compare')}
              </Button>
            </li>
          {/if}
        </List>
      </section>
    {/each}

    {#if !chosen}
      {#if open.length > 0}
        <section class="open">
          <h2 class="type-display">{t('vendors.open')}</h2>
          <p>{t('vendors.openHint')}</p>
          <AreaButtons
            label={t('vendors.open')}
            categories={open}
            onselect={(category) => (adding = { categoryId: category.id })}
          />
        </section>
      {/if}
      {#if cancelled.length > 0}
        <section class="gone">
          <Button block aria-expanded={showCancelled} onclick={() => (showCancelled = !showCancelled)}>
            {showCancelled ? t('vendors.hideCancelled') : tn('vendors.showCancelled', cancelled.length)}
          </Button>
          {#if showCancelled}
            <List>
              {#each cancelled as vendor (vendor.id)}
                <ListRow
                  title={vendor.name}
                  subtitle={categoryName(categoryOf(vendor.categoryId, store.list('category')))}
                  muted
                  onclick={() => push('vendor', { id: vendor.id })}
                />
              {/each}
            </List>
          {/if}
        </section>
      {/if}
    {/if}
  {/if}
</Screen>

{#if adding}
  <VendorSheet categoryId={adding.categoryId} onclose={() => (adding = undefined)} />
{/if}

<style>
  .summary {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0 10px;
    margin-bottom: 14px;
  }

  .number {
    font-size: 5.25rem;
    line-height: 0.9;
    color: var(--c-gilt);
  }

  /* Von der Idee zum Siegel: der Weg jedes Dienstleisters. */
  .seals {
    display: flex;
    justify-content: center;
    gap: 12px;
    margin: 14px 0 4px;
    color: var(--c-gilt);
  }

  .seals span {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    font-size: var(--fs-small);
  }

  .area,
  .open,
  .gone {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .area + .area,
  .open,
  .gone {
    margin-top: 12px;
  }

  header {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  header div {
    min-width: 0;
  }

  h2 {
    overflow-wrap: anywhere;
  }

  .standing {
    display: flex;
    align-items: center;
    gap: 6px;
    min-height: 24px;
    font-size: var(--fs-small);
    color: var(--c-text-muted);
  }

  .standing.booked {
    font-weight: 600;
    color: var(--c-text);
  }

  .open p {
    color: var(--c-text-muted);
    font-size: var(--fs-small);
  }

  .compare {
    padding: 4px var(--bleed-right) 4px calc(var(--bleed-left) + 44px);
    border-top: 1px solid var(--c-line);
  }
</style>
