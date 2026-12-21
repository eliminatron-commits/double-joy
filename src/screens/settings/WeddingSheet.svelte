<script lang="ts">
  import { untrack } from 'svelte';
  import { updateWedding, wedding } from '../../lib/data.svelte';
  import { t } from '../../lib/i18n/index.svelte';
  import { changedFields } from '../../lib/model/changes';
  import { MAX_LENGTH, type Day } from '../../lib/model/types';
  import DateField from '../../lib/ui/DateField.svelte';
  import Sheet from '../../lib/ui/Sheet.svelte';
  import TextField from '../../lib/ui/TextField.svelte';

  interface Props {
    onclose: () => void;
  }

  let { onclose }: Props = $props();

  const saved = untrack(() => wedding());
  let date = $state<Day | undefined>(saved?.date);
  let nameA = $state(saved?.nameA ?? '');
  let nameB = $state(saved?.nameB ?? '');
  let place = $state(saved?.place ?? '');
  let birthA = $state<Day | undefined>(saved?.birthA);
  let birthB = $state<Day | undefined>(saved?.birthB);

  async function save(): Promise<void> {
    // Nur Geändertes: Was das andere Gerät inzwischen an den übrigen Angaben geändert hat, bleibt.
    const patch = changedFields(saved ?? {}, {
      date,
      nameA: nameA.trim() || undefined,
      nameB: nameB.trim() || undefined,
      place: place.trim() || undefined,
      birthA,
      birthB,
    });
    if (Object.keys(patch).length > 0) await updateWedding(patch);
    onclose();
  }
</script>

<Sheet open title={t('settings.wedding.title')} {onclose} primaryLabel={t('common.save')} onprimary={save}>
  <DateField label={t('settings.wedding.date')} hint={t('settings.wedding.hint')} bind:value={date} />
  <TextField label={t('settings.wedding.place')} bind:value={place} maxlength={MAX_LENGTH.name} autocomplete="off" />
  <TextField label={t('settings.wedding.nameA')} bind:value={nameA} maxlength={MAX_LENGTH.name} autocomplete="off" />
  <TextField
    label={t('settings.wedding.nameB')}
    hint={t('settings.wedding.namesHint')}
    bind:value={nameB}
    maxlength={MAX_LENGTH.name}
    autocomplete="off"
  />
  <DateField label={t('settings.wedding.birthA')} bind:value={birthA} />
  <DateField label={t('settings.wedding.birthB')} hint={t('settings.wedding.birthHint')} bind:value={birthB} />
</Sheet>
