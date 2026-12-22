<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { t } from '../../lib/i18n/index.svelte';
  import { PHRASE_GROUPS, type PhraseGroup } from '../../lib/template/culture';
  import { currentPage, pop } from '../../lib/ui/nav.svelte';
  import Screen from '../../lib/ui/Screen.svelte';
  import Segmented from '../../lib/ui/Segmented.svelte';
  import Customs from './Customs.svelte';
  import Phrases from './Phrases.svelte';

  interface Props {
    params?: { view?: 'customs' | 'phrases'; custom?: string; phrase?: string };
  }

  let { params = {} }: Props = $props();

  let view = $state<'customs' | 'phrases'>(untrack(() => params.view ?? 'customs'));
  /** Gilt nur beim Öffnen: Wer zwischendurch zu den Sätzen wechselt, fängt danach oben an. */
  let custom = $state(untrack(() => params.custom));
  let phrase = $state(untrack(() => params.phrase));
  let content = $state<HTMLElement>();

  // Gilt nur einmal: Wer den Bereich wechselt und zurückkommt, findet die Seite und nicht wieder den Satz.
  const page = untrack(currentPage);
  onMount(() => {
    if (page?.name === 'culture') delete page.params?.phrase;
  });

  function jump(group: PhraseGroup): void {
    content?.querySelector(`[data-group="${group}"]`)?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  }
</script>

<Screen title={t('culture.title')} onback={pop}>
  {#snippet hero()}
    <Segmented
      label={t('culture.title')}
      options={[
        { value: 'customs', label: t('culture.tabs.customs') },
        { value: 'phrases', label: t('culture.tabs.phrases') },
      ]}
      bind:value={view}
      onchange={() => (custom = phrase = undefined)}
    />
    {#if view === 'customs'}
      <p class="note">{t('culture.regionNote')}</p>
    {:else}
      <!-- Der Notfall steht am Ende der Seite und muss trotzdem mit einem Tippen da sein. -->
      <div class="groups" role="group" aria-label={t('culture.jump')}>
        {#each PHRASE_GROUPS as group (group)}
          <button type="button" onclick={() => jump(group)}>{t(`culture.groups.${group}`)}</button>
        {/each}
      </div>
    {/if}
  {/snippet}

  <div bind:this={content}>
    {#if view === 'customs'}<Customs {custom} />{:else}<Phrases {phrase} />{/if}
  </div>
</Screen>

<style>
  .note {
    margin-top: 14px;
    text-wrap: pretty;
  }

  .groups {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 14px;
  }

  .groups button {
    min-height: var(--tap);
    padding: 6px 16px;
    border: 1px solid var(--c-lack-line);
    border-radius: 999px;
    background: var(--c-lack-well);
    color: var(--c-on-lack);
    font-size: var(--fs-small);
    transition: transform 160ms var(--ease);
  }

  .groups button:active {
    transform: scale(0.96);
  }
</style>
