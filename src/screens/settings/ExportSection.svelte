<script lang="ts">
  import { assigneeLabel, categoryName } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { budgetCsv, csvFile, guestsCsv, vendorsCsv, type CsvEnv } from '../../lib/export/csv';
  import ShareButton from '../../lib/export/ShareButton.svelte';
  import { i18n, INTL_LOCALE, t } from '../../lib/i18n/index.svelte';

  // Erst beim Tippen gebaut, damit Sprache und Stand der Datei dem Moment des Exports entsprechen.
  const env = (): CsvEnv => ({ t, locale: INTL_LOCALE[i18n.locale], categoryName, assigneeLabel });

  const makeBudget = (): File =>
    csvFile(
      t('exports.files.budget'),
      budgetCsv(
        {
          items: store.list('budgetItem'),
          payments: store.list('payment'),
          vendors: store.list('vendor'),
          categories: store.list('category'),
        },
        env(),
      ),
    );

  const makeGuests = (): File =>
    csvFile(
      t('exports.files.guests'),
      guestsCsv(
        {
          guests: store.list('guest'),
          gifts: store.list('gift'),
          seats: store.list('seat'),
          tables: store.list('table'),
        },
        env(),
      ),
    );

  const makeVendors = (): File =>
    csvFile(
      t('exports.files.vendors'),
      vendorsCsv(
        {
          vendors: store.list('vendor'),
          offers: store.list('offer'),
          items: store.list('budgetItem'),
          categories: store.list('category'),
        },
        env(),
      ),
    );

  // jsPDF und die Schriften kommen erst beim Tippen: nicht im Startpaket.
  const makePdf = async (): Promise<File> => (await import('../../lib/pdf/pdf')).pdfFile();
</script>

<section class="group">
  <h2>{t('exports.csv.heading')}</h2>
  <ShareButton label={t('exports.csv.budget')} make={makeBudget} />
  <ShareButton label={t('exports.csv.guests')} make={makeGuests} />
  <ShareButton label={t('exports.csv.vendors')} make={makeVendors} />
  <p class="note">{t('exports.csv.hint')}</p>
  <ShareButton label={t('exports.pdf.button')} make={makePdf} />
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

    /* Abstand zum PDF-Knopf: Der Hinweis gehört sichtbar zu den CSV-Knöpfen darüber. */
    margin-bottom: 12px;
  }
</style>
