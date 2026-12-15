<script lang="ts">
  import { untrack } from 'svelte';
  import { store } from '../../lib/db/store.svelte';
  import { i18n, INTL_LOCALE, t } from '../../lib/i18n/index.svelte';
  import { sortGuests } from '../../lib/model/selectors';
  import { MAX_LENGTH, type Currency } from '../../lib/model/types';
  import AmountField from '../../lib/ui/AmountField.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import { confirmDelete } from '../../lib/ui/confirm';
  import SelectField from '../../lib/ui/SelectField.svelte';
  import Sheet from '../../lib/ui/Sheet.svelte';
  import TextArea from '../../lib/ui/TextArea.svelte';

  interface Props {
    /** Kennung des Geschenks; ohne Angabe entsteht ein neues. */
    giftId?: string;
    onclose: () => void;
  }

  let { giftId, onclose }: Props = $props();

  const gift = untrack(() => store.get('gift', giftId));

  let guestId = $state(gift?.guestId ?? '');
  let amount = $state<number | null>(gift?.amount ?? null);
  let currency = $state<Currency>(gift?.currency ?? 'EUR');
  let note = $state(gift?.note ?? '');

  const options = $derived([
    { value: '', label: t('gifts.chooseGuest') },
    ...sortGuests(store.list('guest'), INTL_LOCALE[i18n.locale]).map((guest) => ({
      value: guest.id,
      label: guest.name,
    })),
  ]);
  const canSave = $derived(guestId !== '' && amount !== null && amount > 0);

  // Das Textfeld kennt kein maxlength; die Grenze gilt hier.
  $effect(() => {
    if (note.length > MAX_LENGTH.note) note = note.slice(0, MAX_LENGTH.note);
  });

  async function save(): Promise<void> {
    if (!canSave || amount === null) return;
    const data = { guestId, amount, currency, note };
    if (gift) await store.update('gift', gift.id, data);
    else await store.create('gift', data);
    onclose();
  }

  async function remove(): Promise<void> {
    if (!gift || !confirmDelete()) return;
    await store.remove(gift.id);
    onclose();
  }
</script>

<Sheet
  open
  title={gift ? t('gifts.editTitle') : t('gifts.newTitle')}
  {onclose}
  primaryLabel={t('common.save')}
  onprimary={() => void save()}
  primaryDisabled={!canSave}
>
  <SelectField label={t('gifts.guest')} {options} bind:value={guestId} />
  <AmountField label={t('common.amount')} bind:amount bind:currency />
  <TextArea label={t('common.note')} bind:value={note} />

  {#if gift}
    <Button variant="danger" block onclick={() => void remove()}>{t('common.delete')}</Button>
  {/if}
</Sheet>
