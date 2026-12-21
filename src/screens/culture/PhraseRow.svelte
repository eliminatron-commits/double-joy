<script lang="ts">
  import { t } from '../../lib/i18n/index.svelte';
  import { canSpeak } from '../../lib/speech';
  import type { Phrase } from '../../lib/template/culture';
  import Icon from '../../lib/ui/Icon.svelte';
  import { say } from './say';
  import type { PhraseView } from './view';

  interface Props {
    phrase: Phrase;
    view: PhraseView;
    onopen: () => void;
  }

  let { phrase, view, onopen }: Props = $props();
</script>

<li>
  <div class="text">
    <!-- Die ganze Zeile öffnet die Großanzeige (::after); vorgelesen wird nur der Satz. -->
    <button type="button" class="open type-display" lang={view.lang} onclick={onopen}>{view.text}</button>
    {#if view.say}<p class="say">{view.say}</p>{/if}
    <p lang={view.meaningLang}>{view.meaning}</p>
    {#if phrase.note}<p class="note">{t(`culture.phraseNotes.${phrase.note}`)}</p>{/if}
  </div>
  {#if canSpeak()}
    <button type="button" class="speak" onclick={() => say(view)} aria-label="{t('culture.listen')}: {view.text}">
      <Icon name="speaker" />
    </button>
  {/if}
</li>

<style>
  li {
    position: relative;
    display: flex;
    align-items: flex-start;
    gap: 12px;
    padding: 10px var(--bleed-right) 14px var(--bleed-left);
  }

  li:has(> .text > .open:active) {
    background: var(--c-surface-2);
  }

  .text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .open {
    min-height: var(--tap);
    padding: 4px 0;
    border: 0;
    background: none;
    color: var(--c-accent);
    font-size: 1.75rem;
    text-align: left;
    overflow-wrap: anywhere;
  }

  .open::after {
    content: '';
    position: absolute;
    inset: 0;
  }

  .open:focus-visible {
    outline: none;
  }

  .open:focus-visible::after {
    outline: 3px solid var(--c-gold);
    outline-offset: -3px;
  }

  .say {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
  }

  .note {
    margin-top: 3px;
    font-size: var(--fs-small);
    color: var(--c-text-muted);
    text-wrap: pretty;
  }

  /* Liegt über der Zeilenfläche. */
  .speak {
    position: relative;
    z-index: 1;
    flex: none;
    display: grid;
    place-items: center;
    width: var(--tap);
    height: var(--tap);
    padding: 0;
    border: 1px solid var(--c-line);
    border-radius: 50%;
    background: var(--c-surface);
    color: var(--c-accent);
    transition: transform 160ms var(--ease);
  }

  .speak:active {
    transform: scale(0.9);
  }
</style>
