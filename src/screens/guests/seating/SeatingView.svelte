<script lang="ts">
  import { t } from '../../../lib/i18n/index.svelte';
  import EmptyState from '../../../lib/ui/EmptyState.svelte';
</script>

<!-- Der Tischplan entsteht in Phase 5; bis dahin steht hier ein Leerzustand. -->
<EmptyState title={t('seating.emptyTitle')} text={t('seating.emptyText')} />
