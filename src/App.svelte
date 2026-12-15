<script lang="ts">
  import { store } from './lib/db/store.svelte';
  import { t } from './lib/i18n/index.svelte';
  import { applyUpdate, update } from './lib/pwa/update.svelte';
  import Banner from './lib/ui/Banner.svelte';
  import Button from './lib/ui/Button.svelte';
  import { currentPage, nav } from './lib/ui/nav.svelte';
  import TabBar from './lib/ui/TabBar.svelte';
  import InstallScreen from './screens/install/InstallScreen.svelte';
  import { pageNamed, rootOf } from './screens/registry';

  // `navigator.standalone` gibt es nur in Safari auf iOS: `false` heißt Browser-Tab statt installierter App.
  const inBrowserTab = (navigator as Navigator & { standalone?: boolean }).standalone === false;
  let continueInBrowser = $state(false);

  const page = $derived(currentPage());
  const Root = $derived(rootOf(nav.tab));
  const Page = $derived(page ? pageNamed(page.name) : undefined);
</script>

{#if store.failed}
  <Banner tone="warn">
    {t('common.storageFailed')}
    {#snippet action()}
      <Button variant="plain" onclick={() => location.reload()}>{t('common.reload')}</Button>
    {/snippet}
  </Banner>
{/if}

{#if update.available}
  <!-- Kein automatisches Neuladen während der Nutzung: Die neue Version wartet auf das Tippen. -->
  <Banner>
    {t('update.available')}
    {#snippet action()}
      <Button variant="primary" onclick={applyUpdate}>{t('update.apply')}</Button>
    {/snippet}
  </Banner>
{/if}

{#if store.needsUpdate}
  <div class="status" role="alert">{t('common.needsUpdate')}</div>
{:else if !store.ready}
  <div class="status" aria-busy="true">{t('common.loading')}</div>
{:else if inBrowserTab && !continueInBrowser}
  <InstallScreen oncontinue={() => (continueInBrowser = true)} />
{:else}
  {#if inBrowserTab}
    <Banner tone="warn">{t('install.browserNotice')}</Banner>
  {/if}
  {#if Page && page}
    {#key page}
      <Page params={page.params ?? {}} />
    {/key}
  {:else}
    <Root />
  {/if}
  <TabBar />
{/if}

<style>
  .status {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    text-align: center;
    padding: calc(var(--safe-top) + 24px) 24px 24px;
    color: var(--c-text-muted);
  }
</style>
