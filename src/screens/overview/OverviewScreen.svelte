<script lang="ts">
  import { t } from '../../lib/i18n/index.svelte';
  import EmptyState from '../../lib/ui/EmptyState.svelte';
  import Icon from '../../lib/ui/Icon.svelte';
  import { push } from '../../lib/ui/nav.svelte';
  import Screen from '../../lib/ui/Screen.svelte';
</script>

<Screen title={t('common.tabs.overview')}>
  {#snippet actions()}
    <button class="icon-button" type="button" onclick={() => push('settings')} aria-label={t('settings.open')}>
      <Icon name="settings" />
    </button>
  {/snippet}
  <EmptyState title={t('overview.emptyTitle')} text={t('overview.emptyText')} />
</Screen>
