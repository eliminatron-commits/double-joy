<script lang="ts">
  // Zeigt den Paar-Code als QR-Code und als Text. Der QR-Baustein wird erst hier nachgeladen.
  import { t } from '../../../lib/i18n/index.svelte';
  import { store } from '../../../lib/db/store.svelte';
  import { formatCode } from '../../../lib/sync/code';
  import { sync } from '../../../lib/sync/engine.svelte';
  import Button from '../../../lib/ui/Button.svelte';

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

  const qr = $derived(import('../../../lib/sync/qr').then((module) => module.qrSvg(code)));

  async function copy(): Promise<void> {
    await navigator.clipboard.writeText(formatCode(code));
    copied = true;
  }
</script>

{#if !roomReady}
  <div class="code-view">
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
<div class="code-view">
  {#await qr then svg}
    <!-- Das SVG stammt aus dem eigenen QR-Baustein und enthält nur Rechtecke. -->
    <div class="qr" role="img" aria-label={t('sync.code.qrLabel')}>{@html svg}</div>
  {/await}
  <p class="code" data-testid="pair-code">{formatCode(code)}</p>
  <Button onclick={() => void copy()}>{copied ? t('sync.code.copied') : t('sync.code.copy')}</Button>
  <p class="hint">{t('sync.code.scanHint')}</p>
  <p class="hint">{t('sync.code.secretHint')}</p>
</div>
{/if}

<style>
  .code-view {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 14px;
    text-align: center;
  }

  .qr {
    width: min(260px, 70vw);
    aspect-ratio: 1;
    padding: 8px;
    background: var(--c-qr-ground);
    border: 1px solid var(--c-line);
    border-radius: var(--radius-small);
  }

  .qr :global(svg) {
    display: block;
    width: 100%;
    height: 100%;
  }

  .code {
    font-size: 1.125rem;
    font-weight: 600;
    letter-spacing: 0.04em;
    font-variant-numeric: tabular-nums;
    overflow-wrap: anywhere;
    user-select: all;
    -webkit-user-select: all;
  }

  .hint {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
  }

  .hint.error {
    color: var(--c-danger);
  }
</style>
