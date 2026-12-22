<script lang="ts">
  import { untrack } from 'svelte';
  import { SvelteSet } from 'svelte/reactivity';
  import { i18n, t } from '../../lib/i18n/index.svelte';
  import { PHRASE_GROUPS, PHRASES, type Phrase } from '../../lib/template/culture';
  import BigPhrase from './BigPhrase.svelte';
  import Foldout from './Foldout.svelte';
  import PhraseRow from './PhraseRow.svelte';
  import { CUSTOM_SYMBOLS, TONES_SYMBOL } from './symbols';
  import { phraseView } from './view';

  interface Props {
    /** Dieser Satz steht beim Öffnen groß da. */
    phrase?: string;
  }

  let { phrase: initial }: Props = $props();

  let shown = $state.raw<Phrase | undefined>(untrack(() => PHRASES.find((phrase) => phrase.key === initial)));
  const opened = new SvelteSet<'say' | 'address'>();

  function toggle(key: 'say' | 'address'): void {
    if (!opened.delete(key)) opened.add(key);
  }
</script>

<div class="phrases">
  <div class="band">
    <!-- Die Umschrift steht nur bei vietnamesischen Sätzen, ihre Erklärung also auch. -->
    {#if i18n.locale === 'de'}
      <Foldout
        title={t('culture.sayLabel')}
        symbol={TONES_SYMBOL}
        open={opened.has('say')}
        ontoggle={() => toggle('say')}
      >
        <p>{t('culture.sayLegend')}</p>
        <p>{t('culture.toneLegend')}</p>
      </Foldout>
    {/if}
    <Foldout
      title={t('culture.addressTitle')}
      symbol={CUSTOM_SYMBOLS.address}
      open={opened.has('address')}
      ontoggle={() => toggle('address')}
    >
      <p>{t('culture.addressText')}</p>
    </Foldout>
  </div>

  {#each PHRASE_GROUPS as group (group)}
    <section data-group={group}>
      <h2 class="type-display">{t(`culture.groups.${group}`)}</h2>
      <ul class="band">
        {#each PHRASES.filter((phrase) => phrase.group === group) as phrase (phrase.key)}
          <PhraseRow {phrase} view={phraseView(phrase, i18n.locale)} onopen={() => (shown = phrase)} />
        {/each}
      </ul>
    </section>
  {/each}
</div>

{#if shown}
  <BigPhrase phrase={shown} onclose={() => (shown = undefined)} />
{/if}

<style>
  .phrases {
    display: flex;
    flex-direction: column;
    gap: var(--gap-section);
  }

  section {
    display: flex;
    flex-direction: column;
    gap: 12px;
    scroll-margin-top: 18px;
  }

  .band {
    list-style: none;
    margin: 0 calc(-1 * var(--bleed-right)) 0 calc(-1 * var(--bleed-left));
    padding: 0;
    background: var(--c-surface);
    border-block: 1px solid var(--c-line);
  }

  .band > :global(* + *) {
    border-top: 1px solid var(--c-line);
  }
</style>
