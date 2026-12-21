<script lang="ts">
  import { setLocale } from '../../lib/app';
  import { i18n, LOCALES, t, type Locale } from '../../lib/i18n/index.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import Segmented from '../../lib/ui/Segmented.svelte';
  import Painting from '../overview/Painting.svelte';
  import InstallSteps from './InstallSteps.svelte';

  interface Props {
    /** „Trotzdem im Browser fortfahren“. */
    oncontinue: () => void;
  }

  let { oncontinue }: Props = $props();

  const languageOptions = $derived(
    LOCALES.map((value) => ({ value, label: t(`settings.languageNames.${value}`) })),
  );
</script>

<!-- Im Safari-Tab auf dem iPhone: Daten hier landen nicht in der installierten App. -->
<section class="install">
  <div class="band"><div class="status-area"></div></div>
  <main class="scroll" data-scroll>
    <div class="picture">
      <!-- Das Lackbild der Startseite am Hochzeitstag: Die Dschunken treffen sich. Hier nur Bild, deshalb inert. -->
      <div class="art" inert>
        <Painting days={0} done={9}>{#snippet children()}{/snippet}</Painting>
      </div>
      <div class="language">
        <Segmented
          label={t('settings.language')}
          options={languageOptions}
          value={i18n.locale}
          onchange={(locale: Locale) => void setLocale(locale)}
        />
      </div>
      <p class="name type-display">{t('common.appName')}</p>
      <p class="claim">{t('install.claim')}</p>
    </div>
    <div class="content">
      <h1 class="type-display">{t('install.title')}</h1>
      <InstallSteps />
      <div class="browser">
        <p>{t('install.browserOnly')}</p>
        <Button variant="plain" onclick={oncontinue}>{t('install.continue')}</Button>
      </div>
    </div>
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
    background: var(--c-lack);
    flex-shrink: 0;
  }

  .status-area {
    height: var(--safe-top);
  }

  .scroll {
    flex: 1;
    min-height: 0;
    overflow-x: hidden;
    overflow-y: auto;
  }

  .picture {
    position: relative;
    padding: 12px calc(var(--gap) + var(--safe-right)) 0 calc(var(--gap) + var(--safe-left));
    aspect-ratio: 100 / 106;
    max-height: 92vh;
    width: 100%;
    overflow: hidden;
    background: var(--c-lack);
    border-bottom: 2px solid var(--c-gold);
    color: var(--c-on-lack);
  }

  /* Nur der obere Teil des Bilds: Himmel, Felsen und Boote; das weite Wasser darunter entfällt. */
  .art {
    position: absolute;
    inset: 0 0 auto;
  }

  .language {
    position: relative;
    width: fit-content;
    margin-left: auto;
  }

  .name {
    position: relative;
    margin-top: 14px;
    font-size: 3.5rem;
    line-height: 1;
    color: var(--c-gilt);
  }

  .claim {
    position: relative;
    max-width: 58%;
    margin-top: 10px;
    font-size: var(--fs-small);
  }

  .content {
    display: flex;
    flex-direction: column;
    gap: 22px;
    padding: 24px calc(var(--gap) + var(--safe-right)) calc(24px + var(--safe-bottom)) calc(var(--gap) + var(--safe-left));
  }

  .browser {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
    padding-top: 18px;
    border-top: 1px solid var(--c-line);
    font-size: var(--fs-small);
    color: var(--c-text-muted);
  }

  .browser > :global(.button) {
    margin-left: -8px;
  }
</style>
