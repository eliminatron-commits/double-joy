<script lang="ts">
  import { clock } from '../../lib/clock.svelte';
  import { i18n, t } from '../../lib/i18n/index.svelte';
  import { diffDays } from '../../lib/model/dates';
  import { canSpeak } from '../../lib/speech';
  import { PHRASES } from '../../lib/template/culture';
  import Icon from '../../lib/ui/Icon.svelte';
  import { push } from '../../lib/ui/nav.svelte';
  import { say } from '../culture/say';
  import { phraseView } from '../culture/view';

  // Jeden Tag ein anderer, auf beiden Geräten derselbe.
  const phrase = $derived(PHRASES[Math.abs(diffDays('2026-01-01', clock.today)) % PHRASES.length]!);
  const view = $derived(phraseView(phrase, i18n.locale));
</script>

<section class="strip" aria-label={t('overview.phrase')}>
  <div class="row">
    <div class="text">
      <p class="learn type-display" lang={view.lang}>{view.text}</p>
      {#if view.say}<p class="say">{view.say}</p>{/if}
      <p lang={view.meaningLang}>{view.meaning}</p>
    </div>
    {#if canSpeak()}
      <button type="button" class="icon-button" onclick={() => say(view)} aria-label={t('culture.listen')}>
        <Icon name="speaker" />
      </button>
    {/if}
  </div>
  <button type="button" class="more" onclick={() => push('culture', { view: 'phrases' })}>{t('overview.phraseMore')}</button>
</section>

<style>
  /* Eine Bahn Lack quer durch die Seite. */
  .strip {
    margin: 14px calc(-1 * var(--bleed-right)) 6px calc(-1 * var(--bleed-left));
    padding: 24px var(--bleed-right) 12px var(--bleed-left);
    background: var(--c-lack) url('../../assets/lack/lack.webp') right -36px / max(100%, 440px) auto no-repeat;
    color: var(--c-on-lack);
    border-block: 1.5px solid var(--c-gold);
  }

  .row {
    display: flex;
    align-items: center;
    gap: 14px;
  }

  .text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .learn {
    font-size: 1.75rem;
    color: var(--c-gilt);
  }

  .say {
    font-size: var(--fs-small);
    color: var(--c-on-lack-muted);
  }

  .more {
    min-height: var(--tap);
    padding: 0;
    border: 0;
    background: none;
    color: var(--c-on-lack-muted);
    font-size: var(--fs-small);
    font-weight: 600;
  }
</style>
