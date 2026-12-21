<script lang="ts">
  import { untrack } from 'svelte';
  import { i18n, t } from '../../lib/i18n/index.svelte';
  import { canSpeak } from '../../lib/speech';
  import { PHRASES, type Phrase } from '../../lib/template/culture';
  import Icon from '../../lib/ui/Icon.svelte';
  import Sheet from '../../lib/ui/Sheet.svelte';
  import { say } from './say';
  import { bigType, phraseView } from './view';

  interface Props {
    /** Der angetippte Satz; geblättert wird durch seine Gruppe. */
    phrase: Phrase;
    onclose: () => void;
  }

  let { phrase, onclose }: Props = $props();

  const group = untrack(() => PHRASES.filter((entry) => entry.group === phrase.group));
  let index = $state(untrack(() => group.indexOf(phrase)));
  let words = $state<HTMLElement>();

  const view = $derived(phraseView(group[index]!, i18n.locale));
  const type = $derived(bigType(view.text));

  function turn(delta: 1 | -1): void {
    index += delta;
    if (typeof words?.animate !== 'function' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    words.animate([{ transform: `translateX(${delta * 40}px)`, opacity: 0.2 }, { transform: 'none', opacity: 1 }], {
      duration: 300,
      easing: 'cubic-bezier(0.32, 0.72, 0, 1)',
    });
  }
</script>

<!-- Der Satz zum Zeigen: Lack bis an alle Kanten, darauf nur das Nötige in Gold. -->
<div class="ground">
  <Sheet open title={t(`culture.groups.${phrase.group}`)} closeLabel={t('common.close')} {onclose}>
    <div class="stage">
      <div class="words" bind:this={words} aria-live="polite">
        <p class="big type-display" lang={view.lang} style:--rem="{type.rem}rem" style:--em={type.em}>{view.text}</p>
        {#if view.say}<p class="say">{view.say}</p>{/if}
        <p class="meaning" lang={view.meaningLang}>{view.meaning}</p>
      </div>
      <div class="controls">
        <button type="button" disabled={index === 0} onclick={() => turn(-1)} aria-label={t('culture.previous')}>
          <Icon name="back" />
        </button>
        {#if canSpeak()}
          <button type="button" class="speak" onclick={() => say(view)} aria-label={t('culture.listen')}>
            <Icon name="speaker" size={36} />
          </button>
        {/if}
        <button
          type="button"
          disabled={index === group.length - 1}
          onclick={() => turn(1)}
          aria-label={t('culture.next')}
        >
          <Icon name="chevron" />
        </button>
      </div>
      <p class="position">{t('culture.position', { n: index + 1, total: group.length })}</p>
    </div>
  </Sheet>
</div>

<style>
  /* Das Sheet nimmt seinen Grund aus --c-bg: So ist auch der Streifen am Home-Indikator aus Lack. */
  .ground {
    display: contents;
    --c-bg: var(--c-lack);
  }

  .stage {
    flex: 1 0 auto;
    display: flex;
    flex-direction: column;
    margin: -20px calc(-1 * var(--bleed-right)) -48px calc(-1 * var(--bleed-left));
    padding: 24px var(--bleed-right) 20px var(--bleed-left);
    /* Schließt an die Textur des Sheet-Kopfs an (Uhr plus 77 px): Der goldene Schliff steht nur einmal da. */
    background: var(--c-lack) url('../../assets/lack/lack.webp') right calc(-77px - var(--safe-top)) / max(100%, 440px) auto
      no-repeat;
    color: var(--c-on-lack);
  }

  .words {
    flex: 1;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 14px;
    padding-block: 12px 28px;
    overflow-wrap: anywhere;
  }

  /* So groß wie möglich, aber nie so groß, dass das längste Wort bricht. */
  .big {
    font-size: min(var(--rem), calc((100vw - var(--bleed-left) - var(--bleed-right)) / var(--em)));
    color: var(--c-gilt);
  }

  .say {
    color: var(--c-on-lack-muted);
  }

  .meaning {
    font-size: var(--fs-title);
  }

  .controls {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 28px;
  }

  .controls button {
    display: grid;
    place-items: center;
    width: 56px;
    height: 56px;
    padding: 0;
    border: 1px solid var(--c-lack-line);
    border-radius: 50%;
    background: var(--c-lack-well);
    color: var(--c-on-lack);
    transition: transform 160ms var(--ease);
  }

  .controls button:active:not(:disabled) {
    transform: scale(0.92);
  }

  .controls button:disabled {
    opacity: 0.4;
  }

  .controls .speak {
    width: 84px;
    height: 84px;
    border-color: var(--c-gold);
    background: var(--c-gilt);
    color: var(--c-lack-deep);
  }

  .position {
    margin-top: 14px;
    text-align: center;
    font-size: var(--fs-small);
    color: var(--c-on-lack-muted);
  }
</style>
