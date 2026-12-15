<script lang="ts">
  import { t } from '../i18n/index.svelte';
  import Icon from './Icon.svelte';
  import { nav, selectTab, TABS } from './nav.svelte';
</script>

<nav class="tabbar" aria-label={t('common.appName')}>
  {#each TABS as tab (tab)}
    <button
      type="button"
      class="tab"
      class:active={nav.tab === tab}
      aria-current={nav.tab === tab ? 'page' : undefined}
      data-tab={tab}
      onclick={() => selectTab(tab)}
    >
      <Icon name={tab} size={26} />
      <span class="label">{t(`common.tabs.${tab}`)}</span>
    </button>
  {/each}
</nav>

<style>
  /* Normales Kind der Flex-Spalte, nicht position: fixed (iOS-Tastatur). */
  .tabbar {
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    background: var(--c-surface);
    border-top: 1px solid var(--c-line);
    padding-bottom: var(--safe-bottom);
    padding-left: var(--safe-left);
    padding-right: var(--safe-right);
  }

  .tab {
    min-height: 52px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    padding: 6px 2px 4px;
    background: none;
    border: 0;
    color: var(--c-text-muted);
  }

  .tab.active {
    color: var(--c-accent);
  }

  .label {
    font-size: var(--fs-tab);
    font-weight: 600;
    line-height: 1.2;
    text-align: center;
    overflow-wrap: anywhere;
  }

  /* Solange ein Eingabefeld den Fokus hat, verdeckt die iOS-Tastatur den unteren Rand. */
  :global(body.keyboard-open) .tabbar {
    display: none;
  }
</style>
