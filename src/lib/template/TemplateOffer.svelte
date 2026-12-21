<script lang="ts">
  import { store } from '../db/store.svelte';
  import { t } from '../i18n/index.svelte';
  import Button from '../ui/Button.svelte';
  import Icon, { type IconName } from '../ui/Icon.svelte';
  import { applyTemplate, declineTemplate } from './apply';
  import { TEMPLATE_CATEGORIES, TEMPLATE_TASKS } from './template';

  interface Props {
    /** Nur auf der Übersicht: „Ohne Vorlage beginnen“ beendet das Angebot. */
    dismissable?: boolean;
  }

  let { dismissable = false }: Props = $props();

  let busy = $state(false);

  // Die Kategorien der Vorlage hängen als Laternen an zwei Bögen; Maße im Raster 354 × 82. Der Bogen
  // „M0 10 Q88.5 58 177 10“ hat bei t die Höhe 10 + 96·t·(1 − t).
  const perArc = Math.ceil(TEMPLATE_CATEGORIES.length / 2);
  const lanterns = TEMPLATE_CATEGORIES.map(({ key }, index) => {
    const at = ((index % perArc) + 0.5) / perArc;
    return { key, x: (Math.floor(index / perArc) + at) * 177, y: 10 + 96 * at * (1 - at) };
  });

  async function run(action: () => Promise<unknown>): Promise<void> {
    busy = true;
    try {
      await action();
    } finally {
      busy = false;
    }
  }
</script>

<!-- Nach Laden oder Ablehnen ist die Vorlage entschieden; ein weiteres Laden würde nichts mehr anlegen. -->
{#if !store.meta.onboarded}
  <section class="offer" aria-label={t('template.offer.title')}>
    <svg class="garland" viewBox="0 0 354 82" aria-hidden="true" focusable="false">
      <path class="string" d="M0 10Q88.5 58 177 10Q265.5 58 354 10" />
      {#each lanterns as { key, x, y } (key)}
        <path class="string" d="M{x} {y}v9" />
        <circle cx={x} cy={y + 23} r="14.5" style:fill="var(--k-{key})" />
        <g class="icon" transform="translate({x - 8.5} {y + 14.5})"><Icon name={key as IconName} size={17} /></g>
      {/each}
    </svg>
    <h2 class="type-display">{t('template.offer.title')}</h2>
    <p>{t('template.offer.text')}</p>
    <ul class="facts">
      <li><span class="number type-display">{TEMPLATE_TASKS.length}</span> {t('template.offer.tasks')}</li>
      <li><span class="number type-display">{TEMPLATE_CATEGORIES.length}</span> {t('template.offer.categories')}</li>
    </ul>
    <div class="actions">
      <Button variant="primary" disabled={busy} onclick={() => run(applyTemplate)}>{t('template.offer.load')}</Button>
      {#if dismissable}
        <Button variant="plain" disabled={busy} onclick={() => run(declineTemplate)}>{t('template.offer.skip')}</Button>
      {/if}
    </div>
  </section>
{/if}

<style>
  /* Weiße Bahn über die ganze Breite; die Girlande hängt von ihrer Oberkante. */
  .offer {
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin-inline: calc(-1 * var(--bleed-left, 0px)) calc(-1 * var(--bleed-right, 0px));
    padding: 0 var(--bleed-right, 0px) 20px var(--bleed-left, 0px);
    background: var(--c-surface);
    border-block: 1px solid var(--c-line);
  }

  .garland {
    display: block;
    width: 100%;
    max-width: 440px;
    height: auto;
    margin: 6px auto 4px;
    fill: none;
  }

  .string {
    stroke: var(--c-gold);
    stroke-width: 1.5;
  }

  circle {
    stroke: var(--c-gold);
    stroke-width: 1.5;
  }

  .icon {
    color: var(--c-on-accent);
  }

  p {
    color: var(--c-text-muted);
    text-wrap: pretty;
  }

  .facts {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--gap);
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: var(--fs-small);
  }

  .number {
    display: block;
    font-size: var(--fs-display);
    color: var(--c-accent);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--gap-small);
  }
</style>
