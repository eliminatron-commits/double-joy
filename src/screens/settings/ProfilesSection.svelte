<script lang="ts">
  import { myProfile, profileName, setProfileName } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { t } from '../../lib/i18n/index.svelte';
  import { profileId } from '../../lib/model/ids';
  import { MAX_LENGTH, type ProfileKey } from '../../lib/model/types';
  import Segmented from '../../lib/ui/Segmented.svelte';
  import TextField from '../../lib/ui/TextField.svelte';

  const stored = (key: ProfileKey): string => store.get('profile', profileId(key))?.name ?? '';

  // Solange getippt wird, hält der Entwurf den Text; gespeichert wird erst beim Verlassen des Feldes.
  // Ohne Entwurf zeigt das Feld den Speicher, so erscheint ein per Abgleich eingetroffener Name sofort.
  let draft = $state<Record<ProfileKey, string | undefined>>({ a: undefined, b: undefined });

  async function commit(key: ProfileKey): Promise<void> {
    const text = draft[key];
    if (text === undefined) return;
    await setProfileName(key, text);
    draft[key] = undefined;
  }

  const deviceOptions = $derived(
    (['a', 'b'] as const).map((value) => ({ value, label: profileName(value) })),
  );
</script>

<section class="group">
  <h2>{t('settings.profiles.heading')}</h2>
  <TextField
    label={t('settings.profiles.nameA')}
    bind:value={() => draft.a ?? stored('a'), (text: string) => (draft.a = text)}
    placeholder={t('common.profiles.a')}
    maxlength={MAX_LENGTH.name}
    autocomplete="off"
    enterkeyhint="done"
    onchange={() => void commit('a')}
  />
  <TextField
    label={t('settings.profiles.nameB')}
    bind:value={() => draft.b ?? stored('b'), (text: string) => (draft.b = text)}
    placeholder={t('common.profiles.b')}
    maxlength={MAX_LENGTH.name}
    autocomplete="off"
    enterkeyhint="done"
    onchange={() => void commit('b')}
  />
  <Segmented
    label={t('settings.profiles.thisDevice')}
    showLabel
    options={deviceOptions}
    value={myProfile()}
    onchange={(key: ProfileKey) => void store.setMeta('myProfile', key)}
  />
  <p class="note">{t('settings.profiles.hint')}</p>
</section>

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

  .note {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
  }
</style>
