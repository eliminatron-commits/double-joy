<script lang="ts">
  import { untrack } from 'svelte';
  import { store } from '../../lib/db/store.svelte';
  import { t } from '../../lib/i18n/index.svelte';
  import { OFFICE_ID } from '../../lib/model/ids';
  import { MAX_LENGTH } from '../../lib/model/types';
  import Sheet from '../../lib/ui/Sheet.svelte';
  import TextArea from '../../lib/ui/TextArea.svelte';
  import TextField from '../../lib/ui/TextField.svelte';

  interface Props {
    onclose: () => void;
  }

  let { onclose }: Props = $props();

  const office = untrack(() => store.get('paper', OFFICE_ID));
  let title = $state(office?.title ?? '');
  let note = $state(office?.note ?? '');

  async function save(): Promise<void> {
    const data = { title: title.trim(), note: note.trim() };
    if (data.title === '' && data.note === '') await store.remove(OFFICE_ID);
    else if (store.get('paper', OFFICE_ID)) await store.update('paper', OFFICE_ID, data);
    else await store.create('paper', { ...data, steps: [] }, OFFICE_ID);
    onclose();
  }
</script>

<Sheet open title={t('papers.office.title')} {onclose} primaryLabel={t('common.save')} onprimary={save}>
  <TextField label={t('papers.office.name')} bind:value={title} maxlength={MAX_LENGTH.short} enterkeyhint="next" autocomplete="off" />
  <TextArea label={t('papers.office.note')} bind:value={note} rows={5} />
</Sheet>
