<script lang="ts">
  import { t } from '../../lib/i18n/index.svelte';

  interface Props {
    /** 1 bis 5. */
    rating: number;
  }

  let { rating }: Props = $props();

</script>

<!-- Fünf gleich kräftige Sterne; die nicht vergebenen sind blass. Die Zahl nennt die Beschriftung. -->
<span class="stars" role="img" aria-label={t('vendors.rating.aria', { n: rating })}>
  <span>{'★'.repeat(rating)}</span><span class="rest">{'★'.repeat(5 - rating)}</span>
</span>

<style>
  .stars {
    color: var(--c-accent);
    letter-spacing: 1px;
    white-space: nowrap;
  }

  .rest {
    color: var(--c-line);
  }
</style>
