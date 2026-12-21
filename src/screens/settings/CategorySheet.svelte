<script lang="ts">
  import { untrack } from 'svelte';
  import { categoryName, createCategory } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { t } from '../../lib/i18n/index.svelte';
  import { MAX_LENGTH, type CategoryRecord } from '../../lib/model/types';
  import Button from '../../lib/ui/Button.svelte';
  import CategoryMark from '../../lib/ui/CategoryMark.svelte';
  import Sheet from '../../lib/ui/Sheet.svelte';
  import TextField from '../../lib/ui/TextField.svelte';
  import { removeWithUndo } from '../../lib/ui/toast.svelte';

  interface Props {
    /** Die Kategorie; ohne Angabe entsteht eine neue. */
    category?: CategoryRecord;
    onclose: () => void;
  }

  let { category, onclose }: Props = $props();

  let name = $state(untrack(() => (category ? categoryName(category) : '')));
  const canSave = $derived(name.trim() !== '');

  async function save(): Promise<void> {
    if (!canSave) return;
    const entered = name.trim();
    if (!category) await createCategory(entered);
    else {
      // Vorlagen-Namen bleiben leer, damit jedes Gerät sie in seiner Sprache zeigt.
      const unchanged = category.tpl && entered === categoryName({ ...category, name: '' }).trim();
      const next = unchanged ? '' : entered.normalize('NFC');
      // Ohne Änderung nichts schreiben: Ein neuer Zeitstempel könnte eine noch unterwegs befindliche Umbenennung des Partners überschreiben.
      if (next !== category.name) await store.update('category', category.id, { name: next });
    }
    onclose();
  }

  async function remove(): Promise<void> {
    if (!category) return;
    // Nur die Kategorie: Einträge behalten den Verweis und gehören nach „Rückgängig“ wieder dazu.
    await removeWithUndo(store.get('category', category.id) ?? category);
    onclose();
  }
</script>

<Sheet
  open
  title={category ? t('settings.categories.editTitle') : t('settings.categories.newTitle')}
  {onclose}
  primaryLabel={t('common.save')}
  onprimary={save}
  primaryDisabled={!canSave}
>
  {#if category}<div class="mark"><CategoryMark {category} size={72} /></div>{/if}
  <TextField label={t('common.name')} bind:value={name} maxlength={MAX_LENGTH.name} enterkeyhint="done" />
  {#if category}
    <p class="hint">{t('settings.categories.deleteHint')}</p>
    <Button variant="danger" block onclick={() => void remove()}>{t('common.delete')}</Button>
  {/if}
</Sheet>

<style>
  .mark {
    display: flex;
    justify-content: center;
  }

  .hint {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
  }
</style>
