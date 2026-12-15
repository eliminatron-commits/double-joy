<script lang="ts">
  import { t } from '../../lib/i18n/index.svelte';
  import EmptyState from '../../lib/ui/EmptyState.svelte';
  import Screen from '../../lib/ui/Screen.svelte';
</script>

<Screen title={t('common.tabs.vendors')}>
  <EmptyState title={t('vendors.emptyTitle')} text={t('vendors.emptyText')} />
</Screen>
