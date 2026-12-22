<script lang="ts">
  // Viele Gäste auf einmal: Text aus Notizen oder Zalo einfügen, ansehen, anlegen.
  import { store } from '../../lib/db/store.svelte';
  import { formatNumber } from '../../lib/i18n/format';
  import { i18n, INTL_LOCALE, t, tn } from '../../lib/i18n/index.svelte';
  import { newId } from '../../lib/model/ids';
  import { parseGuestLines, type ParsedGuest } from '../../lib/model/paste-names';
  import { knownHouseholds, partySize } from '../../lib/model/selectors';
  import { MAX_LENGTH, type DataOf, type Side } from '../../lib/model/types';
  import Avatar from '../../lib/ui/Avatar.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import List from '../../lib/ui/List.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';
  import Segmented from '../../lib/ui/Segmented.svelte';
  import Sheet from '../../lib/ui/Sheet.svelte';
  import TextArea from '../../lib/ui/TextArea.svelte';
  import TextField from '../../lib/ui/TextField.svelte';
  import Toggle from '../../lib/ui/Toggle.svelte';
  import { dismissToast, showToast } from '../../lib/ui/toast.svelte';
  import { sideOptions, sideTone } from './labels';

  interface Props {
    onclose: () => void;
  }

  let { onclose }: Props = $props();

  /** Reicht für mehrere hundert Zeilen; je Gast entsteht ein eigener, kurzer Datensatz. */
  const MAX_TEXT = 40_000;

  const listId = $props.id();
  let text = $state('');
  let side = $state<Side>('both');
  let household = $state('');
  let fromGermany = $state(false);
  let busy = $state(false);

  const guests = $derived(store.list('guest'));
  const parsed = $derived(parseGuestLines(text, guests.map((guest) => guest.name)));
  const fresh = $derived(parsed.filter((entry) => !entry.exists));
  const persons = $derived(parsed.reduce((sum, entry) => sum + partySize(entry), 0));
  const households = $derived(knownHouseholds(guests, INTL_LOCALE[i18n.locale]));

  async function create(): Promise<void> {
    busy = true;
    const entries = fresh.map((entry) => ({
      id: newId(),
      type: 'guest' as const,
      data: {
        name: entry.name,
        side,
        household: entry.household ?? household.trim(),
        status: 'open',
        companions: entry.companions,
        note: '',
        fromGermany,
        ...(entry.phone && { phone: entry.phone }),
      } satisfies DataOf<'guest'>,
    }));
    try {
      // Alle in einer Transaktion: Es entsteht die ganze Liste oder nichts.
      await store.createIfAbsent(entries, Date.now());
    } finally {
      busy = false;
    }
    onclose();
    showToast(tn('guests.paste.created', entries.length), t('common.undo'), () => {
      void store.removeMany(entries.map((entry) => entry.id));
      dismissToast();
    });
  }

  function details(entry: ParsedGuest): string {
    return [
      entry.companions > 0 ? tn('guests.companions', entry.companions) : '',
      entry.household ?? '',
      entry.phone ?? '',
    ]
      .filter((part) => part !== '')
      .join(' · ');
  }
</script>

<Sheet open title={t('guests.paste.title')} {onclose}>
  <TextArea
    label={t('guests.paste.names')}
    hint={t('guests.paste.hint')}
    rows={7}
    maxlength={MAX_TEXT}
    bind:value={text}
  />

  {#if parsed.length > 0}
    <div class="preview">
      <List
        heading={`${tn('guests.entries', parsed.length)} · ${tn('guests.persons', persons, { n: formatNumber(persons) })}`}
      >
        {#each parsed as entry, index (index)}
          <ListRow title={entry.name} subtitle={details(entry)} flag={entry.exists ? t('guests.paste.exists') : undefined}>
            {#snippet leading()}
              <Avatar name={entry.name} tone={sideTone(side)} dim={entry.exists} />
            {/snippet}
          </ListRow>
        {/each}
      </List>
      {#if fresh.length < parsed.length}<p class="hint">{t('guests.paste.existsHint')}</p>{/if}
    </div>

    <h3>{t('guests.paste.shared')}</h3>
    <Segmented label={t('guests.side')} showLabel options={sideOptions()} bind:value={side} />
    <TextField
      label={t('guests.household')}
      hint={t('guests.paste.householdHint')}
      bind:value={household}
      maxlength={MAX_LENGTH.name}
      list={listId}
      autocomplete="off"
    />
    <datalist id={listId}>
      {#each households as option (option)}
        <option value={option}></option>
      {/each}
    </datalist>
    <Toggle label={t('guests.fromGermany')} bind:checked={fromGermany} />

    <Button variant="primary" block disabled={fresh.length === 0 || busy} onclick={() => void create()}>
      {tn('guests.paste.create', fresh.length)}
    </Button>
  {/if}
</Sheet>

<style>
  .preview {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  h3 {
    margin-top: 8px;
    font-size: var(--fs-body);
    font-weight: 600;
  }

  .hint {
    font-size: var(--fs-caption);
    color: var(--c-text-muted);
  }
</style>
