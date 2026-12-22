<script lang="ts">
  import { store } from '../../lib/db/store.svelte';
  import { t } from '../../lib/i18n/index.svelte';
  import { MAX_LENGTH } from '../../lib/model/types';
  import Sheet from '../../lib/ui/Sheet.svelte';
  import TextArea from '../../lib/ui/TextArea.svelte';
  import TextField from '../../lib/ui/TextField.svelte';

  interface Props {
    onclose: () => void;
  }

  let { onclose }: Props = $props();

  let title = $state('');
  let note = $state('');

  async function save(): Promise<void> {
    await store.create('paper', { title: title.trim(), steps: [], note });
    onclose();
  }
</script>

<Sheet
  open
  title={t('papers.newTitle')}
  {onclose}
  primaryLabel={t('common.save')}
  onprimary={save}
  primaryDisabled={title.trim() === ''}
>
  <TextField label={t('papers.name')} bind:value={title} maxlength={MAX_LENGTH.title} enterkeyhint="done" autocomplete="off" />
  <TextArea label={t('common.note')} bind:value={note} />
</Sheet>
