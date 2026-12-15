<script lang="ts">
  import { t } from '../../lib/i18n/index.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { MAX_LENGTH, type BudgetItemRecord, type Currency } from '../../lib/model/types';
  import AmountField from '../../lib/ui/AmountField.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import CategoryField from '../../lib/ui/CategoryField.svelte';
  import { confirmDelete } from '../../lib/ui/confirm';
  import Sheet from '../../lib/ui/Sheet.svelte';
  import Field from '../../lib/ui/Field.svelte';
  import TextField from '../../lib/ui/TextField.svelte';

  interface Props {
    /** Ohne Posten legt das Blatt einen neuen an. */
    item?: BudgetItemRecord;
    onclose: () => void;
  }

  let { item, onclose }: Props = $props();

  // svelte-ignore state_referenced_locally
  let title = $state(item?.title ?? '');
  // svelte-ignore state_referenced_locally
  let plan = $state<number | null>(item?.plan ?? null);
  // svelte-ignore state_referenced_locally
  let currency = $state<Currency>(item?.currency ?? 'EUR');
  // svelte-ignore state_referenced_locally
  let categoryId = $state<string | undefined>(item?.categoryId);
  // svelte-ignore state_referenced_locally
  let note = $state(item?.note ?? '');
  let saving = false;
  const noteId = $props.id();

  const valid = $derived(title.trim() !== '' && plan !== null);

  async function save(): Promise<void> {
    if (saving || !valid || plan === null) return;
    saving = true;
    try {
      const data = {
        title: title.trim(),
        plan,
        currency,
        categoryId,
        note,
      };
      if (item) await store.update('budgetItem', item.id, data);
      else await store.create('budgetItem', data);
      onclose();
    } finally {
      saving = false;
    }
  }

  async function remove(): Promise<void> {
    if (!item || !confirmDelete()) return;
    // Zahlungen bleiben bestehen, zählen aber ohne Posten nirgends.
    await store.remove(item.id);
    onclose();
  }
</script>

<Sheet
  open
  title={item ? t('budget.item.editTitle') : t('budget.item.newTitle')}
  {onclose}
  primaryLabel={t('common.save')}
  onprimary={() => void save()}
  primaryDisabled={!valid}
>
  <TextField label={t('common.title')} bind:value={title} maxlength={MAX_LENGTH.title} />
  <AmountField label={t('budget.item.plan')} bind:amount={plan} bind:currency />
  <CategoryField bind:value={categoryId} />
  <!-- Eigenes Feld statt TextArea, damit der Browser die Länge begrenzt, statt Text beim Speichern zu kappen. -->
  <Field label={t('common.note')} for={noteId}>
    <textarea class="control" id={noteId} rows="3" maxlength={MAX_LENGTH.note} bind:value={note}></textarea>
  </Field>
  {#if item}
    <Button variant="danger" block onclick={() => void remove()}>{t('common.delete')}</Button>
  {/if}
</Sheet>

<style>
  textarea {
    resize: vertical;
  }
</style>
