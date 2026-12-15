<script lang="ts">
  import Sheet from '../../../src/lib/ui/Sheet.svelte';

  let open = $state(false);
  let saved = $state(0);
</script>

<button type="button" onclick={() => (open = true)}>Öffnen</button>
<Sheet
  {open}
  title="Titel"
  onclose={() => (open = false)}
  primaryLabel="Speichern"
  onprimary={() => {
    saved += 1;
    open = false;
  }}
>
  <p>Inhalt</p>
</Sheet>
<output data-testid="saved">{saved}</output>
