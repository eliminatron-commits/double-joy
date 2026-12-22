<script lang="ts">
  import far from '../../assets/lack/far.webp';
  import boatA from '../../assets/lack/dschunke-a.webp';
  import boatB from '../../assets/lack/dschunke-b.webp';
  import glint1 from '../../assets/lack/glanz-1.webp';
  import glint2 from '../../assets/lack/glanz-2.webp';
  import lantern from '../../assets/lack/laterne.webp';
  import mid from '../../assets/lack/mid.webp';
  import near from '../../assets/lack/near.webp';
  import sky from '../../assets/lack/sky.webp';
  import water from '../../assets/lack/water.webp';
  import type { Snippet } from 'svelte';
  import { clock } from '../../lib/clock.svelte';
  import { t } from '../../lib/i18n/index.svelte';
  import { formatLunar } from '../../lib/lunar/format';
  import Moon from '../../lib/lunar/Moon.svelte';
  import { push } from '../../lib/ui/nav.svelte';
  import { boatProgress, lanternSpots } from './painting';

  interface Props {
    /** Tage bis zur Hochzeit; undefined ohne Datum, 0 am Tag selbst, negativ danach. */
    days: number | undefined;
    /** Erledigte Aufgaben: Für jede schwimmt eine Laterne. */
    done: number;
    /** Text im Himmel: Namen, Countdown, Datum. */
    children: Snippet;
    /** Zeile auf dem dunklen Wasser am unteren Rand. */
    caption?: Snippet;
  }

  let { days, done, children, caption }: Props = $props();

  const progress = $derived(boatProgress(days));
  const lanterns = $derived(lanternSpots(done));

  // iOS holt die App aus dem Hintergrund zurück, ohne sie neu zu laden: Die Stunde wird dabei neu gelesen.
  let hour = $state(new Date().getHours());
  const night = $derived(hour >= 20 || hour < 6);

  let visible = $state(true);

  /** Außerhalb des Sichtbereichs ruht jede Bewegung. */
  function watch(node: HTMLElement) {
    if (typeof IntersectionObserver !== 'function') return;
    const observer = new IntersectionObserver(([entry]) => (visible = entry?.isIntersecting ?? true));
    observer.observe(node);
    return { destroy: () => observer.disconnect() };
  }
</script>

<svelte:document onvisibilitychange={() => (hour = new Date().getHours())} />

<!--
  Die Startseite als Lackbild der Halong-Bucht. Jeder bewegliche Teil sagt etwas aus: Der Mond zeigt die
  wirkliche Phase, die Dschunken kommen sich mit jedem Tag näher und treffen sich am Hochzeitstag, und
  für jede erledigte Aufgabe schwimmt eine Laterne. Maße in Hundertsteln der Bildbreite (cqw); das Bild
  ist 1320 × 1740 gerechnet, die Wasserlinie liegt bei 1130.
-->
<section class="painting" class:paused={!visible} class:night use:watch>
  <div class="scene">
    <div class="art" aria-hidden="true">
      <img class="layer sky" src={sky} alt="" />
      <div class="stars"></div>
    </div>
    <button type="button" class="moon-button" onclick={() => push('calendar')} aria-label="{t('overview.moon')}: {formatLunar(clock.today, 'short')}">
      <Moon day={clock.today} size="21cqw" glow />
    </button>
    <div class="art" aria-hidden="true">
      <img class="layer far" src={far} alt="" />
      <img class="layer mid" src={mid} alt="" />
      <img class="layer near" src={near} alt="" />
      <img class="layer water" src={water} alt="" />
      <img class="layer glint" src={glint1} alt="" />
      <img class="layer glint second" src={glint2} alt="" />
      <div class="lane left" style:--p={progress}>
        <div class="boat">
          <img src={boatA} alt="" />
          <img class="mirror" src={boatA} alt="" />
        </div>
      </div>
      <div class="lane right" style:--p={progress}>
        <div class="boat">
          <img src={boatB} alt="" />
          <img class="mirror" src={boatB} alt="" />
        </div>
      </div>
      <!-- Nach den Booten: Alle Laternen schwimmen näher am Betrachter, also vor Rumpf und Spiegelung. -->
      {#each lanterns as group, index (index)}
        <div class="drift drift-{index}">
          {#each group as spot (spot.id)}
            <img
              class="lantern"
              src={lantern}
              alt=""
              style:left="{spot.x}cqw"
              style:top="{spot.y}cqw"
              style:width="{spot.size}cqw"
            />
          {/each}
        </div>
      {/each}
      <div class="dusk"></div>
    </div>
    <div class="text">{@render children()}</div>
    {#if caption}<div class="caption">{@render caption()}</div>{/if}
  </div>
</section>

<style>
  .painting {
    position: relative;
    background: var(--c-lack);
    color: var(--c-on-lack);
    container-type: inline-size;
  }

  /* Beim Überziehen nach unten legt iOS den Bereich über dem Bild frei: Er bleibt Lack. */
  .painting::before {
    content: '';
    position: absolute;
    inset: auto 0 100%;
    height: 60vh;
    background: var(--c-lack);
  }

  .scene {
    position: relative;
    height: 131.82cqw;
    /* `clip` statt `hidden`: Sonst wäre die Szene selbst der Scrollbereich, an dem die Tiefe hängt. */
    overflow: clip;
    border-bottom: 2px solid var(--c-gold);
  }

  .art {
    pointer-events: none;
  }

  .layer {
    position: absolute;
    left: 0;
    width: 100%;
    height: auto;
  }

  .sky {
    top: 0;
  }

  .far {
    top: 53.79cqw;
  }

  .mid {
    top: 37.12cqw;
  }

  .near {
    top: 52.27cqw;
  }

  .water {
    top: 85.6cqw;
  }

  .glint {
    top: 86cqw;
    animation: shimmer 5.2s ease-in-out infinite alternate;
  }

  .second {
    animation-delay: -5.2s;
  }

  @keyframes shimmer {
    from {
      opacity: 0.1;
      transform: translateX(-0.5cqw);
    }

    to {
      opacity: 0.95;
      transform: translateX(0.5cqw);
    }
  }

  .moon-button {
    position: absolute;
    top: 21cqw;
    right: 7cqw;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: none;
    line-height: 0;
    animation: moonrise 1.8s var(--ease) both;
  }

  @keyframes moonrise {
    from {
      transform: translateY(16cqw);
      opacity: 0;
    }
  }

  /* Beide Boote starten am Rand (p = 0) und treffen sich in der Mitte (p = 1). */
  .lane {
    position: absolute;
    top: 72.6cqw;
    width: 30cqw;
  }

  .left {
    left: calc(-3cqw + var(--p) * 24.6cqw);
    animation: sail-left 2.6s var(--ease) both;
  }

  .right {
    right: calc(-3cqw + var(--p) * 24.6cqw);
    animation: sail-right 2.6s var(--ease) both;
  }

  @keyframes sail-left {
    from {
      transform: translateX(-24cqw);
    }
  }

  @keyframes sail-right {
    from {
      transform: translateX(24cqw);
    }
  }

  .boat {
    position: relative;
    transform-origin: 50% 88%;
    animation: bob 6.4s ease-in-out infinite alternate;
  }

  .right .boat {
    animation-duration: 7.3s;
    animation-delay: -3s;
  }

  .boat img {
    display: block;
    width: 100%;
    height: auto;
  }

  .right .boat img:not(.mirror) {
    transform: scaleX(-1);
  }

  @keyframes bob {
    from {
      transform: translateY(-0.35cqw) rotate(-0.9deg);
    }

    to {
      transform: translateY(0.35cqw) rotate(0.9deg);
    }
  }

  /* Spiegelung: dasselbe Bild kopfüber. Der gespiegelte Kiel trifft die Unterkante des Rumpfs (353 von 400). */
  .boat .mirror {
    position: absolute;
    left: 0;
    top: 65.8%;
    opacity: 0.4;
    transform: scaleY(-0.72);
    transform-origin: 50% 50%;
    mask-image: linear-gradient(to top, black 5%, transparent 72%);
  }

  .right .boat .mirror {
    transform: scale(-1, -0.72);
  }

  .lantern {
    position: absolute;
    height: auto;
    transform: translate(-50%, -52%);
  }

  .drift {
    position: absolute;
    inset: 0;
    animation: drift 11s ease-in-out infinite alternate;
  }

  .drift-1 {
    animation-duration: 14s;
    animation-delay: -6s;
  }

  .drift-2 {
    animation-duration: 17s;
    animation-delay: -9s;
  }

  @keyframes drift {
    from {
      transform: translate(-0.9cqw, 0.2cqw);
      opacity: 0.88;
    }

    50% {
      opacity: 1;
    }

    to {
      transform: translate(0.9cqw, -0.2cqw);
      opacity: 0.92;
    }
  }

  .dusk {
    position: absolute;
    inset: 0;
    /* Dunkler Rand unten trägt die Beschriftung auf dem Wasser. */
    background: linear-gradient(transparent 84%, var(--c-lack-deep));
  }

  .night .dusk {
    background:
      linear-gradient(transparent 84%, var(--c-lack-deep)),
      linear-gradient(transparent 12%, var(--c-night) 45%);
  }

  .text {
    position: absolute;
    top: 0;
    left: calc(var(--gap) + var(--safe-left));
    right: calc(var(--gap) + var(--safe-right));
    pointer-events: none;
  }

  .text :global(button) {
    pointer-events: auto;
  }

  .caption {
    position: absolute;
    bottom: 12px;
    left: calc(var(--gap) + var(--safe-left));
    right: calc(var(--gap) + var(--safe-right));
    font-size: var(--fs-small);
    text-wrap: balance;
  }

  .paused * {
    animation-play-state: paused;
  }

  /* Tiefe beim Scrollen: Was weiter hinten liegt, sinkt langsamer. Ohne Unterstützung steht das Bild. */
  @media (prefers-reduced-motion: no-preference) {
    @supports (animation-timeline: scroll()) {
      .sky,
      .far,
      .mid {
        animation: sink linear both;
        animation-timeline: scroll(nearest);
        animation-range: 0 131.82cqw;
      }

      .sky {
        --sink: 24cqw;
      }

      .far {
        --sink: 16cqw;
      }

      .mid {
        --sink: 7cqw;
      }
    }
  }

  @keyframes sink {
    to {
      transform: translateY(var(--sink));
    }
  }

  /* Querformat: Der obere Himmel entfällt, damit Wasser und Boote sichtbar bleiben. */
  @media (orientation: landscape) and (max-height: 560px) {
    .painting {
      max-height: 92vh;
      overflow: hidden;
    }
  }
</style>
