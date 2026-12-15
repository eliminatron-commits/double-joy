<script lang="ts">
  import { t } from '../../lib/i18n/index.svelte';

  interface Props {
    /** 1 bis 5. */
    rating: number;
  }

  let { rating }: Props = $props();

  const text = $derived('★'.repeat(rating) + '☆'.repeat(5 - rating));
</script>

<span class="stars" role="img" aria-label={t('vendors.rating.aria', { n: rating })}>{text}</span>

<style>
  .stars {
    color: var(--c-accent);
    letter-spacing: 1px;
    white-space: nowrap;
  }
</style>
