<script lang="ts">
  // Abgleich im Kopf der Einstellungen, auf Lack: das Bild der beiden iPhones mit dem Zustand als Wort.
  // Ungekoppelt führen zwei Schritte zur Kopplung; gekoppelt öffnet ein Tippen Code und Kopplung.
  import { store } from '../../../lib/db/store.svelte';
  import { t } from '../../../lib/i18n/index.svelte';
  import { sync } from '../../../lib/sync/engine.svelte';
  import PhonePair from '../../../lib/sync/PhonePair.svelte';
  import SyncStatus from '../../../lib/sync/SyncStatus.svelte';
  import Button from '../../../lib/ui/Button.svelte';
  import List from '../../../lib/ui/List.svelte';
  import ListRow from '../../../lib/ui/ListRow.svelte';
  import Sheet from '../../../lib/ui/Sheet.svelte';
  import CodeView from './CodeView.svelte';
  import CreateSheet from './CreateSheet.svelte';
  import JoinSheet from './JoinSheet.svelte';
  import Medal from '../Medal.svelte';
  import Step from './Step.svelte';

  let sheet = $state<'create' | 'join' | 'details' | 'code'>();
  let working = $state(false);

  const code = $derived(store.meta.pairing?.code);

  async function syncNow(): Promise<void> {
    working = true;
    try {
      await sync.now();
    } finally {
      working = false;
    }
  }

  async function newCode(): Promise<void> {
    if (!window.confirm(t('sync.confirmNewCode'))) return;
    working = true;
    try {
      // Ohne Verbindung bleibt der Umzug vorgemerkt; der Hinweis dazu steht im Formular.
      if ((await sync.move()) === 'moved') sheet = 'code';
    } finally {
      working = false;
    }
  }

  async function unpair(): Promise<void> {
    if (!window.confirm(t('sync.confirmUnpair'))) return;
    await sync.unpair();
    sheet = undefined;
  }
</script>

<section class="sync" aria-label={t('sync.heading')}>
  <PhonePair status={sync.status} />
  {#if sync.available}
    <SyncStatus onLack />
  {:else}
    <p>{t('sync.heading')}: {t('sync.status.off')}</p>
  {/if}
  {#if sync.available && !sync.paired}
    <ol class="steps">
      <Step n={1} title={t('sync.startCreateHint')}>
        <Button onclick={() => (sheet = 'create')}>{t('sync.startCreate')}</Button>
      </Step>
      <Step n={2} title={t('sync.startJoinHint')}>
        <Button onclick={() => (sheet = 'join')}>{t('sync.startJoin')}</Button>
      </Step>
    </ol>
  {:else if sync.available}
    <div class="actions">
      {#if store.meta.moved}
        <Button small onclick={() => (sheet = 'join')}>{t('sync.startJoin')}</Button>
      {:else}
        <Button small disabled={working} onclick={() => void syncNow()}>{t('sync.syncNow')}</Button>
      {/if}
      <button type="button" class="details" onclick={() => (sheet = 'details')}>{t('sync.details')}</button>
    </div>
  {/if}
</section>

{#if sheet === 'create'}
  <CreateSheet onclose={() => (sheet = undefined)} />
{:else if sheet === 'join'}
  <JoinSheet onclose={() => (sheet = undefined)} />
{:else if sheet}
  <!-- Ein Sheet für beides: „Code anzeigen“ wechselt nur den Inhalt. -->
  <Sheet
    open
    title={sheet === 'code' ? t('sync.code.title') : t('sync.details')}
    onclose={() => (sheet = undefined)}
    closeLabel={t('common.done')}
  >
    {#if sheet === 'code' && code}
      <CodeView {code} />
    {:else}
      <SyncStatus />
      {#if sync.moving}
        <!-- Der alte Code gilt nicht mehr, der neue erst nach dem Umzug: Solange wird keiner gezeigt. -->
        <p class="hint" role="status">{t('sync.newCodePending')}</p>
      {/if}
      <List>
        {#if !store.meta.moved && !sync.moving}
          <ListRow title={t('sync.showCode')} onclick={() => (sheet = 'code')}>
            {#snippet leading()}<Medal icon="qr" />{/snippet}
          </ListRow>
          <ListRow title={t('sync.newCode')} subtitle={t('sync.newCodeHint')} onclick={() => void newCode()}>
            {#snippet leading()}<Medal icon="sync" />{/snippet}
          </ListRow>
        {/if}
        <ListRow title={t('sync.unpair')} subtitle={t('sync.unpairHint')} onclick={() => void unpair()} chevron={false}>
          {#snippet leading()}<Medal icon="offline" />{/snippet}
        </ListRow>
      </List>
    {/if}
  </Sheet>
{/if}

<style>
  .sync {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 14px;
    margin-top: 22px;
    padding-top: 18px;
    border-top: 1px solid var(--c-lack-line);
  }

  .steps {
    --step-color: var(--c-gilt);
    display: flex;
    flex-direction: column;
    gap: 14px;
    margin: 0;
    padding: 0;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }

  /* Die Fläche des Knopfs reicht über das ganze Bild: Tippen auf die iPhones öffnet dasselbe. */
  .details {
    min-height: var(--tap);
    padding: 10px 16px;
    border: 1px solid var(--c-lack-line);
    border-radius: 999px;
    background: var(--c-lack-well);
    color: var(--c-on-lack);
    font-size: var(--fs-small);
    font-weight: 600;
  }

  .details::after {
    content: '';
    position: absolute;
    inset: 0;
  }

  .actions > :global(.button) {
    position: relative;
    z-index: 1;
  }

  .hint {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
  }
</style>
