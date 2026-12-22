<script lang="ts">
  import { paperSymbol } from './symbols';

  interface Props {
    paper: string | undefined;
    size?: number;
  }

  let { paper, size = 40 }: Props = $props();
</script>

<span class="mark" style:--size="{size}px" aria-hidden="true">
  <svg width={size * 0.6} height={size * 0.6} viewBox="0 0 24 24" focusable="false"><path d={paperSymbol(paper)} /></svg>
</span>

<style>
  .mark {
    flex: none;
    display: grid;
    place-items: center;
    width: var(--size);
    height: var(--size);
    border-radius: 50%;
    background: var(--c-accent-soft);
    color: var(--c-accent);
  }

  svg {
    fill: none;
    stroke: currentColor;
    stroke-width: 1.4;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
</style>
