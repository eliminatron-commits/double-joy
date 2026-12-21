<script lang="ts">
  import { getContext, onDestroy } from 'svelte';
  import { categoryOptions, createCategory } from '../data.svelte';
  import { t } from '../i18n/index.svelte';
  import { newId } from '../model/ids';
  import { MAX_LENGTH } from '../model/types';
  import Button from './Button.svelte';
  import Field from './Field.svelte';
  import Icon from './Icon.svelte';
  import { SHEET, type SheetContext } from './sheet-context';

  interface Props {
    /** Kennung der Kategorie oder undefined für „ohne Kategorie“. */
    value: string | undefined;
  }

  let { value = $bindable() }: Props = $props();
  const id = $props.id();

  const NEW = '\u0000new';
  let adding = $state(false);
  let name = $state('');

  const options = $derived(categoryOptions());

  function onchange(event: Event): void {
    const selected = (event.currentTarget as HTMLSelectElement).value;
    if (selected === NEW) {
      adding = true;
      return;
    }
    value = selected === '' ? undefined : selected;
  }

  function add(): void {
    const entered = name.trim();
    if (entered === '') return;
    // Die Kennung steht vorab fest: Der Wert gilt sofort – auch wenn direkt danach gespeichert
    // wird – und ein zweites Enter findet ein leeres Feld vor.
    const created = newId();
    value = created;
    name = '';
    adding = false;
    void createCategory(entered, created);
  }

  // Wer einen Namen tippt und gleich das Formular speichert, meint die neue Kategorie: Sie entsteht
  // mit dem Speichern. Das bloße Verlassen des Felds legt nichts an – sonst bliebe sie zurück, wenn
  // das Formular danach abgebrochen oder der Eintrag gelöscht wird.
  const sheet = getContext<SheetContext | undefined>(SHEET);
  onDestroy(sheet?.beforePrimary(add) ?? (() => undefined));

  function cancel(): void {
    name = '';
    adding = false;
  }
</script>

<Field label={t('common.category')} for={id}>
  {#if adding}
    <div class="row">
      <!-- svelte-ignore a11y_autofocus -->
      <input
        class="control"
        {id}
        type="text"
        bind:value={name}
        maxlength={MAX_LENGTH.name}
        placeholder={t('common.newCategory')}
        enterkeyhint="done"
        autofocus
        onkeydown={(event) => {
          if (event.key === 'Enter' && !event.isComposing && event.keyCode !== 229) add();
        }}
      />
      <Button variant="primary" onclick={add} disabled={name.trim() === ''}>{t('common.add')}</Button>
      <Button variant="plain" onclick={cancel}>{t('common.cancel')}</Button>
    </div>
  {:else}
    <div class="select">
      <select class="control" {id} value={value ?? ''} {onchange}>
        {#each options as option (option.value)}
          <option value={option.value}>{option.label}</option>
        {/each}
        <option value={NEW}>{t('common.newCategory')}</option>
      </select>
      <span class="icon"><Icon name="chevron" size={18} /></span>
    </div>
  {/if}
</Field>

<style>
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  input {
    flex: 1 1 160px;
    min-width: 0;
  }
</style>
