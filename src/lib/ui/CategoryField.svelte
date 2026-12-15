<script lang="ts">
  import { categoryOptions, createCategory } from '../data.svelte';
  import { t } from '../i18n/index.svelte';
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

  const options = $derived(categoryOptions());

  function onchange(event: Event): void {
    const selected = (event.currentTarget as HTMLSelectElement).value;
    if (selected === NEW) {
      adding = true;
      return;
    }
    value = selected === '' ? undefined : selected;
  }

  async function add(): Promise<void> {
    if (name.trim() === '') return;
    const created = await createCategory(name);
    value = created.id;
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
          if (event.key === 'Enter') void add();
        }}
      />
      <Button variant="primary" onclick={() => void add()} disabled={name.trim() === ''}>{t('common.add')}</Button>
      <Button variant="plain" onclick={() => (adding = false)}>{t('common.cancel')}</Button>
    </div>
  {:else}
    <select class="control" {id} value={value ?? ''} {onchange}>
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
