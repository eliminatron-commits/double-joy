<script lang="ts">
  import { store } from '../../lib/db/store.svelte';
  import { BackupError, backupFile, createBackup, parseBackup } from '../../lib/export/json';
  import ShareButton from '../../lib/export/ShareButton.svelte';
  import { formatDateTime } from '../../lib/i18n/format';
  import { t } from '../../lib/i18n/index.svelte';
  import List from '../../lib/ui/List.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';
  import Medal from './Medal.svelte';

  let message = $state<{ text: string; ok: boolean } | undefined>();

  // Ob das System den Speicher dauerhaft zugesichert hat. Fehlt die Schnittstelle, bleibt die Zeile weg.
  let persisted = $state<boolean>();
  void navigator.storage
    ?.persisted?.()
    .then((value) => (persisted = value))
    .catch(() => undefined);

  function makeBackup(): File {
    return backupFile(createBackup(store.everything(), store.schemaVersion));
  }

  async function onfile(event: Event): Promise<void> {
    const field = event.currentTarget as HTMLInputElement;
    const file = field.files?.[0];
    field.value = '';
    if (!file) return;
    message = undefined;
    let records: ReturnType<typeof parseBackup>;
    try {
      records = parseBackup(await file.text(), store.schemaVersion);
    } catch (error) {
      const problem = error instanceof BackupError ? error.problem : 'invalid-record';
      message = { text: t(`exports.backup.problems.${problem}`), ok: false };
      return;
    }
    const paired = store.meta.pairing !== undefined;
    const question = t(paired ? 'exports.backup.confirmReplacePaired' : 'exports.backup.confirmReplace', {
      count: records.filter((record) => !record.deleted).length,
    });
    if (!window.confirm(question)) return;
    try {
      // Gekoppelt gewinnt die Sicherung überall; nicht gekoppelt behalten die Datensätze ihre Zeitstempel.
      await store.restore(records, paired ? 'restamp' : 'keepStamps');
      message = { text: t('exports.backup.done'), ok: true };
    } catch {
      // Die Sicherung war gültig, das Schreiben ist gescheitert – oder hat nur nicht rechtzeitig
      // geantwortet und ist doch angekommen. Was gilt, zeigt erst das Neuladen; dazu rät auch die
      // Meldung über der Tab-Leiste.
      message = { text: t('exports.backup.problems.storage'), ok: false };
    }
  }
</script>

<section class="group">
  <List heading={t('exports.backup.heading')} large>
    <ShareButton
      label={t('exports.backup.export')}
      subtitle={store.meta.lastBackupAt
        ? t('exports.backup.last', { date: formatDateTime(store.meta.lastBackupAt) })
        : t('exports.backup.never')}
      make={makeBackup}
      ondone={() => void store.setMeta('lastBackupAt', Date.now())}
    >
      {#snippet leading()}<Medal icon="upload" />{/snippet}
    </ShareButton>
    <ListRow title={t('exports.backup.import')}>
      {#snippet leading()}<Medal icon="download" />{/snippet}
      {#snippet action()}
        <!-- Das unsichtbare Dateifeld liegt über der ganzen Zeile: Der Finger trifft es direkt, iOS öffnet
             die Auswahl ohne nachgebildeten Klick. Ohne Einschränkung des Dateityps, weil iOS JSON-Dateien
             je nach Version sonst ausgraut. -->
        <input class="file" type="file" aria-label={t('exports.backup.import')} onchange={onfile} />
        <span class="focus"></span>
      {/snippet}
    </ListRow>
  </List>
  {#if message}
    <p class="note" class:error={!message.ok} role={message.ok ? 'status' : 'alert'}>{message.text}</p>
  {/if}
  {#if persisted !== undefined}
    <p class="note" data-testid="storage-status">
      {t(persisted ? 'settings.storage.persistent' : 'settings.storage.bestEffort')}
    </p>
  {/if}
</section>

<style>
  .group {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .file,
  .focus {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }

  .file {
    opacity: 0;
  }

  .focus {
    pointer-events: none;
  }

  /* Der Rahmen liegt innen: Die Zeile reicht bis an den Bildschirmrand. */
  .file:focus-visible + .focus {
    outline: 3px solid var(--c-gold);
    outline-offset: -3px;
  }

  .note {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
  }

  .note.error {
    color: var(--c-danger);
  }
</style>
