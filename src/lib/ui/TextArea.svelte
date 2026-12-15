<script lang="ts">
  import { MAX_LENGTH } from '../model/types';
  import Field from './Field.svelte';

  interface Props {
    label: string;
    value: string;
    hint?: string;
    rows?: number;
    maxlength?: number;
  }

  let { label, value = $bindable(), hint, rows = 3, maxlength = MAX_LENGTH.note }: Props = $props();
  const id = $props.id();
</script>

<Field {label} for={id} {hint}>
  <textarea class="control" {id} {rows} {maxlength} bind:value></textarea>
</Field>

<style>
  textarea {
    resize: vertical;
  }
</style>
