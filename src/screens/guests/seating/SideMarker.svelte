<script lang="ts">
  import type { Side } from '../../../lib/model/types';

  interface Props {
    side: Side;
  }

  let { side }: Props = $props();
</script>

<!-- Farbe und Form je Seite: Die Seite bleibt auch ohne Farbsehen erkennbar. -->
<span class="marker {side}" aria-hidden="true"></span>

<style>
  .marker {
    display: inline-block;
    flex-shrink: 0;
    width: 12px;
    height: 12px;
  }

  .bride {
    border-radius: 50%;
    background: var(--c-accent);
  }

  .groom {
    background: var(--c-ok);
  }

  .both {
    background: var(--c-warn);
    transform: rotate(45deg) scale(0.85);
  }
</style>
