<script lang="ts">
  import { clock } from '../../lib/clock.svelte';
  import { categoryName, head, plannedItems } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { budgetCsv, csvFile, guestsCsv, vendorsCsv, type CsvEnv } from '../../lib/export/csv';
  import ShareButton from '../../lib/export/ShareButton.svelte';
  import { i18n, INTL_LOCALE, t } from '../../lib/i18n/index.svelte';
  import List from '../../lib/ui/List.svelte';
  import Medal from './Medal.svelte';

  // Erst beim Tippen gebaut, damit Sprache und Stand der Datei dem Moment des Exports entsprechen.
  const env = (): CsvEnv => ({ t, locale: INTL_LOCALE[i18n.locale], categoryName });

  const makeBudget = (): File =>
    csvFile(
      t('exports.files.budget'),
      budgetCsv(
        {
          items: plannedItems(),
          payments: store.list('payment'),
          vendors: store.list('vendor'),
          categories: store.list('category'),
          today: clock.today,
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
          head: head(),
        },
        env(),
      ),
    );

  // jsPDF und die Schriften kommen erst beim Tippen: nicht im Startpaket.
  const makePdf = async (): Promise<File> => (await import('../../lib/pdf/pdf')).pdfFile();
</script>

<section class="group">
  <List heading={t('exports.csv.heading')} large>
    <ShareButton label={t('exports.pdf.button')} make={makePdf}>
      {#snippet leading()}<Medal icon="overview" />{/snippet}
    </ShareButton>
    <ShareButton label={t('exports.csv.budget')} make={makeBudget}>
      {#snippet leading()}<Medal icon="budget" />{/snippet}
    </ShareButton>
    <ShareButton label={t('exports.csv.guests')} make={makeGuests}>
      {#snippet leading()}<Medal icon="guests" />{/snippet}
    </ShareButton>
    <ShareButton label={t('exports.csv.vendors')} make={makeVendors}>
      {#snippet leading()}<Medal icon="vendors" />{/snippet}
    </ShareButton>
  </List>
  <p class="note">{t('exports.csv.hint')}</p>
</section>

<style>
  .group {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .note {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
  }
</style>
