<script lang="ts">
  // Abgleich in den Einstellungen: koppeln, Zustand sehen, Code erneut zeigen, umziehen, lösen.
  import { store } from '../../../lib/db/store.svelte';
  import { t } from '../../../lib/i18n/index.svelte';
  import { sync } from '../../../lib/sync/engine.svelte';
  import SyncStatus from '../../../lib/sync/SyncStatus.svelte';
  import Button from '../../../lib/ui/Button.svelte';
  import Sheet from '../../../lib/ui/Sheet.svelte';
  import CodeView from './CodeView.svelte';
  import CreateSheet from './CreateSheet.svelte';
  import JoinSheet from './JoinSheet.svelte';

  let sheet = $state<'create' | 'join' | 'code'>();
  let message = $state<string>();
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
    message = undefined;
    working = true;
    try {
      // Ohne Verbindung bleibt der Umzug vorgemerkt; der Hinweis dazu steht im Abschnitt.
      if ((await sync.move()) === 'moved') sheet = 'code';
    } finally {
      working = false;
    }
  }

  async function unpair(): Promise<void> {
    if (!window.confirm(t('sync.confirmUnpair'))) return;
    message = undefined;
    await sync.unpair();
  }
</script>

{#if sync.available}
  <section class="group">
    <h2>{t('sync.heading')}</h2>
    {#if !sync.paired}
      <p class="note">{t('sync.intro')}</p>
      <div class="choice">
        <Button block variant="primary" onclick={() => (sheet = 'create')}>{t('sync.startCreate')}</Button>
        <p class="note">{t('sync.startCreateHint')}</p>
      </div>
      <div class="choice">
        <Button block onclick={() => (sheet = 'join')}>{t('sync.startJoin')}</Button>
        <p class="note">{t('sync.startJoinHint')}</p>
      </div>
    {:else}
      <SyncStatus />
      {#if store.meta.moved}
        <Button block variant="primary" onclick={() => (sheet = 'join')}>{t('sync.startJoin')}</Button>
      {:else if sync.moving}
        <!-- Der alte Code gilt nicht mehr, der neue erst nach dem Umzug: Solange wird keiner gezeigt. -->
        <p class="note" role="status">{t('sync.newCodePending')}</p>
        <Button block disabled={working} onclick={() => void syncNow()}>{t('sync.syncNow')}</Button>
      {:else}
        <Button block disabled={working} onclick={() => void syncNow()}>{t('sync.syncNow')}</Button>
        <Button block onclick={() => (sheet = 'code')}>{t('sync.showCode')}</Button>
        <div class="choice">
          <Button block disabled={working} onclick={() => void newCode()}>{t('sync.newCode')}</Button>
          <p class="note">{t('sync.newCodeHint')}</p>
        </div>
      {/if}
      <Button block variant="danger" onclick={() => void unpair()}>{t('sync.unpair')}</Button>
      {#if message}<p class="note error" role="alert">{message}</p>{/if}
    {/if}
  </section>

  {#if sheet === 'create'}
    <CreateSheet onclose={() => (sheet = undefined)} />
  {:else if sheet === 'join'}
    <JoinSheet onclose={() => (sheet = undefined)} />
  {:else if sheet === 'code' && code}
    <Sheet open title={t('sync.code.title')} onclose={() => (sheet = undefined)} closeLabel={t('common.done')}>
      <CodeView {code} />
    </Sheet>
  {/if}
{/if}

<style>
  .group {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  /* Abschnittsüberschrift: kräftiger als die Feldbeschriftungen darunter, auf derselben linken Kante. */
  h2 {
    font-size: var(--fs-body);
    font-weight: 600;
    color: var(--c-text);
    margin-top: 6px;
  }

  .choice {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .note {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
  }

  .note.error {
    color: var(--c-danger);
  }
</style>
