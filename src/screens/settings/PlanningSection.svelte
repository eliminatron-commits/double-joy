<script lang="ts">
  // Kategorien und Vorlage. Die Vorlage lässt sich jederzeit erneut laden: Feste Kennungen verhindern Doppelte.
  import { categories } from '../../lib/data.svelte';
  import { t, tn } from '../../lib/i18n/index.svelte';
  import { applyTemplate } from '../../lib/template/apply';
  import CategoryMark from '../../lib/ui/CategoryMark.svelte';
  import List from '../../lib/ui/List.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';
  import { push } from '../../lib/ui/nav.svelte';
  import Medal from './Medal.svelte';

  let message = $state<string>();
  let busy = false;

  async function load(): Promise<void> {
    if (busy) return;
    busy = true;
    try {
      const created = await applyTemplate();
      message = created > 0 ? tn('settings.template.created', created) : t('settings.template.nothing');
    } finally {
      busy = false;
    }
  }
</script>

<section class="group">
  <List heading={t('settings.planning')} large>
    <ListRow title={t('settings.categories.manage')} onclick={() => push('categories')}>
      {#snippet leading()}<Medal icon="edit" />{/snippet}
      {#snippet trailing()}
        <!-- Vorschau: die ersten Kategorien in ihren Farben. -->
        <span class="marks">
          {#each categories().slice(0, 3) as category (category.id)}
            <span class="mark"><CategoryMark {category} size={28} /></span>
          {/each}
        </span>
      {/snippet}
    </ListRow>
    <ListRow title={t('settings.template.load')} onclick={() => void load()} chevron={false}>
      {#snippet leading()}<Medal icon="wand" />{/snippet}
    </ListRow>
  </List>
  {#if message}<p class="note result" role="status">{message}</p>{/if}
  <p class="note">{t('settings.template.hint')}</p>
</section>

<style>
  .group {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .marks {
    display: flex;
  }

  .mark {
    display: flex;
    border-radius: 50%;
    box-shadow: 0 0 0 2px var(--c-surface);
  }

  .mark + .mark {
    margin-left: -6px;
  }

  .note {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
  }

  .result {
    font-weight: 600;
    color: var(--c-text);
  }
</style>
