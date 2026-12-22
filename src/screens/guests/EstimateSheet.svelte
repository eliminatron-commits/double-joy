<script lang="ts">
  // Mit wie vielen Gästen das Paar rechnet, solange die Liste noch wächst.
  import { estimate as currentEstimate, setEstimate } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { formatNumber } from '../../lib/i18n/format';
  import { t, tn } from '../../lib/i18n/index.svelte';
  import { headcount } from '../../lib/model/headcount';
  import { countGuests } from '../../lib/model/selectors';
  import type { Side } from '../../lib/model/types';
  import Chip from '../../lib/ui/Chip.svelte';
  import Sheet from '../../lib/ui/Sheet.svelte';
  import TextField from '../../lib/ui/TextField.svelte';
  import Toggle from '../../lib/ui/Toggle.svelte';
  import { parseCount } from '../budget/number-input';

  interface Props {
    onclose: () => void;
  }

  let { onclose }: Props = $props();

  const QUICK = [50, 100, 150, 200, 300];
  const SIDES = ['bride', 'groom', 'both'] as const satisfies readonly Side[];
  const MAX = 5000;

  const before = currentEstimate();
  const shown = (value: number | undefined): string => (value ? formatNumber(value) : '');
  let total = $state(shown(before?.total));
  let splitting = $state(before?.split !== undefined);
  let parts = $state<Record<Side, string>>({
    bride: shown(before?.split?.bride),
    groom: shown(before?.split?.groom),
    both: shown(before?.split?.both),
  });
  let closed = $state(before?.closed ?? false);

  const counts = $derived(countGuests(store.list('guest')));
  const counted = $derived(SIDES.map((side) => parseCount(parts[side])));
  const sum = $derived(
    splitting ? (counted.includes(null) ? null : counted.reduce<number>((all, part) => all + (part ?? 0), 0)) : parseCount(total),
  );
  const estimate = $derived(sum !== null && sum !== undefined && sum > 0 && sum <= MAX ? sum : undefined);
  /** Mit vollständiger Liste braucht es keine Schätzung mehr. */
  const effective = $derived(estimate ?? (closed && counts.persons > 0 ? counts.persons : undefined));
  const invalid = $derived(estimate === undefined && (sum === null || (sum ?? 0) > MAX));
  const missing = $derived(estimate === undefined ? 0 : Math.max(0, estimate - counts.persons));

  /** Beim Einschalten bleibt die genannte Zahl stehen, bis die drei Felder eine andere ergeben. */
  function onsplit(on: boolean): void {
    const all = parseCount(total);
    const added = counted.reduce<number>((sum, part) => sum + (part ?? 0), 0);
    if (on && added === 0 && all) {
      const half = Math.floor(all / 2);
      parts = { bride: shown(half), groom: shown(all - half), both: '' };
    } else if (!on && added > 0) total = shown(added);
  }

  async function save(): Promise<void> {
    if (effective === undefined) return;
    const [bride = 0, groom = 0, both = 0] = counted.map((part) => part ?? 0);
    await setEstimate({
      total: effective,
      ...(splitting && estimate && { split: { bride, groom, both } }),
      ...(closed && { closed }),
    });
    onclose();
  }
</script>

<Sheet
  open
  title={t('guests.estimate.title')}
  {onclose}
  primaryLabel={t('common.save')}
  onprimary={save}
  primaryDisabled={effective === undefined || invalid}
>
  <p class="question type-display">{t('guests.estimate.ask')}</p>

  {#if splitting}
    {#each SIDES as side, index (side)}
      <TextField
        label={t(`guests.estimate.sides.${side}`)}
        bind:value={parts[side]}
        inputmode="numeric"
        autocomplete="off"
        maxlength={5}
        error={counted[index] === null ? t('guests.estimate.invalid') : undefined}
      />
    {/each}
    {#if estimate !== undefined}<p class="sum">{tn('guests.estimate.sum', estimate, { n: formatNumber(estimate) })}</p>{/if}
  {:else}
    <TextField
      label={t('guests.estimate.number')}
      bind:value={total}
      inputmode="numeric"
      autocomplete="off"
      maxlength={5}
      error={invalid ? t('guests.estimate.invalid') : undefined}
    />
    <div class="quick" role="group" aria-label={t('guests.estimate.quick')}>
      {#each QUICK as choice (choice)}
        <Chip pressed={estimate === choice} onclick={() => (total = shown(choice))}>{formatNumber(choice)}</Chip>
      {/each}
    </div>
  {/if}
  <Toggle label={t('guests.estimate.split')} bind:checked={splitting} onchange={onsplit} />

  {#if estimate !== undefined && !closed}
    {@const { tables } = headcount(store.list('guest'), { total: estimate })}
    <div class="result">
      <p class="strong">{tn('guests.estimate.tables', tables, { n: formatNumber(tables) })}</p>
      {#if counts.persons > 0}
        <p>
          {missing > 0
            ? tn('guests.estimate.missing', missing, { n: formatNumber(missing), listed: formatNumber(counts.persons) })
            : t('guests.estimate.reached', { n: formatNumber(counts.persons) })}
        </p>
      {/if}
      <p>{t('guests.estimate.hint')}</p>
    </div>
  {/if}

  {#if counts.persons > 0}
    <div class="close">
      <Toggle label={t('guests.estimate.close')} bind:checked={closed} />
      <p>{t('guests.estimate.closeHint')}</p>
    </div>
  {/if}
</Sheet>

<style>
  .question {
    font-size: var(--fs-display);
    line-height: 1.2;
    color: var(--c-accent);
    text-wrap: balance;
  }

  .quick {
    display: flex;
    flex-wrap: wrap;
    gap: 0 8px;
    margin-top: -6px;
  }

  .sum,
  .strong {
    font-weight: 600;
    color: var(--c-text);
  }

  .result {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 12px 14px;
    background: var(--c-gold-soft);
    border-left: 3px solid var(--c-gold);
    border-radius: var(--radius-small);
    font-size: var(--fs-small);
    color: var(--c-text-muted);
    text-wrap: pretty;
  }

  .close p {
    font-size: var(--fs-caption);
    color: var(--c-text-muted);
  }
</style>
