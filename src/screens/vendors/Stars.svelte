<script lang="ts">
  import { t } from '../../lib/i18n/index.svelte';
  import Icon from '../../lib/ui/Icon.svelte';

  interface Props {
    /** 1 bis 5. */
    rating: number;
    size?: number;
  }

  let { rating, size = 14 }: Props = $props();
</script>

<!-- Die nicht vergebenen Sterne sind nur Umrisse; die Zahl nennt die Beschriftung. Farbe wie der Text ringsum. -->
<span class="stars" role="img" aria-label={t('vendors.rating.aria', { n: rating })}>
  {#each [1, 2, 3, 4, 5] as n (n)}
    <span class:rest={n > rating}><Icon name="star" {size} filled={n <= rating} /></span>
  {/each}
</span>

<style>
  .stars {
    display: inline-flex;
    gap: 1px;
  }

  .stars span {
    display: flex;
  }

  .rest {
    opacity: 0.4;
  }
</style>
