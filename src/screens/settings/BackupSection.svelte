<script lang="ts">
  import { store } from '../../lib/db/store.svelte';
  import { BackupError, backupFile, createBackup, parseBackup } from '../../lib/export/json';
  import ShareButton from '../../lib/export/ShareButton.svelte';
  import { formatDateTime } from '../../lib/i18n/format';
  import { t } from '../../lib/i18n/index.svelte';

  let message = $state<{ text: string; ok: boolean } | undefined>();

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
  <h2>{t('exports.backup.heading')}</h2>
  <ShareButton
    label={t('exports.backup.export')}
    make={makeBackup}
    ondone={() => void store.setMeta('lastBackupAt', Date.now())}
  />
  <p class="note">
    {store.meta.lastBackupAt
      ? t('exports.backup.last', { date: formatDateTime(store.meta.lastBackupAt) })
      : t('exports.backup.never')}
  </p>
  <!-- Das unsichtbare Dateifeld liegt über der ganzen Fläche: Der Finger trifft es direkt, iOS öffnet
       die Auswahl ohne nachgebildeten Klick. Ohne Einschränkung des Dateityps, weil iOS JSON-Dateien
       je nach Version sonst ausgraut. -->
  <label class="file-button">
    <span aria-hidden="true">{t('exports.backup.import')}</span>
    <input type="file" aria-label={t('exports.backup.import')} onchange={onfile} />
  </label>
  {#if message}
    <p class="note" class:error={!message.ok} role={message.ok ? 'status' : 'alert'}>{message.text}</p>
  {/if}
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

  .file-button {
    position: relative;
    min-height: var(--tap);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 10px 18px;
    border-radius: var(--radius-small);
    border: 1px solid var(--c-line);
    background: var(--c-surface);
    color: var(--c-accent);
    font-weight: 600;
    text-align: center;
  }

  .file-button input {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    opacity: 0;
  }

  .file-button:focus-within {
    outline: 2px solid var(--c-accent);
    outline-offset: 2px;
  }

  .note {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
  }

  .note.error {
    color: var(--c-danger);
  }
</style>
