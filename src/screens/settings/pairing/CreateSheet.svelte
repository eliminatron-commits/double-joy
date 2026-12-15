<script lang="ts">
  // Erstes Gerät: Namen eintragen, Code erzeugen, Code zeigen. Der Code erscheint erst, wenn die
  // erste Übertragung geklappt hat – sonst fände das zweite Gerät unter dem Code nichts.
  import { profileName, setProfileName } from '../../../lib/data.svelte';
  import { store } from '../../../lib/db/store.svelte';
  import { t } from '../../../lib/i18n/index.svelte';
  import { profileId } from '../../../lib/model/ids';
  import { MAX_LENGTH } from '../../../lib/model/types';
  import { sync } from '../../../lib/sync/engine.svelte';
  import Button from '../../../lib/ui/Button.svelte';
  import Sheet from '../../../lib/ui/Sheet.svelte';
  import TextField from '../../../lib/ui/TextField.svelte';
  import CodeView from './CodeView.svelte';

  interface Props {
    onclose: () => void;
  }

  let { onclose }: Props = $props();

  let name = $state(store.get('profile', profileId('a'))?.name ?? '');
  let working = $state(false);
  const code = $derived(store.meta.pairing?.code);
  /** Gesendet ist, wenn seit dem Erzeugen ein Durchgang den Server erreicht hat. */
  const sent = $derived(code !== undefined && !sync.failing && !working && sync.lastSyncAt !== undefined);

  async function create(): Promise<void> {
    working = true;
    try {
      await setProfileName('a', name);
      await sync.create();
    } finally {
      working = false;
    }
  }

  async function retry(): Promise<void> {
    working = true;
    try {
      await sync.now();
    } finally {
      working = false;
    }
  }
</script>

<Sheet
  open
  title={code ? t('sync.code.title') : t('sync.create.title')}
  {onclose}
  closeLabel={code ? t('common.done') : undefined}
  primaryLabel={code ? undefined : t('sync.create.action')}
  onprimary={() => void create()}
  primaryDisabled={working}
>
  {#if !code}
    <TextField
      label={t('sync.create.yourName')}
      hint={t('sync.create.nameHint')}
      placeholder={profileName('a')}
      bind:value={name}
      maxlength={MAX_LENGTH.name}
    />
    {#if working}<p class="note" role="status">{t('sync.create.preparing')}</p>{/if}
  {:else if sent}
    <CodeView {code} />
  {:else}
    <p class="note" role="status">{working ? t('sync.create.preparing') : t('sync.create.waiting')}</p>
    {#if !working}
      <p class="note error" role="alert">{t('sync.join.problems.unreachable')}</p>
      <Button block onclick={() => void retry()}>{t('sync.create.retry')}</Button>
    {/if}
  {/if}
</Sheet>

<style>
  .note {
    color: var(--c-text-muted);
  }

  .note.error {
    color: var(--c-danger);
  }
</style>
