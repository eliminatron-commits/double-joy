<script lang="ts">
  // Die Anreise als Bogen von Deutschland nach Vietnam.
  import boat from '../../assets/lack/dschunke-b.webp';
  import { t } from '../../lib/i18n/index.svelte';
</script>

<div class="route">
  <img src={boat} alt="" />
  <svg viewBox="0 0 360 190" focusable="false">
    <path class="line" d="M42 138C84 34 214 8 292 84" />
    <circle class="dot" cx="42" cy="138" r="6" />
    <circle class="halo" cx="42" cy="138" r="13" />
    <g transform="translate(163 47) rotate(37) scale(1.9) translate(-12 -12)">
      <path
        class="plane"
        d="m10.2 13.8-6.9-2 1.6-1.6 7 .5 4.4-4.4c1.2-1.2 2.8-1.8 4-1.7.1 1.2-.5 2.8-1.7 4l-4.4 4.4.5 7-1.6 1.6-2.9-7.8Z"
      />
    </g>
    <text x="42" y="174" text-anchor="middle">{t('travel.routeFrom')}</text>
    <text x="288" y="174" text-anchor="middle">{t('travel.routeTo')}</text>
  </svg>
</div>

<style>
  .route {
    position: relative;
    width: min(100%, 372px);
    aspect-ratio: 360 / 190;
  }

  img {
    position: absolute;
    right: 3%;
    bottom: 17%;
    width: 34%;
  }

  svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
    fill: none;
  }

  .line {
    stroke: var(--c-gold);
    stroke-width: 2;
    stroke-linecap: round;
    stroke-dasharray: 1 7;
  }

  .dot {
    fill: var(--c-gilt);
  }

  .halo {
    stroke: var(--c-lack-line);
    stroke-width: 1.5;
  }

  .plane {
    fill: var(--c-gilt);
    stroke: var(--c-lack);
    stroke-width: 0.6;
  }

  text {
    fill: var(--c-on-lack);
    font-size: 15px;
  }
</style>
