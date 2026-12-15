<script lang="ts">
  import { t } from '../../lib/i18n/index.svelte';
  import List from '../../lib/ui/List.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';
  import { push } from '../../lib/ui/nav.svelte';
</script>

<section class="group">
  <h2>{t('settings.categories.heading')}</h2>
  <List>
    <ListRow title={t('settings.categories.manage')} onclick={() => push('categories')} />
  </List>
</section>

<style>
  .group {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  h2 {
    font-size: var(--fs-small);
    font-weight: 600;
    color: var(--c-text-muted);
    padding: 0 6px;
  }
</style>
