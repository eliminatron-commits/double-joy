<script lang="ts">
  import Field from './Field.svelte';
  import Icon from './Icon.svelte';

  interface Option {
    value: string;
    label: string;
  }

  interface Props {
    label: string;
    options: readonly Option[];
    value: string;
    hint?: string;
  }

  let { label, options, value = $bindable(), hint }: Props = $props();
  const id = $props.id();
</script>

<Field {label} for={id} {hint}>
  <div class="select">
    <select class="control" {id} bind:value>
      {#each options as option (option.value)}
        <option value={option.value}>{option.label}</option>
      {/each}
    </select>
    <span class="icon"><Icon name="chevron" size={18} /></span>
  </div>
</Field>
