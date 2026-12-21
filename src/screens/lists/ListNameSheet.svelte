<script lang="ts">
  import { untrack } from 'svelte';
  import { listName } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { t } from '../../lib/i18n/index.svelte';
  import { changedFields } from '../../lib/model/changes';
  import { nextOrder } from '../../lib/model/lists';
  import { MAX_LENGTH } from '../../lib/model/types';
  import Sheet from '../../lib/ui/Sheet.svelte';
  import TextField from '../../lib/ui/TextField.svelte';

  interface Props {
    /** Kennung der Liste; ohne Angabe entsteht eine neue. */
    listId?: string;
    /** Meldet die Kennung einer neu angelegten Liste. */
    oncreated?: (id: string) => void;
    onclose: () => void;
  }

  let { listId, oncreated, onclose }: Props = $props();

  // Das Formular arbeitet auf einer Kopie, die beim Öffnen entsteht.
  const list = untrack(() => store.get('list', listId));

  let name = $state(list ? listName(list) : '');

  const canSave = $derived(name.trim() !== '');

  function nameToSave(): string {
    const entered = name.trim();
    // Vorlagen-Namen bleiben leer, damit jedes Gerät sie in seiner Sprache zeigt.
    if (list?.tpl && entered === listName({ ...list, name: '' })) return '';
    return entered;
  }

  async function save(): Promise<void> {
    if (list) {
      await store.update('list', list.id, changedFields(list, { name: nameToSave() }));
      onclose();
      return;
    }
    const created = await store.create('list', { name: nameToSave(), order: nextOrder(store.list('list')) });
    onclose();
    oncreated?.(created.id);
  }
</script>

<Sheet
  open
  title={list ? t('lists.renameTitle') : t('lists.add')}
  {onclose}
  primaryLabel={t('common.save')}
  onprimary={save}
  primaryDisabled={!canSave}
>
  <TextField label={t('lists.name')} bind:value={name} maxlength={MAX_LENGTH.name} enterkeyhint="done" autocomplete="off" />
</Sheet>
