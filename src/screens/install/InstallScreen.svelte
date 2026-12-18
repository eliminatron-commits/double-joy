<script lang="ts">
  import { t } from '../../lib/i18n/index.svelte';
  import Button from '../../lib/ui/Button.svelte';

  interface Props {
    /** „Trotzdem im Browser fortfahren“. */
    oncontinue: () => void;
  }

  let { oncontinue }: Props = $props();
</script>

<!-- Im Safari-Tab auf dem iPhone: Daten hier landen nicht in der installierten App. -->
<section class="install">
  <div class="band"><div class="status-area"></div></div>
  <main class="content" data-scroll>
    <img src="{import.meta.env.BASE_URL}icons/icon-192.png" alt="" width="96" height="96" />
    <h1>{t('install.title')}</h1>
    <p>{t('install.intro')}</p>
    <ol>
      <li>{t('install.step1')}</li>
      <li>{t('install.step2')}</li>
      <li>{t('install.step3')}</li>
      <li>{t('install.step4')}</li>
    </ol>
    <p class="keep">{t('install.keep')}</p>
    <Button variant="plain" onclick={oncontinue}>{t('install.continue')}</Button>
  </main>
</section>

<style>
  .install {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }

  /* Farbgeber der oberen Kante wie das Kopfband der Bildschirme (Screen.svelte): sticky, feste Farbe. */
  .band {
    position: sticky;
    top: 0;
    z-index: 1;
    background: var(--c-accent);
    border-bottom: 2px solid var(--c-gold);
    flex-shrink: 0;
  }

  .status-area {
    height: var(--safe-top);
  }

  .content {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--gap);
    padding: 32px calc(24px + var(--safe-right)) calc(24px + var(--safe-bottom)) calc(24px + var(--safe-left));
    text-align: center;
  }

  img {
    border-radius: 22px;
    box-shadow: var(--shadow);
  }

  h1 {
    font-size: var(--fs-title);
    font-weight: 600;
  }

  ol {
    margin: 0;
    padding-left: 1.4em;
    text-align: left;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .keep {
    color: var(--c-text-muted);
    font-size: var(--fs-small);
  }
</style>
