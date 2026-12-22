<script lang="ts">
  // Der Zugang auf „Aufgaben“: wo das Paar beim Standesamt steht, in einem Satz.
  import { papersStand } from '../../lib/data.svelte';
  import { t } from '../../lib/i18n/index.svelte';
  import Icon from '../../lib/ui/Icon.svelte';
  import { push } from '../../lib/ui/nav.svelte';
  import { paperCount, stageTitle } from './labels';
  import Rosette from './Rosette.svelte';

  const stand = $derived(papersStand());
</script>

<button type="button" onclick={() => push('papers')}>
  <Rosette done={stand.stepsDone} total={stand.stepsTotal} size={72} married={stand.stage === 'married'} />
  <span class="words">
    <span class="title">{t('papers.card')}</span>
    <span class="stage">{stageTitle(stand)}</span>
    <span class="count">{paperCount(stand)}</span>
  </span>
  <span class="chevron"><Icon name="chevron" size={18} /></span>
</button>

<style>
  button {
    display: flex;
    align-items: center;
    gap: 14px;
    width: 100%;
    padding: 14px 16px 14px 14px;
    border: 0;
    border-radius: 4px;
    background: var(--c-surface);
    color: inherit;
    text-align: left;
    /* Derselbe Urkundenrand wie im Kopf der Seite. */
    box-shadow:
      inset 0 0 0 4px var(--c-surface),
      inset 0 0 0 5px var(--c-gold),
      var(--shadow-small);
    transition: transform 160ms var(--ease);
  }

  button:active {
    transform: scale(0.98);
  }

  .words {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .title {
    font-weight: 600;
    line-height: 1.25;
    text-wrap: balance;
  }

  .stage {
    font-size: var(--fs-small);
    color: var(--c-accent);
  }

  .count {
    font-size: var(--fs-caption);
    color: var(--c-text-muted);
  }

  .chevron {
    display: flex;
  }

  .chevron :global(svg) {
    stroke: var(--c-gold);
  }
</style>
