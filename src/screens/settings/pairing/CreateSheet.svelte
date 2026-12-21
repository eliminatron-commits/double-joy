<script lang="ts">
  // Erstes Gerät: Code erzeugen, Code zeigen. Der Code erscheint erst, wenn die
  // erste Übertragung geklappt hat – sonst fände das zweite Gerät unter dem Code nichts.
  import { store } from '../../../lib/db/store.svelte';
  import { t } from '../../../lib/i18n/index.svelte';
  import { sync } from '../../../lib/sync/engine.svelte';
  import PhonePair from '../../../lib/sync/PhonePair.svelte';
  import Sheet from '../../../lib/ui/Sheet.svelte';
  import CodeView from './CodeView.svelte';
  import ShowSteps from './ShowSteps.svelte';

  interface Props {
    onclose: () => void;
  }

  let { onclose }: Props = $props();

  let working = $state(false);
  const code = $derived(store.meta.pairing?.code);

  async function create(): Promise<void> {
    working = true;
    try {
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
    <PhonePair status={sync.status} panel />
    <ShowSteps />
    <p class="note">{t('sync.intro')}</p>
    <p class="note" role="status">{t(working ? 'sync.create.preparing' : 'sync.create.waiting')}</p>
  {:else}
    <CodeView {code} />
  {/if}
</Sheet>

<style>
  .note {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
  }
</style>
