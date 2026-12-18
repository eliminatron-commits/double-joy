<script lang="ts">
  import type { Snippet } from 'svelte';
  import { t } from '../i18n/index.svelte';
  import Icon from './Icon.svelte';

  interface Props {
    title: string;
    /** Zeigt links „Zurück“ und ruft diese Funktion auf. */
    onback?: () => void;
    /** Bedienelemente rechts im Kopfband. */
    actions?: Snippet;
    children: Snippet;
  }

  let { title, onback, actions, children }: Props = $props();
</script>

<section class="screen">
  <header class="band">
    <div class="status-area"></div>
    <div class="bar">
      <div class="side">
        {#if onback}
          <button class="icon-button" type="button" onclick={onback} aria-label={t('common.back')}>
            <Icon name="back" />
          </button>
        {/if}
      </div>
      <h1>{title}</h1>
      <div class="side end">
        {#if actions}{@render actions()}{/if}
      </div>
    </div>
  </header>
  <!-- Hauptbereich für Hilfstechnik; zugleich der einzige Scrollbereich des Bildschirms. -->
  <main class="scroll" data-scroll>
    <div class="content">
      {@render children()}
    </div>
  </main>
</section>

<style>
  .screen {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }

  /* Tiefrotes Kopfband hinter Uhr und Dynamic Island. „sticky“ ändert hier nichts am Layout (nichts scrollt
     das Band), macht es aber zum Farbgeber der oberen Kante nach WebKits Regel (fixed- oder sticky-Kasten mit
     fester Farbe). Die Kantenunschärfe von iOS 26 unter der Statusleiste nimmt das in der installierten App mit
     black-translucent nicht weg (iOS 26.2, Gerät, 18.12.2026); berichtet wird das erst mit Statusleiste
     „default“, die hier eingefroren ist. Der Freiraum hinter der Uhr ist ein eigenes Kind, damit der Treffer
     an der Kante im Band liegt. */
  .band {
    position: sticky;
    top: 0;
    z-index: 1;
    background: var(--c-accent);
    color: var(--c-on-accent);
    padding-left: var(--safe-left);
    padding-right: var(--safe-right);
    border-bottom: 2px solid var(--c-gold);
  }

  .status-area {
    height: var(--safe-top);
  }

  .bar {
    display: grid;
    grid-template-columns: minmax(var(--tap), auto) 1fr minmax(var(--tap), auto);
    align-items: center;
    min-height: 52px;
    padding: 0 6px;
    gap: 4px;
  }

  h1 {
    font-size: var(--fs-title);
    font-weight: 600;
    text-align: center;
    overflow-wrap: anywhere;
    padding: 6px 0;
  }

  .side {
    display: flex;
    align-items: center;
  }

  .side.end {
    justify-content: flex-end;
  }

  .band :global(.icon-button) {
    min-width: var(--tap);
    min-height: var(--tap);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: none;
    border: 0;
    border-radius: 50%;
    color: inherit;
  }

  .scroll {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    -webkit-overflow-scrolling: touch;
  }

  .content {
    padding: var(--gap);
    padding-left: calc(var(--gap) + var(--safe-left));
    padding-right: calc(var(--gap) + var(--safe-right));
    padding-bottom: calc(var(--gap) * 2);
    display: flex;
    flex-direction: column;
    gap: var(--gap);
  }
</style>
