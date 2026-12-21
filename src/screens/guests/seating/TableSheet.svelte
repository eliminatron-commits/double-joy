<script lang="ts">
  import { untrack } from 'svelte';
  import { store } from '../../../lib/db/store.svelte';
  import { t } from '../../../lib/i18n/index.svelte';
  import { changedFields } from '../../../lib/model/changes';
  import { nextTableOrder } from '../../../lib/model/selectors';
  import { DEFAULT_TABLE_SEATS, MAX_LENGTH } from '../../../lib/model/types';
  import Button from '../../../lib/ui/Button.svelte';
  import Sheet from '../../../lib/ui/Sheet.svelte';
  import Stepper from '../../../lib/ui/Stepper.svelte';
  import TextField from '../../../lib/ui/TextField.svelte';
  import { removeWithUndo } from '../../../lib/ui/toast.svelte';
  import { nextTableNames } from './table-names';

  interface Props {
    /** Kennung des Tisches; ohne Angabe entstehen neue. */
    tableId?: string;
    onclose: () => void;
  }

  let { tableId, onclose }: Props = $props();

  // Stand beim Öffnen: Gespeichert werden nur die Felder, die hier geändert wurden.
  const table = untrack(() => store.get('table', tableId));

  function freeNames(count: number): string[] {
    return nextTableNames(store.list('table').map((entry) => entry.name), count, (n) => t('seating.defaultName', { n }));
  }

  // Ein neuer Tisch bekommt einen Vorschlag, den man nur bestätigen muss.
  let name = $state(table?.name ?? untrack(() => freeNames(1)[0]!));
  let seats = $state(table?.seats ?? DEFAULT_TABLE_SEATS);
  let count = $state(1);

  const names = $derived(freeNames(count));
  const canSave = $derived(count > 1 || name.trim() !== '');

  async function save(): Promise<void> {
    if (!canSave) return;
    if (table) {
      await store.update('table', table.id, changedFields(table, { name: name.trim(), seats }));
    } else {
      const order = nextTableOrder(store.list('table'));
      const wanted = count > 1 ? names : [name.trim()];
      await Promise.all(wanted.map((entry, index) => store.create('table', { name: entry, seats, order: order + index })));
    }
    onclose();
  }

  // Die Gäste des Tisches werden nicht angefasst: Ihr Sitzplatz an einem gelöschten Tisch gilt als „ohne
  // Tisch“, und mit „Rückgängig“ sitzen sie wieder da.
  async function remove(): Promise<void> {
    if (!table) return;
    await removeWithUndo(store.get('table', table.id) ?? table);
    onclose();
  }
</script>

<Sheet
  open
  title={table ? t('seating.editTitle') : t('seating.newTitle')}
  {onclose}
  primaryLabel={t('common.save')}
  onprimary={save}
  primaryDisabled={!canSave}
>
  {#if !table}
    <Stepper label={t('seating.count')} bind:value={count} min={1} max={30} />
  {/if}
  {#if count === 1}
    <TextField
      label={t('seating.name')}
      bind:value={name}
      maxlength={MAX_LENGTH.name}
      required
      autocomplete="off"
      enterkeyhint="done"
      error={canSave ? undefined : t('common.required')}
    />
  {:else}
    <p class="names" role="status">{t('seating.countNames', { first: names[0]!, last: names.at(-1)! })}</p>
  {/if}
  <Stepper label={t('seating.seats')} bind:value={seats} min={1} max={30} />

  {#if table}
    <Button variant="danger" block onclick={() => void remove()}>{t('common.delete')}</Button>
  {/if}
</Sheet>

<style>
  .names {
    color: var(--c-text-muted);
    overflow-wrap: anywhere;
  }
</style>
