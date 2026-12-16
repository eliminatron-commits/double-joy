<script lang="ts">
  // Erstes Gerät: Namen eintragen, Code erzeugen, Code zeigen. Der Code erscheint erst, wenn die
  // erste Übertragung geklappt hat – sonst fände das zweite Gerät unter dem Code nichts.
  import { profileName, setProfileName } from '../../../lib/data.svelte';
  import { store } from '../../../lib/db/store.svelte';
  import { t } from '../../../lib/i18n/index.svelte';
  import { profileId } from '../../../lib/model/ids';
  import { MAX_LENGTH } from '../../../lib/model/types';
  import { sync } from '../../../lib/sync/engine.svelte';
  import Sheet from '../../../lib/ui/Sheet.svelte';
  import TextField from '../../../lib/ui/TextField.svelte';
  import CodeView from './CodeView.svelte';

  interface Props {
    onclose: () => void;
  }

  let { onclose }: Props = $props();

  // Ein Gerät, das schon ein Profil hat (z. B. nach „Kopplung lösen“), behält es beim Erzeugen.
  const me = store.meta.myProfile ?? 'a';
  let name = $state(store.get('profile', profileId(me))?.name ?? '');
  let working = $state(false);
  const code = $derived(store.meta.pairing?.code);

  async function create(): Promise<void> {
    working = true;
    try {
      await setProfileName(me, name);
      await sync.create();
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
  onprimary={create}
  primaryDisabled={working}
>
  {#if !code}
    <TextField
      label={t('sync.create.yourName')}
      hint={t('sync.create.nameHint')}
      placeholder={profileName(me)}
      bind:value={name}
      maxlength={MAX_LENGTH.name}
    />
    {#if working}<p class="note" role="status">{t('sync.create.preparing')}</p>{/if}
  {:else}
    <CodeView {code} />
  {/if}
</Sheet>

<style>
  .note {
    color: var(--c-text-muted);
  }
</style>
