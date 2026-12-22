<script lang="ts">
  // Zwei Dschunken laufen aufeinander zu, dazwischen schwimmen Laternen: zwei Familien, ein Fest.
  import boatA from '../../assets/lack/dschunke-a.webp';
  import boatB from '../../assets/lack/dschunke-b.webp';
  import lantern from '../../assets/lack/laterne.webp';
</script>

<div class="junks">
  <img class="boat a" src={boatA} alt="" />
  <img class="boat b" src={boatB} alt="" />
  <svg viewBox="0 0 360 60" focusable="false">
    <path d="M6 10q15-9 30 0t30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 18-4" />
    <path d="M36 28q14-8 28 0t28 0 28 0 28 0 28 0 28 0 28 0 28 0 28 0 28 0" />
    <path d="M84 45q12-7 24 0t24 0 24 0 24 0 24 0 24 0 24 0 24 0" />
  </svg>
  <img class="lantern one" src={lantern} alt="" />
  <img class="lantern two" src={lantern} alt="" />
  <img class="lantern three" src={lantern} alt="" />
</div>

<style>
  .junks {
    position: relative;
    width: min(100%, 360px);
    aspect-ratio: 360 / 214;
  }

  img,
  svg {
    position: absolute;
  }

  .boat {
    bottom: 21%;
    width: 47%;
  }

  .a {
    left: 0;
  }

  .b {
    right: 0;
    width: 42%;
  }

  svg {
    inset: auto 0 0;
    width: 100%;
    fill: none;
    stroke: var(--c-gold);
    stroke-width: 1.4;
    stroke-linecap: round;
  }

  svg path:nth-child(2) {
    opacity: 0.75;
  }

  svg path:nth-child(3) {
    opacity: 0.45;
  }

  .lantern {
    width: 9%;
    left: 44%;
    bottom: 8%;
  }

  .two {
    width: 6.5%;
    left: 57%;
    bottom: 15%;
  }

  .three {
    width: 6%;
    left: 36%;
    bottom: 1%;
  }
</style>
