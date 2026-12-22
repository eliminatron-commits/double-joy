<script lang="ts">
  import type { Snippet } from 'svelte';
  import { t } from '../i18n/index.svelte';
  import Icon from './Icon.svelte';
  import { swipeBack } from './swipe-back';

  interface Props {
    title: string;
    /** Zeigt links „Zurück“ und ruft diese Funktion auf; ein Wischen vom linken Rand tut dasselbe. */
    onback?: () => void;
    /** Bedienelemente rechts im Kopfband. */
    actions?: Snippet;
    /** Kopfbereich auf Lack unter dem Titel, z. B. die wichtigste Zahl des Moduls; scrollt mit. */
    hero?: Snippet;
    /** Der Kopfbereich füllt die ganze Seite (leerer Bereich mit eigenem Bild); weiteren Inhalt gibt es nicht. */
    full?: boolean;
    /** Bild oberhalb der Kopfzeile statt des Titels (Startseite): Das Band ist dann nur so hoch wie die Uhr. */
    picture?: Snippet;
    children: Snippet;
  }

  let { title, onback, actions, hero, full = false, picture, children }: Props = $props();

  let scrolled = $state(false);
  let bandHeight = $state(0);

  function onscroll(event: Event): void {
    scrolled = (event.currentTarget as HTMLElement).scrollTop > 6;
  }
</script>

<section class="screen" use:swipeBack={onback}>
  <header class="band" class:scrolled class:flat={!!picture} bind:offsetHeight={bandHeight}>
    <div class="status-area"></div>
    {#if picture}
      <h1 class="visually-hidden">{title}</h1>
    {:else}
      <div class="bar">
        {#if onback}
          <button class="icon-button" type="button" onclick={onback} aria-label={t('common.back')}>
            <Icon name="back" />
          </button>
        {/if}
        <h1 class="type-display" class:long={title.length > 20}>{title}</h1>
        {#if actions}<div class="actions">{@render actions()}</div>{/if}
      </div>
    {/if}
  </header>
  <!-- Hauptbereich für Hilfstechnik; zugleich der einzige Scrollbereich des Bildschirms. -->
  <main class="scroll" data-scroll {onscroll}>
    {#if picture}
      {@render picture()}
    {:else if hero}
      <div class="hero" class:full style:--band="{bandHeight}px">{@render hero()}</div>
    {/if}
    {#if !full}
      <div class="content">
        {@render children()}
      </div>
    {/if}
  </main>
</section>

<style>
  .screen {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    background: var(--c-bg);
  }

  /* Lackband hinter Uhr und Dynamic Island. „sticky“ ändert hier nichts am Layout (nichts scrollt das Band),
     macht es aber zum Farbgeber der oberen Kante nach WebKits Regel (fixed- oder sticky-Kasten mit fester
     Farbe). iOS 26 zeichnet in der installierten App etwa 40 pt unter der Statusleiste weich (Gerät,
     18.12.2026); deshalb steht die Titelzeile tiefer als üblich und liegt mit ihrer Mitte darunter. */
  .band {
    position: sticky;
    top: 0;
    z-index: 2;
    background: var(--c-lack) url('../../assets/lack/lack.webp') top right / max(100%, 440px) auto no-repeat;
    color: var(--c-on-lack);
    padding-left: var(--safe-left);
    padding-right: var(--safe-right);
  }

  .band.flat {
    background-image: none;
  }

  /* Blattgold-Kante, sobald Inhalt unter das Band läuft. */
  .band::after {
    content: '';
    position: absolute;
    inset: auto 0 0;
    height: 1.5px;
    background: var(--c-gold);
    opacity: 0;
    transition: opacity 180ms;
  }

  .band.scrolled::after {
    opacity: 1;
  }

  .status-area {
    height: var(--safe-top);
  }

  .bar {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 74px;
    padding: 18px 14px 10px var(--gap);
  }

  h1 {
    flex: 1;
    min-width: 0;
    font-size: var(--fs-display);
    overflow-wrap: anywhere;
  }

  h1.long {
    font-size: var(--fs-heading);
  }

  .bar > .icon-button {
    margin-left: -8px;
  }

  .actions {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  /* Knöpfe im Kopf: deckender dunkler Lack mit goldener Kante, damit sie auch auf dem Blattgold klar stehen. */
  .screen :global(.icon-button) {
    flex: none;
    width: var(--tap);
    height: var(--tap);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    background: var(--c-lack-knob);
    border: 1px solid var(--c-lack-line);
    border-radius: 50%;
    color: var(--c-on-lack);
    transition: transform 160ms var(--ease);
  }

  .screen :global(.icon-button:active) {
    transform: scale(0.9);
  }

  .scroll {
    flex: 1;
    min-height: 0;
    overflow-x: hidden;
    overflow-y: auto;
    overscroll-behavior: contain;
    -webkit-overflow-scrolling: touch;
  }

  /* Schließt nahtlos an das Band an: dieselbe Textur, um die Bandhöhe versetzt. Der Streifen darüber
     deckt den Bereich, den iOS beim Überziehen nach unten freilegt. */
  .hero {
    position: relative;
    padding: 4px calc(var(--gap) + var(--safe-right)) 22px calc(var(--gap) + var(--safe-left));
    background: var(--c-lack) url('../../assets/lack/lack.webp') right calc(-1 * var(--band)) / max(100%, 440px) auto
      no-repeat;
    color: var(--c-on-lack);
  }

  .hero.full {
    display: flex;
    flex-direction: column;
    min-height: 100%;
  }

  .hero.full::after {
    display: none;
  }

  .hero::before {
    content: '';
    position: absolute;
    inset: auto 0 100%;
    height: 60vh;
    background: var(--c-lack);
  }

  .hero::after {
    content: '';
    position: absolute;
    inset: auto 0 0;
    height: 2px;
    background: var(--c-gold);
  }

  .content {
    /* Listen laufen über die ganze Breite: Sie heben den Seitenabstand mit --bleed auf. */
    --bleed-left: calc(var(--gap) + var(--safe-left));
    --bleed-right: calc(var(--gap) + var(--safe-right));
    padding: 22px var(--bleed-right) 48px var(--bleed-left);
    display: flex;
    flex-direction: column;
    gap: var(--gap);
  }

  /* Im Hochformat ist die Textur 440 px hoch. Reicht der Kopf tiefer, läuft sie weich in den glatten Lack aus. */
  @media (max-width: 440px) {
    .hero {
      background:
        linear-gradient(transparent 50%, var(--c-lack) 98%) 0 calc(-1 * var(--band)) / 100% 440px no-repeat,
        var(--c-lack) url('../../assets/lack/lack.webp') right calc(-1 * var(--band)) / 440px auto no-repeat;
    }
  }

  @media (max-height: 480px) {
    .bar {
      min-height: 52px;
      padding-top: 4px;
      padding-bottom: 4px;
    }
  }
</style>
