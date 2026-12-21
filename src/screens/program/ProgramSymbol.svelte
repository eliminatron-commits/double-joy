<script lang="ts">
  import { SYMBOLS, type SymbolName } from './symbols';

  interface Props {
    name: SymbolName;
    size?: number;
  }

  let { name, size = 26 }: Props = $props();
</script>

<svg
  width={size}
  height={size}
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="1.6"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
  focusable="false"
>
  <path d={SYMBOLS[name]} />
</svg>
