<script lang="ts">
  import { untrack } from 'svelte';
  import { store } from '../../lib/db/store.svelte';
  import { formatMoney, formatWholeMoney } from '../../lib/i18n/format';
  import { t } from '../../lib/i18n/index.svelte';
  import { changedFields } from '../../lib/model/changes';
  import type { Currency, GiftRecord } from '../../lib/model/types';
  import AmountField from '../../lib/ui/AmountField.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import Sheet from '../../lib/ui/Sheet.svelte';
  import TextArea from '../../lib/ui/TextArea.svelte';
  import { removeWithUndo } from '../../lib/ui/toast.svelte';
  import { USUAL_AMOUNTS, type Amount } from './gift-logic';
  import GiftGuestPicker from './GiftGuestPicker.svelte';

  interface Props {
    /** Kennung des Geschenks; ohne Angabe entsteht ein neues. */
    giftId?: string;
    /** Schon gewählter Gast eines neuen Geschenks. */
    forGuest?: string;
    onclose: () => void;
  }

  let { giftId, forGuest, onclose }: Props = $props();

  const gift = untrack(() => store.get('gift', giftId));

  // Beim Zählen kommt meist dieselbe Währung wieder: Ein neues Formular beginnt mit der zuletzt benutzten.
  const latest = untrack(() =>
    store.list('gift').reduce<GiftRecord | undefined>(
      (newest, entry) => (newest && newest.updatedAt >= entry.updatedAt ? newest : entry),
      undefined,
    ),
  );

  let guestId = $state(gift?.guestId ?? untrack(() => forGuest) ?? '');
  let amount = $state<number | null>(gift?.amount ?? null);
  let currency = $state<Currency>(gift?.currency ?? latest?.currency ?? 'EUR');
  let note = $state(gift?.note ?? '');
  // AmountField liest den Betrag nur beim Einbinden: Setzt ihn das Formular, wird das Feld neu eingebunden.
  let fieldKey = $state(0);

  let saved = $state('');
  let saveFailed = $state(false);
  /** In diesem Formular wurde schon ein Umschlag gespeichert: „Abbrechen“ wäre dann irreführend. */
  let counting = $state(false);
  let top = $state<HTMLElement>();

  // Der Gast kann inzwischen auf dem anderen Gerät gelöscht sein: Sein Geschenk zählte nirgends.
  const canSave = $derived(store.get('guest', guestId) !== undefined && amount !== null && amount > 0);

  function choose(usual: Amount): void {
    ({ amount, currency } = usual);
    fieldKey += 1;
  }

  async function save(): Promise<void> {
    if (!canSave || amount === null) return;
    const data = { guestId, amount, currency, note };
    if (gift) await store.update('gift', gift.id, changedFields(gift, data));
    else await store.create('gift', data);
    onclose();
  }

  /** Zählen nach der Feier: Ein Umschlag nach dem anderen, die Währung bleibt stehen. */
  async function saveAndNext(): Promise<void> {
    if (!canSave || amount === null) return;
    const entry = { guestId, amount, currency, note };
    const name = store.get('guest', guestId)?.name ?? '';
    // Zuerst leeren: Ein zweites Tippen während des Speicherns legt keinen Doppelgänger an. Auch die
    // Statuszeile, damit zwei gleiche Umschläge hintereinander beide angesagt werden.
    saved = '';
    saveFailed = false;
    guestId = '';
    amount = null;
    note = '';
    fieldKey += 1;
    top?.closest('[data-scroll]')?.scrollTo?.({ top: 0 });
    try {
      await store.create('gift', entry);
      counting = true;
      saved = t('gifts.saved', { name, amount: formatMoney(entry.amount, entry.currency) });
    } catch {
      // Die Eingabe nicht verlieren, wenn das Speichern scheitert.
      ({ guestId, amount, currency, note } = entry);
      fieldKey += 1;
      saveFailed = true;
    }
  }

  let finishing = false;

  /** „Fertig“ beim Zählen: Ein schon eingegebener Umschlag wird noch gespeichert, nicht verworfen. */
  async function finish(): Promise<void> {
    if (finishing) return;
    if (counting && canSave && amount !== null) {
      finishing = true;
      saveFailed = false;
      try {
        await store.create('gift', { guestId, amount, currency, note });
      } catch {
        saveFailed = true;
        return;
      } finally {
        finishing = false;
      }
    }
    onclose();
  }

  async function remove(): Promise<void> {
    if (!gift) return;
    await removeWithUndo(store.get('gift', gift.id) ?? gift);
    onclose();
  }
</script>

<Sheet
  open
  title={gift ? t('gifts.editTitle') : t('gifts.newTitle')}
  onclose={() => void finish()}
  closeLabel={counting ? t('common.done') : undefined}
  primaryLabel={t('common.save')}
  onprimary={save}
  primaryDisabled={!canSave}
>
  <div class="guest" bind:this={top}>
    {#if !gift}
      <p class="saved" role="status">{saved}</p>
      {#if saveFailed}<p class="failed" role="alert">{t('gifts.saveFailed')}</p>{/if}
    {/if}
    <GiftGuestPicker bind:guestId />
  </div>

  <div class="usual" role="group" aria-label={t('gifts.usual')}>
    {#each USUAL_AMOUNTS as usual (`${usual.amount}${usual.currency}`)}
      <button
        type="button"
        aria-pressed={amount === usual.amount && currency === usual.currency}
        onclick={() => choose(usual)}
      >
        {formatWholeMoney(usual.amount, usual.currency)}
      </button>
    {/each}
  </div>
  {#key fieldKey}
    <AmountField label={t('common.amount')} bind:amount bind:currency />
  {/key}
  <TextArea label={t('common.note')} bind:value={note} />

  {#if gift}
    <Button variant="danger" block onclick={() => void remove()}>{t('common.delete')}</Button>
  {:else}
    <Button block onclick={() => void saveAndNext()} disabled={!canSave}>{t('gifts.saveNext')}</Button>
  {/if}
</Sheet>

<style>
  .guest {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .saved:empty {
    display: none;
  }

  .saved {
    padding: 10px 14px;
    border-radius: var(--radius-small);
    background: var(--c-ok-soft);
    color: var(--c-ok);
    font-size: var(--fs-small);
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  .failed {
    font-size: var(--fs-small);
    color: var(--c-danger);
  }

  .usual {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
  }

  .usual button {
    min-height: var(--tap);
    padding: 6px 4px;
    background: var(--c-surface);
    border: 1px solid var(--c-line);
    border-radius: 999px;
    font-size: var(--fs-small);
    font-variant-numeric: tabular-nums;
    transition:
      background 180ms var(--ease),
      transform 160ms var(--ease);
  }

  .usual button:active {
    transform: scale(0.96);
  }

  .usual button[aria-pressed='true'] {
    background: var(--c-gold-soft);
    border-color: var(--c-accent);
    color: var(--c-accent);
    font-weight: 600;
  }
</style>
