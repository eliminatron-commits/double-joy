<script lang="ts">
  // Zeigt den Paar-Code als QR-Code und als Text. Der QR-Baustein wird erst hier nachgeladen.
  import { t } from '../../../lib/i18n/index.svelte';
  import { store } from '../../../lib/db/store.svelte';
  import { formatCode } from '../../../lib/sync/code';
  import { sync } from '../../../lib/sync/engine.svelte';
  import Button from '../../../lib/ui/Button.svelte';
  import Icon from '../../../lib/ui/Icon.svelte';
  import ShowSteps from './ShowSteps.svelte';

  interface Props {
    code: string;
  }

  let { code }: Props = $props();
  let copied = $state(false);
  let retrying = $state(false);

  // Erst wenn dieses Gerät etwas aus dem Raum geholt hat (mindestens sein eigenes Echo), liegt dort
  // etwas: Vorher fände das zweite Gerät unter dem Code nichts.
  const roomReady = $derived((store.meta.cursor ?? 0) > 0);

  async function retry(): Promise<void> {
    retrying = true;
    try {
      await sync.now();
    } finally {
      retrying = false;
    }
  }

  // Dieselben Vierergruppen wie beim Kopieren; der Trennstrich gehört zum Text, zu sehen sind nur die Blöcke.
  const groups = $derived(formatCode(code).split('-'));

  const qr = $derived(import('../../../lib/sync/qr').then((module) => module.qrSvg(code)));

  async function copy(): Promise<void> {
    await navigator.clipboard.writeText(formatCode(code));
    copied = true;
  }
</script>

{#if !roomReady}
  <div class="waiting">
    {#if sync.status === 'stopped'}
      <!-- Ohne Speicher gibt es keinen Abgleich; den Grund und den Ausweg nennt die Meldung über der Tab-Leiste. -->
      <p class="hint error" role="alert">{t('sync.detail.stopped')}</p>
    {:else}
      <p class="hint" role="status">{retrying || sync.running ? t('sync.create.preparing') : t('sync.create.waiting')}</p>
    {/if}
    {#if sync.failing && !retrying}
      <p class="hint error" role="alert">{t('sync.join.problems.unreachable')}</p>
      <Button onclick={() => void retry()}>{t('sync.create.retry')}</Button>
    {/if}
  </div>
{:else}
  <div class="plate">
    <div class="qr">
      {#await qr then svg}
        <!-- Das SVG stammt aus dem eigenen QR-Baustein und enthält nur Rechtecke. -->
        <div class="modules" role="img" aria-label={t('sync.code.qrLabel')}>{@html svg}</div>
      {/await}
    </div>
    <p class="code" data-testid="pair-code">
      {#each groups as group, index (index)}<span class="block">{group}{#if index < groups.length - 1}<span class="visually-hidden">-</span>{/if}</span>{/each}
    </p>
    <Button onclick={() => void copy()}>
      <Icon name={copied ? 'check' : 'copy'} size={20} />{copied ? t('sync.code.copied') : t('sync.code.copy')}
    </Button>
  </div>
  <ShowSteps created />
  <p class="hint">{t('sync.code.secretHint')}</p>
{/if}

<style>
  .waiting {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 14px;
  }

  /* Weiße Bahn über die ganze Breite: Der QR-Code steht auf reinem Weiß, ohne Rahmen in seiner Ruhezone. */
  .plate {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 16px;
    margin: -20px calc(-1 * var(--bleed-right)) 6px calc(-1 * var(--bleed-left));
    padding: 14px var(--bleed-right) 22px var(--bleed-left);
    background: var(--c-qr-ground);
    border-bottom: 1px solid var(--c-line);
  }

  /* Der Platz steht vorab fest, damit beim Nachladen nichts springt. */
  .qr {
    width: min(320px, 100%);
    aspect-ratio: 1;
  }

  .modules :global(svg) {
    display: block;
    width: 100%;
    height: 100%;
  }

  .code {
    display: grid;
    grid-template-columns: repeat(3, auto);
    gap: 8px;
    user-select: all;
    -webkit-user-select: all;
  }

  .block {
    position: relative;
    padding: 6px 10px;
    border-radius: var(--radius-small);
    background: var(--c-surface-2);
    font-size: 1.375rem;
    font-weight: 600;
    letter-spacing: 0.08em;
    text-align: center;
    font-variant-numeric: tabular-nums;
  }

  .hint {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
  }

  .hint.error {
    color: var(--c-danger);
  }
</style>
