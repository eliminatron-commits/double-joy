<script lang="ts">
  // Zweites Gerät: Code scannen, einfügen oder tippen; danach die Bestätigung.
  import { store } from '../../../lib/db/store.svelte';
  import { t, tn, type TextKey } from '../../../lib/i18n/index.svelte';
  import { CODE_LENGTH, parseCode } from '../../../lib/sync/code';
  import { sync } from '../../../lib/sync/engine.svelte';
  import PhonePair from '../../../lib/sync/PhonePair.svelte';
  import SyncStatus from '../../../lib/sync/SyncStatus.svelte';
  import Button from '../../../lib/ui/Button.svelte';
  import Sheet from '../../../lib/ui/Sheet.svelte';
  import TextField from '../../../lib/ui/TextField.svelte';
  import Icon from '../../../lib/ui/Icon.svelte';
  import Step from './Step.svelte';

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
    <ol class="steps">
      <Step n={1} title={t('sync.join.steps.open')}>
        <p class="note">{t('sync.join.steps.openHint')}</p>
      </Step>
      <Step n={2} title={t('sync.join.steps.enter')}>
        <div class="entry">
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
              <Icon name="qr" size={22} />{t('sync.join.scan')}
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
          {#if failure}<p class="note error" role="alert">{t(failure)}</p>{/if}
        </div>
      </Step>
      <Step n={3} title={t('sync.join.steps.pair')}>
        {#if hasData}<p class="note">{t('sync.join.mergeHint')}</p>{/if}
        {#if working}<p class="note" role="status">{t('sync.join.working')}</p>{/if}
      </Step>
    </ol>
  </Sheet>
{:else}
  <!-- Dasselbe Blatt vor und nach dem ersten Abgleich: Es wechselt oft binnen eines Augenblicks. -->
  <Sheet open title={t('sync.join.title')} {onclose} closeLabel={t('sync.join.finish')}>
    <PhonePair status={step === 'done' ? 'current' : sync.status} panel />
    {#if step === 'done'}
      <p role="status">{t('sync.join.success')}</p>
    {:else}
      <!-- Warum noch nicht abgeglichen ist, sagt der Status: offline, Update nötig oder angehalten. -->
      <SyncStatus />
      {#if sync.status === 'offline'}
        <p class="note">{t('sync.join.successPending')}</p>
        <Button block disabled={retrying || sync.running} onclick={() => void retry()}>{t('sync.create.retry')}</Button>
      {:else}
        <p class="note">{t('sync.join.pairedWaiting')}</p>
      {/if}
    {/if}
  </Sheet>
{/if}

<style>
  .steps {
    display: flex;
    flex-direction: column;
    gap: 22px;
    margin: 0;
    padding: 0;
  }

  .entry {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .note {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
  }

  .note.error {
    color: var(--c-danger);
  }
</style>
