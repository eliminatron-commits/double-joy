<script lang="ts">
  import { t } from '../../lib/i18n/index.svelte';
  import EmptyState from '../../lib/ui/EmptyState.svelte';
  import Screen from '../../lib/ui/Screen.svelte';
</script>

<Screen title={t('common.tabs.guests')}>
  <EmptyState title={t('guests.emptyTitle')} text={t('guests.emptyText')} />
</Screen>
