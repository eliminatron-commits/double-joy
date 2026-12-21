// Ablauf Bräuche und Sätze: Bräuche aufklappen, Verweis auf das eigene Programm, Sätze nach Gruppen,
// Großanzeige mit Blättern und Vorlesen; Layout in beiden Sprachen.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { setLanguage, type SeedRecord } from './helpers/app';
import { checkScreen, openFixed, rec, sheet, texts, wedding, WEDDING, type Texts } from './helpers/data';
import { CUSTOMS, PHRASES } from '../src/lib/template/culture';

const main = (page: Page): Locator => page.getByRole('main');
const custom = (page: Page, key: string): Locator => page.locator(`[data-custom="${key}"]`);
const fold = (page: Page, key: string): Locator => custom(page, key).getByRole('button').first();
const phrase = (key: string) => PHRASES.find((entry) => entry.key === key)!;
/** Der Knopf mit dem Satz; der Vorlesen-Knopf daneben heißt anders. */
const sentence = (page: Page, text: string): Locator => main(page).getByRole('button', { name: text, exact: true });

const teaEvent = (): SeedRecord =>
  rec('event', 'tpl:event:tea', { title: '', tpl: 'tea', on: { offsetDays: 0 }, start: '09:05', place: '', dress: '', note: '' });

async function openCulture(page: Page, x: Texts): Promise<void> {
  await main(page).getByRole('button', { name: new RegExp(`^${x.t('culture.title')}`) }).tap();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(x.t('culture.title'));
}

const showPhrases = (page: Page, x: Texts): Promise<void> =>
  page.getByRole('radio', { name: x.t('culture.tabs.phrases'), exact: true }).tap();

/** Merkt sich, was vorgelesen wird; die Stimmen des Testbrowsers sind nicht verlässlich. */
async function stubSpeech(page: Page): Promise<() => Promise<{ text: string; lang: string }[]>> {
  await page.addInitScript(() => {
    const spoken: { text: string; lang: string }[] = [];
    Object.assign(window, { spokenTexts: spoken });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', {
      value: class {
        lang = '';
        constructor(public text: string) {}
      },
    });
    Object.defineProperty(window, 'speechSynthesis', {
      value: {
        cancel: () => undefined,
        getVoices: () => [],
        speak: ({ text, lang }: { text: string; lang: string }) => spoken.push({ text, lang }),
      },
    });
  });
  return () => page.evaluate(() => (window as unknown as { spokenTexts: { text: string; lang: string }[] }).spokenTexts);
}

test('Bräuche: aufklappen, lesen und zum eigenen Programmpunkt', async ({ page }) => {
  const x = texts('de');
  await openFixed(page, [wedding(WEDDING), teaEvent()]);
  await openCulture(page, x);
  await expect(page.locator('[data-custom]')).toHaveCount(CUSTOMS.length);

  await expect(page.getByText(x.t('culture.customs.teaCeremony.body'))).toHaveCount(0);
  await fold(page, 'teaCeremony').tap();
  await expect(fold(page, 'teaCeremony')).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByText(x.t('culture.customs.teaCeremony.body'))).toBeVisible();

  await custom(page, 'teaCeremony').getByRole('button', { name: new RegExp(`^${x.t('program.events.tea.title')}`) }).tap();
  const form = sheet(page, x.t('program.editTitle'));
  await expect(form.getByLabel(x.t('common.title'), { exact: true })).toHaveValue(x.t('program.events.tea.title'));
  await form.getByRole('button', { name: x.t('common.cancel'), exact: true }).tap();
  await expect(form).toBeHidden();

  await fold(page, 'teaCeremony').tap();
  await expect(page.getByText(x.t('culture.customs.teaCeremony.body'))).toHaveCount(0);
});

test('der Verweis aus dem Programm öffnet den Brauch und holt ihn ins Bild', async ({ page }) => {
  const x = texts('de');
  await openFixed(page, [wedding(WEDDING), teaEvent()]);
  await main(page).getByRole('button', { name: new RegExp(`^${x.t('program.title')}`) }).tap();
  await page.getByRole('button', { name: new RegExp(`^${x.t('program.aboutCustom')}`) }).tap();
  await expect(fold(page, 'teaCeremony')).toHaveAttribute('aria-expanded', 'true');
  await expect(fold(page, 'teaCeremony')).toBeInViewport();
});

test('Sätze: Sprung zur Gruppe, Großanzeige, blättern und vorlesen', async ({ page }) => {
  const x = texts('de');
  const spoken = await stubSpeech(page);
  await openFixed(page);
  await openCulture(page, x);
  await showPhrases(page, x);

  await page.getByRole('group', { name: x.t('culture.jump') }).getByRole('button', { name: x.t('culture.groups.emergency') }).tap();
  const group = PHRASES.filter((entry) => entry.group === 'emergency');
  await expect(sentence(page, group[0]!.vi)).toBeInViewport();
  await sentence(page, group[0]!.vi).tap();

  const big = sheet(page, x.t('culture.groups.emergency'));
  await expect(big.locator('.big')).toHaveText(group[0]!.vi);
  // Groß heißt groß: mindestens doppelt so hoch wie eine Überschrift, und kein Wort bricht um.
  expect(await big.locator('.big').evaluate((el) => Number.parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThan(50);
  await expect(big.getByRole('button', { name: x.t('culture.previous') })).toBeDisabled();
  await big.getByRole('button', { name: x.t('culture.next') }).tap();
  await expect(big.locator('.big')).toHaveText(group[1]!.vi);
  await big.getByRole('button', { name: x.t('culture.listen'), exact: true }).tap();
  expect(await spoken()).toEqual([{ text: group[1]!.vi, lang: 'vi-VN' }]);
  await big.getByRole('button', { name: x.t('common.close'), exact: true }).tap();
  await expect(big).toBeHidden();
});

for (const locale of ['de', 'vi'] as const) {
  test(`Bräuche und Sätze ohne verdeckte Inhalte (${locale})`, async ({ page }) => {
    const x = texts(locale);
    await stubSpeech(page);
    await openFixed(page, [wedding(WEDDING), teaEvent()]);
    await setLanguage(page, locale);
    await openCulture(page, x);
    await checkScreen(page, locale, 'customs');
    await fold(page, 'teaCeremony').tap();
    await custom(page, 'teaCeremony').evaluate((el) => el.scrollIntoView({ block: 'start' }));
    await checkScreen(page, locale, 'custom-open');

    await main(page).evaluate((el) => el.scrollTo(0, 0));
    await showPhrases(page, x);
    await page.getByRole('button', { name: x.t('culture.addressTitle'), exact: true }).tap();
    await checkScreen(page, locale, 'phrases');
    await main(page).evaluate((el) => el.scrollTo(0, el.scrollHeight));
    await checkScreen(page, locale, 'phrases-end');

    // Der längste Satz und das längste Wort der Sprache, die gelernt wird.
    const words = locale === 'de' ? ['loveForever', 'help'] : ['takeMeThere', 'niceToMeet', 'sorry'];
    for (const key of words) {
      const { group, de, vi } = phrase(key);
      await sentence(page, locale === 'de' ? vi : de).tap();
      const big = sheet(page, x.t(`culture.groups.${group}`));
      await checkScreen(page, locale, `phrase-big-${key}`);
      await big.getByRole('button', { name: x.t('common.close'), exact: true }).tap();
      await expect(big).toBeHidden();
    }
  });
}
