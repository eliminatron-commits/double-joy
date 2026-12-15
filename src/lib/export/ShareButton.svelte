<script lang="ts">
  import { t } from '../i18n/index.svelte';
  import Button from '../ui/Button.svelte';
  import { downloadFile, shareFile, type ShareOutcome } from './share';

  interface Props {
    label: string;
    /** Erzeugt die Datei erst beim Tippen. */
    make: () => Promise<File> | File;
    /** Wird aufgerufen, wenn die Datei geteilt oder heruntergeladen wurde. */
    ondone?: () => void;
    variant?: 'primary' | 'secondary';
  }

  let { label, make, ondone, variant = 'secondary' }: Props = $props();

  let busy = $state(false);
  let outcome = $state<ShareOutcome | 'error' | undefined>();
  // Die fertige Datei bleibt liegen: Läuft die Nutzergeste ab, genügt ein zweiter Tipp.
  let ready = $state.raw<File | undefined>();

  async function run(): Promise<void> {
    busy = true;
    outcome = undefined;
    try {
      ready = await make();
      await deliver(ready);
    } catch {
      outcome = 'error';
    } finally {
      busy = false;
    }
  }

  async function deliver(file: File): Promise<void> {
    outcome = await shareFile(file);
    if (outcome === 'shared' || outcome === 'downloaded') ondone?.();
  }

  function download(): void {
    if (!ready) return;
    downloadFile(ready);
    outcome = 'downloaded';
    ondone?.();
  }
</script>

<div class="share">
  <Button {variant} block onclick={() => void run()} disabled={busy}>
    {busy ? t('exports.preparing') : label}
  </Button>
  {#if outcome === 'needs-tap' && ready}
    <Button variant="primary" block onclick={() => void deliver(ready!)}>{t('exports.shareNow')}</Button>
  {:else if outcome === 'failed'}
    <p class="message" role="status">{t('exports.shareFailed')}</p>
    <Button block onclick={download}>{t('exports.download')}</Button>
  {:else if outcome === 'downloaded'}
    <p class="message" role="status">{t('exports.downloaded')}</p>
  {:else if outcome === 'error'}
    <p class="message" role="alert">{t('exports.failed')}</p>
  {/if}
</div>

<style>
  .share {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .message {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
  }
</style>
