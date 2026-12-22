<script lang="ts">
  import { untrack } from 'svelte';
  import { head, itemTitle, plannedItems, weddingDate } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { formatNumber } from '../../lib/i18n/format';
  import { t, tn } from '../../lib/i18n/index.svelte';
  import { changedFields } from '../../lib/model/changes';
  import { effectivePlan } from '../../lib/model/headcount';
  import { inPercent } from '../../lib/model/instalments';
  import { endPrice, isPlainPrice, pricingOf } from '../../lib/model/pricing';
  import { inBoth } from '../../lib/model/selectors';
  import { finalDay, isShare, plannedFrom, shareFor, shareOf } from '../../lib/model/shares';
  import { MAX_LENGTH, type BudgetItemRecord, type Currency, type Day, type Pricing } from '../../lib/model/types';
  import { currentRate } from '../../lib/rates/rates.svelte';
  import AmountField from '../../lib/ui/AmountField.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import CategoryField from '../../lib/ui/CategoryField.svelte';
  import DateField from '../../lib/ui/DateField.svelte';
  import Sheet from '../../lib/ui/Sheet.svelte';
  import TextArea from '../../lib/ui/TextArea.svelte';
  import TextField from '../../lib/ui/TextField.svelte';
  import { showToast } from '../../lib/ui/toast.svelte';
  import { reducedCategory, removeBudgetItem, reopenShare } from './open-part';
  import PricingFields from './PricingFields.svelte';
  import { respread } from './settle';
  import { leadCurrency } from './view.svelte';

  interface Props {
    /** Ohne Posten legt das Blatt einen neuen an. */
    item?: BudgetItemRecord;
    /** Vorgewählte Kategorie eines neuen Postens. */
    category?: string;
    oncreated?: (item: BudgetItemRecord) => void;
    onclose: () => void;
  }

  let { item: liveItem, category, oncreated, onclose }: Props = $props();

  // Der Stand beim Öffnen: Die Prop folgt dem Speicher. Verglichen würde sonst gegen eine Änderung
  // des anderen Geräts, und der alte Formularwert überschriebe sie.
  const item = untrack(() => liveItem);

  const shownTitle = item ? itemTitle(item) : '';
  let title = $state(shownTitle);
  /**
   * Vom Anteil einer Kategorie steht im Feld, was noch nicht verplant ist, wie überall in der App. Gespeichert
   * wird der ganze Anteil. „Je Person“ und „je Tisch“ gelten immer für die ganze Kategorie. Ein Betrag, der mit der
   * Gästezahl mitwächst, steht da, wie er für die heutige Zahl gilt.
   */
  const share = item && isShare(item);
  const plain = !item || isPlainPrice(item);
  const shown = !item
    ? undefined
    : share && plain
      ? plannedItems().find((entry) => entry.id === item.id)?.plan
      : item.forGuests && plain
        ? effectivePlan(item, head())
        : item.plan;
  let plan = $state<number | null>(shown ?? null);
  let currency = $state<Currency>(item?.currency ?? leadCurrency());
  const before: Pricing = item ? pricingOf(item) : {};
  let pricing = $state<Pricing>(before);
  let pricingValid = $state(true);
  let dueDate = $state<Day | undefined>(item?.dueDate);
  let categoryId = $state<string | undefined>(item ? item.categoryId : untrack(() => category));
  let note = $state(item?.note ?? '');
  let saving = false;

  /** Ohne eigenes Datum gilt die Frist des Anteils, in dem der Posten steckt. */
  const dueFrom = $derived.by(() => {
    const items = store.list('budgetItem');
    const from = item ? shareOf({ ...item, categoryId }, items) : shareFor(categoryId, items);
    return finalDay(from, weddingDate()) ? from : undefined;
  });

  const valid = $derived(title.trim() !== '' && plan !== null && pricingValid);

  /** In Raten vereinbart: Dann trägt jede Rate ihren eigenen Termin. */
  const parted = $derived(Boolean(liveItem?.instalments?.length));
  /**
   * Zuschläge an einem Anteil gelten für den offenen Teil im Feld und gehen beim Speichern im Betrag auf: Am ganzen
   * Anteil vermerkt, kämen sie auch auf das schon Verplante.
   */
  const merges = $derived(Boolean(share) && !pricing.per);
  const grows = $derived(Boolean(item?.forGuests) && (merges || isPlainPrice(pricing)) && head().expected > 0);
  const repriced = $derived(JSON.stringify(pricingOf(pricing)) !== JSON.stringify(before));

  function titleToSave(): string {
    const entered = title.trim();
    // Der Name der Kategorie bleibt ungespeichert, damit jedes Gerät ihn in seiner Sprache zeigt.
    // Zieht der Posten um, wird der Name im Feld sein eigener: Sonst hieße er danach wie die neue Kategorie.
    if (item?.title.trim() === '' && entered === shownTitle.trim() && categoryId === item.categoryId) return '';
    return entered;
  }

  function priceToSave(entered: number, untitled: boolean): Pick<BudgetItemRecord, 'plan' | 'forGuests' | keyof Pricing> {
    const { per, min, extra, service, tax } = pricing;
    const price = { per, min, extra, service, tax };
    // Unverändert bleibt der gespeicherte Betrag samt der Gästezahl, für die er galt: So rundet kein Speichern nach.
    const kept = item && entered === shown && currency === item.currency && !repriced && (untitled || !share);
    if (kept) return { ...price, plan: item.plan, forGuests: item.forGuests };
    const forGuests = grows && (untitled || isPlainPrice(pricing)) ? head().expected : undefined;
    // Kein Rest mehr heißt: kein Anteil. Mitgespeichertes käme mit dem nächsten Tageskurs als Kleinbetrag zurück.
    if (!item || !merges || !untitled || entered === 0) return { ...price, plan: entered, forGuests };
    const none = { per: undefined, min: undefined, extra: undefined, service: undefined, tax: undefined };
    const planned = plannedFrom(item, store.list('budgetItem'), head(), currentRate(), currency);
    return { ...none, plan: endPrice(entered, pricing, head()) + planned, forGuests };
  }

  async function save(): Promise<void> {
    if (saving || !valid || plan === null) return;
    saving = true;
    try {
      const name = titleToSave();
      const data = {
        title: name,
        ...priceToSave(plan, name === ''),
        currency,
        categoryId,
        dueDate,
        ...(item?.instalments?.length &&
          currency !== item.currency && { instalments: inPercent(effectivePlan(item, head()), item.instalments) }),
        note,
      };
      const reducedBefore = liveItem && reducedCategory(liveItem);
      const saved = item
        ? await store.update('budgetItem', item.id, changedFields(item, data))
        : await store.create('budgetItem', data);
      if (item?.instalments?.length && currency !== item.currency) {
        // Auch was an den Zahlungen vermerkt ist, steht in der Währung des Postens.
        const inNew = (amount: number): number | undefined => inBoth(amount, item.currency, currentRate())?.[currency];
        await respread(item.id, ({ id, amount, of }) => {
          const value = inNew(amount);
          return value === undefined ? undefined : { id, amount: value, ...(of !== undefined && { of: inNew(of) }) };
        });
      }
      // Verglichen mit dem Feld, nicht mit dem Datensatz: Der neue ganze Anteil kann zufällig der alte sein.
      if (share && (plan !== shown || currency !== item.currency || repriced)) {
        await reopenShare(item.id);
      }
      if (saved && !item) oncreated?.(saved);
      onclose();
      // Der Rest der Kategorie wird kleiner: Das steht an einer anderen Stelle der Liste.
      const reduced = saved && reducedCategory(saved);
      if (reduced && reduced !== reducedBefore) showToast(t('budget.item.adjusted', { category: reduced }));
    } finally {
      saving = false;
    }
  }

  async function remove(): Promise<void> {
    if (!liveItem) return;
    // Zahlungen bleiben bestehen, zählen aber ohne Posten nirgends – und wieder, sobald er zurückkommt.
    await removeBudgetItem(liveItem);
    onclose();
  }
</script>

<Sheet
  open
  title={item ? t('budget.item.editTitle') : t('budget.item.newTitle')}
  {onclose}
  primaryLabel={t('common.save')}
  onprimary={save}
  primaryDisabled={!valid}
>
  <TextField label={t('common.title')} bind:value={title} maxlength={MAX_LENGTH.title} />
  <AmountField label={t('budget.item.plan')} bind:amount={plan} bind:currency />
  <PricingFields
    label={t('budget.item.per')}
    price={plan}
    {currency}
    bind:pricing
    bind:valid={pricingValid}
    hint={grows ? tn('budget.item.grows', head().expected, { n: formatNumber(head().expected) }) : undefined}
  />
  <CategoryField bind:value={categoryId} />
  {#if parted}
    <p class="parted">{t('budget.instalments.set')}</p>
  {:else}
    <DateField
      label={t('budget.item.dueDate')}
      bind:value={dueDate}
      fallback={finalDay(dueFrom, weddingDate())}
      hint={dueFrom && !dueDate ? t('budget.item.dueShared', { title: itemTitle(dueFrom) }) : t('budget.item.dueHint')}
    />
  {/if}
  <TextArea label={t('common.note')} bind:value={note} />
  {#if item}
    <Button variant="danger" block onclick={() => void remove()}>{t('common.delete')}</Button>
  {/if}
</Sheet>

<style>
  .parted {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
    text-wrap: pretty;
  }
</style>
