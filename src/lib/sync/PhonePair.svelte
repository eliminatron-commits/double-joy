<script lang="ts">
  // Das Bild des Abgleichs: zwei iPhones und die goldene Schnur dazwischen. Rein bildlich – das Wort
  // zum Zustand steht immer daneben (SyncStatus).
  import Icon from '../ui/Icon.svelte';
  import type { SyncStatus } from './engine.svelte';

  interface Props {
    status: SyncStatus;
    /** Als eigene Lackbahn, z. B. oben in einem Sheet; sonst liegt das Bild schon auf Lack. */
    panel?: boolean;
  }

  let { status, panel = false }: Props = $props();

  const LINK = {
    off: 'off',
    unpaired: 'loose',
    current: 'joined',
    pending: 'waiting',
    offline: 'broken',
    needsUpdate: 'held',
    moved: 'held',
    stopped: 'held',
  } as const satisfies Record<SyncStatus, string>;

  const link = $derived(LINK[status]);
  const HALVES = ['M80 46C110 46 140 74 177 76', 'M274 46C244 46 214 74 177 76'];
</script>

{#snippet phone(x: number, side: 'here' | 'there')}
  <g class="phone {side}" transform="translate({x} 8)">
    <rect class="case" width="66" height="132" rx="15" />
    <g class="scene">
      <rect class="sky" x="4" y="4" width="58" height="124" rx="11" />
      <circle class="moon" cx="43" cy="36" r="9" />
      <path class="sea" d="M4 82h58v35a11 11 0 0 1-11 11H15a11 11 0 0 1-11-11Z" />
      <path class="ripple" d="M14 93h24M28 102h22M17 111h16" />
      <!-- Die Boote fahren aufeinander zu. -->
      <g class="boat" transform={side === 'here' ? 'translate(15 53) scale(1.5)' : 'translate(51 53) scale(-1.5 1.5)'}>
        <Icon name="overview" />
      </g>
    </g>
    <rect class="island" x="24" y="9" width="18" height="5" rx="2.5" />
  </g>
{/snippet}

<div class="pair" class:panel data-link={link} aria-hidden="true">
  <svg viewBox="0 0 354 148" focusable="false">
    {#each HALVES as half (half)}
      <path class="line" d={half} />
      <path class="beads" d={half} />
    {/each}
    {@render phone(14, 'here')}
    {@render phone(274, 'there')}
    <circle class="knot" cx="80" cy="46" r="3.5" />
    <circle class="knot" cx="274" cy="46" r="3.5" />
    <g class="lantern" transform="translate(160.7 74) scale(1.25)">
      <path class="body" d="M9 5h8c4 2.5 6.5 6 6.5 10s-2.5 7.5-6.5 10H9c-4-2.5-6.5-6-6.5-10S5 7.5 9 5Z" />
      <path class="ribs" d="M9.5 5c-2.7 6-2.7 14 0 20M16.5 5c2.7 6 2.7 14 0 20" />
      <path d="M9 5h8M9 25h8M13 25v7M13 5V2" />
    </g>
    <g class="sign">
      <circle cx="177" cy="78" r="20" />
      {#if link === 'held'}
        <path d="M171.5 70.5v15M182.5 70.5v15" />
      {:else}
        <g transform="translate(165 66)"><Icon name="offline" /></g>
      {/if}
    </g>
  </svg>
</div>

<style>
  .panel {
    margin: -20px calc(-1 * var(--bleed-right, 0px)) 4px calc(-1 * var(--bleed-left, 0px));
    padding: 20px var(--bleed-right, 0px) 18px var(--bleed-left, 0px);
    background: var(--c-lack);
    border-bottom: 1.5px solid var(--c-gold);
  }

  .pair > svg {
    display: block;
    width: 100%;
    max-width: 440px;
    margin-inline: auto;
    height: auto;
    fill: none;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .case {
    fill: var(--c-lack-deep);
    stroke: var(--c-gilt);
    stroke-width: 1.8;
  }

  .scene {
    transition: opacity 400ms var(--ease);
  }

  .sky {
    fill: var(--c-lantern);
  }

  .moon {
    fill: var(--c-gilt);
  }

  .sea {
    fill: var(--c-lack);
  }

  .ripple {
    stroke: var(--c-gold);
    stroke-width: 1.5;
  }

  .boat {
    color: var(--c-gilt);
  }

  .boat :global(svg) {
    fill: var(--c-lack-deep);
    stroke-width: 1;
  }

  .island {
    fill: var(--c-lack-deep);
  }

  .line,
  .beads,
  .lantern,
  .sign {
    transition:
      stroke-dashoffset 400ms var(--ease),
      opacity 300ms var(--ease);
  }

  /* Jede Hälfte ist 102 Einheiten lang; der Versatz lässt sie vor der Mitte enden. */
  .line {
    stroke: var(--c-gilt);
    stroke-width: 2.4;
    stroke-dasharray: 104 104;
    stroke-dashoffset: 0;
  }

  /* Perlen auf der Schnur: Es ist noch etwas unterwegs. */
  .beads {
    stroke: var(--c-gilt);
    stroke-width: 6;
    stroke-dasharray: 0 13;
    opacity: 0;
  }

  .knot {
    fill: var(--c-gilt);
  }

  .lantern {
    stroke: var(--c-gilt);
    stroke-width: 1.4;
  }

  .body {
    fill: var(--c-lack-deep);
    transition: fill 400ms var(--ease);
  }

  .ribs {
    opacity: 0.5;
  }

  .sign {
    opacity: 0;
    stroke: var(--c-gilt);
    stroke-width: 2.6;
    color: var(--c-gilt);
  }

  .sign circle {
    fill: var(--c-lack-deep);
    stroke-width: 1.6;
  }

  /* Verbunden: Die Laterne in der Mitte brennt. */
  [data-link='joined'] .body {
    fill: var(--c-lantern);
  }

  [data-link='joined'] .lantern {
    filter: drop-shadow(0 0 7px var(--c-lantern-glow));
  }

  [data-link='waiting'] .line {
    opacity: 0.45;
  }

  [data-link='waiting'] .beads {
    opacity: 1;
  }

  /* Offline: Die Schnur reicht von beiden Seiten nicht bis zur Mitte. */
  [data-link='broken'] .line {
    stroke-dashoffset: 54;
  }

  [data-link='broken'] .there .scene {
    opacity: 0.35;
  }

  [data-link='held'] .line {
    opacity: 0.45;
  }

  [data-link='broken'] .lantern,
  [data-link='held'] .lantern {
    opacity: 0;
  }

  [data-link='broken'] .sign,
  [data-link='held'] .sign {
    opacity: 1;
  }

  /* Noch nicht gekoppelt: lose Enden, das zweite iPhone ist nur ein Umriss. */
  [data-link='loose'] .line,
  [data-link='off'] .line {
    stroke-dashoffset: 88;
  }

  [data-link='loose'] .there .case,
  [data-link='off'] .there .case {
    stroke-dasharray: 5 5;
  }

  [data-link='loose'] .there .scene,
  [data-link='off'] .there .scene {
    opacity: 0;
  }

  [data-link='off'] .here .scene {
    opacity: 0.35;
  }

  [data-link='loose'] .lantern,
  [data-link='off'] .lantern {
    opacity: 0.4;
    stroke-dasharray: 2 3;
  }
</style>
