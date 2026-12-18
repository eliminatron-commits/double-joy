<script lang="ts">
  // Zweites Gerät: Code scannen, einfügen oder tippen; danach die Bestätigung.
  import { store } from '../../../lib/db/store.svelte';
  import { t, tn, type TextKey } from '../../../lib/i18n/index.svelte';
  import { CODE_LENGTH, parseCode } from '../../../lib/sync/code';
  import { sync } from '../../../lib/sync/engine.svelte';
  import SyncStatus from '../../../lib/sync/SyncStatus.svelte';
  import Button from '../../../lib/ui/Button.svelte';
  import Sheet from '../../../lib/ui/Sheet.svelte';
  import TextField from '../../../lib/ui/TextField.svelte';

  interface Props {
    onclose: () => void;
  }

  let { onclose }: Props = $props();

  /** `waiting`: gekoppelt, aber der erste Abgleich steht noch aus. */
  let step = $state<'code' | 'waiting' | 'done'>('code');
  let input = $state('');
  let working = $state(false);
  let scanning = $state(false);
  let failure = $state<TextKey>();

  const typed = $derived(input.replace(/[\s\-–—_.·]/g, '').length);
  const parsed = $derived(parseCode(input));
  /** Tippfehler meldet das Gerät selbst – erst, wenn die Länge stimmt, damit nichts beim Tippen aufblitzt. */
  const problem = $derived.by((): TextKey | undefined => {
    if ('code' in parsed) return undefined;
    if (parsed.problem === 'length') return typed > CODE_LENGTH ? 'sync.join.problems.tooLong' : undefined;
    return `sync.join.problems.${parsed.problem}`;
  });
  const hasData = $derived(store.everything().some((record) => !record.deleted));

  async function join(): Promise<void> {
    if (!('code' in parsed) || working) return;
    working = true;
    failure = undefined;
    try {
      const result = await sync.join(parsed.code);
      if (result !== 'ok') {
        failure = `sync.join.problems.${result}`;
        return;
      }
      // „Gekoppelt“ erst melden, wenn der erste Abgleich die Daten des anderen Geräts gebracht hat.
      step = synced() ? 'done' : 'waiting';
    } finally {
      working = false;
    }
  }

  /** Ein Abgleich ist durchgelaufen: nicht offline, nicht angehalten, kein „Update nötig“. */
  const synced = (): boolean => !sync.running && (sync.status === 'current' || sync.status === 'pending');

  $effect(() => {
    if (step !== 'waiting') return;
    if (synced()) step = 'done';
    // Der nachgeholte Abgleich fand einen Umzugs-Vermerk: Der Code ist veraltet. Wie beim Koppeln
    // selbst geht es zurück zur Eingabe – dort wird der neue Code gescannt.
    else if (sync.status === 'moved') {
      failure = 'sync.join.problems.moved';
      step = 'code';
    }
  });

  let retrying = $state(false);
  async function retry(): Promise<void> {
    retrying = true;
    try {
      await sync.now();
    } catch {
      // Was schiefging, zeigt der Status im Formular.
    } finally {
      retrying = false;
    }
  }

  function scanned(text: string): void {
    const result = parseCode(text);
    if (!('code' in result)) {
      failure = 'sync.join.notACode';
      return;
    }
    scanning = false;
    input = result.code;
    void join();
  }
</script>

{#if step === 'code'}
  <Sheet
    open
    title={t('sync.join.title')}
    {onclose}
    primaryLabel={t('sync.join.action')}
    onprimary={join}
    primaryDisabled={!('code' in parsed) || working}
  >
    {#if scanning}
      {#await import('./Scanner.svelte') then { default: Scanner }}
        <Scanner
          ontext={scanned}
          onerror={() => {
            scanning = false;
            failure = 'sync.join.cameraFailed';
          }}
        />
      {/await}
      <p class="note">{t('sync.join.scanHint')}</p>
      <Button block onclick={() => (scanning = false)}>{t('sync.join.stopScan')}</Button>
    {:else}
      <Button
        block
        variant="primary"
        onclick={() => {
          failure = undefined;
          scanning = true;
        }}
      >
        {t('sync.join.scan')}
      </Button>
    {/if}
    <TextField
      label={t('sync.join.codeLabel')}
      hint={typed > 0 && typed < CODE_LENGTH ? tn('sync.join.remaining', CODE_LENGTH - typed) : t('sync.join.codeHint')}
      error={problem ? t(problem) : undefined}
      bind:value={input}
      maxlength={60}
      autocapitalize="characters"
      autocomplete="off"
      autocorrect="off"
      spellcheck={false}
      enterkeyhint="go"
    />
    {#if hasData}<p class="note">{t('sync.join.mergeHint')}</p>{/if}
    {#if working}<p class="note" role="status">{t('sync.join.working')}</p>{/if}
    {#if failure}<p class="note error" role="alert">{t(failure)}</p>{/if}
  </Sheet>
{:else if step === 'waiting'}
  <Sheet open title={t('sync.join.title')} {onclose} closeLabel={t('common.done')}>
    <!-- Warum noch nicht abgeglichen ist, sagt der Status: offline, Update nötig oder angehalten. -->
    <SyncStatus />
    {#if sync.status === 'offline'}
      <p class="note">{t('sync.join.successPending')}</p>
      <Button block disabled={retrying || sync.running} onclick={() => void retry()}>{t('sync.create.retry')}</Button>
    {:else}
      <p class="note">{t('sync.join.pairedWaiting')}</p>
    {/if}
  </Sheet>
{:else}
  <Sheet open title={t('sync.join.title')} {onclose} closeLabel={t('sync.join.finish')}>
    <p class="note" role="status">{t('sync.join.success')}</p>
  </Sheet>
{/if}

<style>
  .note {
    color: var(--c-text-muted);
  }

  .note.error {
    color: var(--c-danger);
  }
</style>
