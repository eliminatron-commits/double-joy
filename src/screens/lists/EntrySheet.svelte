<script lang="ts">
  import { untrack } from 'svelte';
  import { listItemTitle } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { t } from '../../lib/i18n/index.svelte';
  import { changedFields } from '../../lib/model/changes';
  import { itemsOf } from '../../lib/model/lists';
  import { MAX_LENGTH, type ListItemRecord } from '../../lib/model/types';
  import Button from '../../lib/ui/Button.svelte';
  import Icon from '../../lib/ui/Icon.svelte';
  import Sheet from '../../lib/ui/Sheet.svelte';
  import TextField from '../../lib/ui/TextField.svelte';
  import { removeWithUndo } from '../../lib/ui/toast.svelte';
  import { moveItem, peersOf } from './order';

  interface Props {
    item: ListItemRecord;
    onclose: () => void;
  }

  let { item: opened, onclose }: Props = $props();

  // Das Formular arbeitet auf einer Kopie, die beim Öffnen entsteht; der Platz ändert sich sofort.
  const item = untrack(() => opened);
  const list = untrack(() => store.get('list', item.listId));

  let title = $state(listItemTitle(item, list));

  const canSave = $derived(title.trim() !== '');
  const items = $derived(itemsOf(item.listId, store.list('listItem'), store.list('list')));
  const peers = $derived(peersOf(items, item.id));
  const index = $derived(peers.findIndex((entry) => entry.id === item.id));

  function titleToSave(): string {
    const entered = title.trim();
    // Vorlagen-Texte bleiben leer, damit jedes Gerät sie in seiner Sprache zeigt.
    if (item.tpl && entered === listItemTitle({ ...item, title: '' }, list)) return '';
    return entered;
  }

  async function save(): Promise<void> {
    await store.update('listItem', item.id, changedFields(item, { title: titleToSave() }));
    onclose();
  }

  async function move(delta: 1 | -1): Promise<void> {
    await Promise.all(moveItem(items, item.id, delta).map(({ id, order }) => store.update('listItem', id, { order })));
  }

  async function remove(): Promise<void> {
    // Der aktuelle Stand, nicht die Kopie vom Öffnen: „Rückgängig“ holt auch den neuen Platz zurück.
    const current = store.get('listItem', item.id);
    if (current) await removeWithUndo(current);
    onclose();
  }
</script>

<Sheet
  open
  title={t('lists.editItem')}
  {onclose}
  primaryLabel={t('common.save')}
  onprimary={save}
  primaryDisabled={!canSave}
>
  <TextField
    label={t('lists.itemTitle')}
    bind:value={title}
    maxlength={MAX_LENGTH.title}
    enterkeyhint="done"
    autocomplete="off"
  />

  {#if peers.length > 1 && index >= 0}
    <div class="move">
      <p aria-live="polite">{t('lists.position', { n: index + 1, total: peers.length })}</p>
      <div class="buttons">
        <Button disabled={index === 0} onclick={() => void move(-1)}>
          <span class="up"><Icon name="down" size={20} /></span>{t('lists.moveUp')}
        </Button>
        <Button disabled={index === peers.length - 1} onclick={() => void move(1)}>
          <Icon name="down" size={20} />{t('lists.moveDown')}
        </Button>
      </div>
    </div>
  {/if}

  <Button variant="danger" block onclick={() => void remove()}>{t('common.delete')}</Button>
</Sheet>

<style>
  .move {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .move p {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
  }

  .buttons {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
  }

  .up {
    display: flex;
    transform: rotate(180deg);
  }
</style>
