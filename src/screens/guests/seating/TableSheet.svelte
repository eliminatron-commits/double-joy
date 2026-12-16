<script lang="ts">
  import { untrack } from 'svelte';
  import { store } from '../../../lib/db/store.svelte';
  import { t } from '../../../lib/i18n/index.svelte';
  import { changedFields } from '../../../lib/model/changes';
  import { nextTableOrder } from '../../../lib/model/selectors';
  import { DEFAULT_TABLE_SEATS, MAX_LENGTH } from '../../../lib/model/types';
  import Button from '../../../lib/ui/Button.svelte';
  import { confirmDelete } from '../../../lib/ui/confirm';
  import Sheet from '../../../lib/ui/Sheet.svelte';
  import Stepper from '../../../lib/ui/Stepper.svelte';
  import TextField from '../../../lib/ui/TextField.svelte';

  interface Props {
    /** Kennung des Tisches; ohne Angabe entsteht ein neuer. */
    tableId?: string;
    onclose: () => void;
  }

  let { tableId, onclose }: Props = $props();

  // Stand beim Öffnen: Gespeichert werden nur die Felder, die hier geändert wurden.
  const table = untrack(() => store.get('table', tableId));

  // Ein neuer Tisch bekommt einen Vorschlag, den man nur bestätigen muss – nie den Namen eines
  // vorhandenen Tisches (nach dem Löschen eines Tisches wäre „Anzahl + 1“ schon vergeben).
  function suggestName(): string {
    const tables = store.list('table');
    const used = new Set(tables.map((entry) => entry.name));
    let n = tables.length + 1;
    while (used.has(t('seating.defaultName', { n }))) n += 1;
    return t('seating.defaultName', { n });
  }

  let name = $state(table?.name ?? untrack(suggestName));
  let seats = $state(table?.seats ?? DEFAULT_TABLE_SEATS);

  const canSave = $derived(name.trim() !== '');

  async function save(): Promise<void> {
    if (!canSave) return;
    if (table) await store.update('table', table.id, changedFields(table, { name: name.trim(), seats }));
    else await store.create('table', { name: name.trim(), seats, order: nextTableOrder(store.list('table')) });
    onclose();
  }

  // Die Gäste des Tisches werden nicht angefasst: Ihr Sitzplatz an einem gelöschten Tisch gilt als „ohne Tisch“.
  async function remove(): Promise<void> {
    if (!table || !confirmDelete()) return;
    await store.remove(table.id);
    onclose();
  }
</script>

<Sheet
  open
  title={table ? t('seating.editTitle') : t('seating.newTitle')}
  {onclose}
  primaryLabel={t('common.save')}
  onprimary={() => void save()}
  primaryDisabled={!canSave}
>
  <TextField
    label={t('seating.name')}
    bind:value={name}
    maxlength={MAX_LENGTH.name}
    required
    autocomplete="off"
    enterkeyhint="done"
    error={canSave ? undefined : t('common.required')}
  />
  <Stepper label={t('seating.seats')} bind:value={seats} min={1} max={30} />

  {#if table}
    <Button variant="danger" block onclick={() => void remove()}>{t('common.delete')}</Button>
  {/if}
</Sheet>
