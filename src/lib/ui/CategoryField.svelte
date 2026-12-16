<script lang="ts">
  import { tick } from 'svelte';
  import { categoryOptions, createCategory } from '../data.svelte';
  import { t } from '../i18n/index.svelte';
  import { newId } from '../model/ids';
  import { MAX_LENGTH } from '../model/types';
  import Button from './Button.svelte';
  import Field from './Field.svelte';

  interface Props {
    /** Kennung der Kategorie oder undefined für „ohne Kategorie“. */
    value: string | undefined;
  }

  let { value = $bindable() }: Props = $props();
  const id = $props.id();

  const NEW = '\u0000new';
  let adding = $state(false);
  let name = $state('');

  let select = $state<HTMLSelectElement>();

  const options = $derived(categoryOptions());

  function onchange(event: Event): void {
    const selected = (event.currentTarget as HTMLSelectElement).value;
    if (selected === NEW) {
      adding = true;
      return;
    }
    value = selected === '' ? undefined : selected;
  }

  /** „Abbrechen“ wird gerade angetippt: Das Verlassen des Felds legt dann nichts an. */
  let cancelling = false;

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

  // Das Eingabefeld verschwindet mit dem Fokus; ohne neues Ziel fiele er auf <body>.
  async function addByEnter(): Promise<void> {
    if (name.trim() === '') return;
    add();
    await tick();
    select?.focus();
  }

  function cancel(): void {
    cancelling = false;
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
          if (event.key === 'Enter' && !event.isComposing && event.keyCode !== 229) void addByEnter();
        }}
        onblur={() => {
          // Wer einen Namen tippt und gleich das Formular speichert, meint die neue Kategorie.
          if (!cancelling) add();
        }}
      />
      <Button variant="primary" onclick={add} disabled={name.trim() === ''}>{t('common.add')}</Button>
      <Button variant="plain" onpointerdown={() => (cancelling = true)} onclick={cancel}>{t('common.cancel')}</Button>
    </div>
  {:else}
    <select class="control" bind:this={select} {id} value={value ?? ''} {onchange}>
      {#each options as option (option.value)}
        <option value={option.value}>{option.label}</option>
      {/each}
      <option value={NEW}>{t('common.newCategory')}</option>
    </select>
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
