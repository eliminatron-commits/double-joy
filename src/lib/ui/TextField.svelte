<script lang="ts">
  import type { HTMLInputAttributes } from 'svelte/elements';
  import Field from './Field.svelte';

  interface Props extends Omit<HTMLInputAttributes, 'value'> {
    label: string;
    value: string;
    hint?: string;
    error?: string;
  }

  let { label, value = $bindable(), hint, error, type = 'text', ...rest }: Props = $props();
  const id = $props.id();
</script>

<Field {label} for={id} {hint} {error}>
  <input class="control" {id} {type} bind:value aria-invalid={error ? 'true' : undefined} {...rest} />
</Field>
