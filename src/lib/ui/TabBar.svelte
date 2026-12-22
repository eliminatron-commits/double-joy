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
    position: relative;
    z-index: 2;
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    background: var(--c-surface);
    border-top: 1px solid var(--c-line);
    padding-bottom: var(--safe-bottom);
    padding-left: var(--safe-left);
    padding-right: var(--safe-right);
  }

  .tab {
    position: relative;
    min-height: 54px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    padding: 8px 2px 4px;
    background: none;
    border: 0;
    color: var(--c-text-muted);
  }

  /* Aktiv: eine Blattgold-Kante über dem Symbol, das Symbol leicht gefüllt. */
  .tab::before {
    content: '';
    position: absolute;
    top: -1px;
    left: 50%;
    width: 34px;
    height: 3px;
    margin-left: -17px;
    border-radius: 0 0 3px 3px;
    background: var(--c-gold);
    transform: scaleX(0);
    transition: transform 260ms var(--ease);
  }

  .tab.active::before {
    transform: none;
  }

  .tab :global(svg) {
    transition: transform 320ms var(--ease-spring);
  }

  .tab.active {
    color: var(--c-accent);
  }

  .tab.active :global(svg) {
    fill: var(--c-accent-soft);
    transform: translateY(-1px) scale(1.06);
  }

  .tab:active :global(svg) {
    transform: scale(0.88);
  }

  .label {
    font-size: var(--fs-tab);
    font-weight: 600;
    line-height: 1.2;
    text-align: center;
    overflow-wrap: anywhere;
  }

  /* Mit Anzeigezoom reichen fünf gleiche Spalten nicht für „Dienstleister“: Die Spalten richten sich nach dem Wort. */
  @media (max-width: 359px) {
    .tabbar {
      grid-template-columns: repeat(5, auto);
    }

    .label {
      overflow-wrap: break-word;
    }
  }

  /* Solange ein Eingabefeld den Fokus hat, verdeckt die iOS-Tastatur den unteren Rand. */
  :global(body.keyboard-open) .tabbar {
    display: none;
  }
</style>
