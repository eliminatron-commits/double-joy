<script lang="ts">
  import Field from './Field.svelte';

  interface Props {
    label: string;
    value: string;
    hint?: string;
    rows?: number;
  }

  let { label, value = $bindable(), hint, rows = 3 }: Props = $props();
  const id = $props.id();
</script>

<Field {label} for={id} {hint}>
  <textarea class="control" {id} {rows} bind:value></textarea>
</Field>

<style>
  textarea {
    resize: vertical;
  }
</style>
