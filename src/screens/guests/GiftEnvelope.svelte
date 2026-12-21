<script lang="ts">
  // Roter Umschlag (phong bì) mit goldenem Siegel in Form einer alten Münze. Rein bildlich.
</script>

<svg viewBox="0 0 60 80" aria-hidden="true" focusable="false">
  <rect class="paper" x="1.5" y="1.5" width="57" height="77" rx="5" />
  <path class="line" d="M11 68c0-6 5-9 9.5-7 1-6 8.5-8 12.5-3 4.5-3 10.5 0 10 5 3-.5 6 1.5 6 5" />
  <path class="flap" d="M1.5 17V6.5a5 5 0 0 1 5-5h47a5 5 0 0 1 5 5V17Q30 47 1.5 17Z" />
  <circle class="seal" cx="30" cy="31.5" r="9.5" />
  <rect class="hole" x="26.5" y="28" width="7" height="7" rx="1" />
</svg>

<style>
  svg {
    display: block;
    width: 100%;
    height: auto;
  }

  .paper {
    fill: var(--c-lantern);
    stroke: var(--c-gold);
    stroke-width: 1.5;
  }

  .flap {
    fill: var(--c-accent);
    stroke: var(--c-gold);
    stroke-width: 1.5;
    stroke-linejoin: round;
  }

  .line {
    fill: none;
    stroke: var(--c-gold);
    stroke-width: 1.5;
    stroke-linecap: round;
  }

  .seal {
    fill: var(--c-gilt);
    stroke: var(--c-gold);
    stroke-width: 1.5;
  }

  .hole {
    fill: var(--c-accent);
  }
</style>
