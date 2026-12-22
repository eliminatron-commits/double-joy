<script lang="ts">
  import { store } from '../../lib/db/store.svelte';
  import { i18n, INTL_LOCALE, t, tn } from '../../lib/i18n/index.svelte';
  import { spellingKey } from '../../lib/model/paste-names';
  import { giftsOf } from '../../lib/model/selectors';
  import { MAX_LENGTH, type Side } from '../../lib/model/types';
  import Avatar from '../../lib/ui/Avatar.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import List from '../../lib/ui/List.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';
  import SearchField from '../../lib/ui/SearchField.svelte';
  import Segmented from '../../lib/ui/Segmented.svelte';
  import { giftCandidates } from './gift-logic';
  import { sideLabel, sideOptions, sideTone } from './labels';

  interface Props {
    /** Kennung des gewählten Gasts; leer, solange keiner gewählt ist. */
    guestId: string;
  }

  let { guestId = $bindable() }: Props = $props();

  /** So viele Zeilen, dass der Betrag darunter auf dem Bildschirm bleibt. */
  const LIMIT = 5;

  let query = $state('');
  let side = $state<Side>('both');
  let creating = false;

  const guest = $derived(store.get('guest', guestId || undefined));
  const gifts = $derived(store.list('gift'));
  const candidates = $derived(giftCandidates(store.list('guest'), gifts, query, INTL_LOCALE[i18n.locale], LIMIT));
  // Die Suche trifft ohne Tonzeichen und in Wortteilen („Cô Hà“ findet auch „Cô Hằng“). Ob es den
  // Menschen schon gibt, entscheidet deshalb erst der ganze Name samt Tonzeichen.
  const unknown = $derived(
    query.trim() !== '' && !store.list('guest').some((entry) => spellingKey(entry.name) === spellingKey(query)),
  );

  function choose(id: string): void {
    guestId = id;
    query = '';
  }

  /** Wer ohne Eintrag einen Umschlag bringt, wird gleich hier angelegt; der Betrag bleibt stehen. */
  async function createGuest(): Promise<void> {
    const name = query.trim().slice(0, MAX_LENGTH.name);
    // Ein zweites Tippen während des Speicherns legt keinen Doppelgänger an.
    if (creating || name === '') return;
    creating = true;
    try {
      // Abgesagt: Wer nur einen Umschlag gibt, zählt weder im Budget je Person noch im Tischplan.
      const created = await store.create('guest', {
        name,
        side,
        household: '',
        status: 'no',
        companions: 0,
        note: '',
        fromGermany: false,
      });
      choose(created.id);
    } finally {
      creating = false;
    }
  }
</script>

<div class="picker" role="group" aria-label={t('gifts.guest')}>
  {#if guest}
    <div class="chosen">
      <Avatar name={guest.name} tone={sideTone(guest.side)} />
      <span class="who">
        <span class="name">{guest.name}</span>
        <span class="side">{sideLabel(guest.side)}</span>
      </span>
      <Button variant="plain" small onclick={() => (guestId = '')}>{t('gifts.changeGuest')}</Button>
    </div>
  {:else}
    <SearchField label={t('gifts.searchGuest')} names bind:value={query} />
    {#if candidates.shown.length > 0}
      <List>
        {#each candidates.shown as entry (entry.id)}
          <ListRow
            title={entry.name}
            subtitle={giftsOf(entry.id, gifts).length > 0 ? `${sideLabel(entry.side)} · ${t('gifts.hasGift')}` : sideLabel(entry.side)}
            chevron={false}
            onclick={() => choose(entry.id)}
          >
            {#snippet leading()}<Avatar name={entry.name} tone={sideTone(entry.side)} />{/snippet}
          </ListRow>
        {/each}
      </List>
      {#if candidates.more > 0}<p class="note">{tn('gifts.moreGuests', candidates.more)}</p>{/if}
    {:else if query.trim() !== ''}
      <p class="note">{t('gifts.noMatches')}</p>
    {/if}
    {#if unknown}
      <Segmented label={t('guests.side')} showLabel options={sideOptions()} bind:value={side} />
      <Button block onclick={() => void createGuest()}>{t('gifts.createGuest', { name: query.trim() })}</Button>
    {/if}
  {/if}
</div>

<style>
  .picker {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .chosen {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .who {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }

  .name {
    font-weight: 600;
    line-height: 1.3;
    overflow-wrap: anywhere;
  }

  .side,
  .note {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
  }
</style>
