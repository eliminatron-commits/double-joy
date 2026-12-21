import { fireEvent, render, screen, within } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { store } from '../../src/lib/db/store.svelte';
import TemplateOffer from '../../src/lib/template/TemplateOffer.svelte';
import { TEMPLATE_CATEGORIES, TEMPLATE_TASKS } from '../../src/lib/template/template';
import { t } from '../../src/lib/i18n/index.svelte';
import InstallScreen from '../../src/screens/install/InstallScreen.svelte';
import SettingsScreen from '../../src/screens/settings/SettingsScreen.svelte';

let n = 0;

beforeEach(async () => {
  n += 1;
  await store.init({ dbName: `install-${n}` });
});

describe('Installationsbildschirm', () => {
  it('nennt die App und die drei Schritte und lässt sich umgehen', async () => {
    const oncontinue = vi.fn();
    render(InstallScreen, { oncontinue });
    expect(screen.getByText('Double Joy')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Auf den Home-Bildschirm legen');
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    await fireEvent.click(screen.getByRole('button', { name: 'Trotzdem im Browser fortfahren' }));
    expect(oncontinue).toHaveBeenCalledOnce();
  });

  it('schaltet die Sprache um', async () => {
    render(InstallScreen, { oncontinue: () => undefined });
    await fireEvent.click(screen.getByRole('radio', { name: 'Tiếng Việt' }));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Thêm vào Màn hình chính');
    expect(store.meta.locale).toBe('vi');
  });

  it('zeigt dieselbe Anleitung aus den Einstellungen heraus', async () => {
    render(SettingsScreen);
    await fireEvent.click(screen.getByRole('button', { name: t('install.guide') }));
    expect(within(screen.getByRole('dialog')).getAllByRole('listitem')).toHaveLength(3);
  });
});

describe('Vorlagen-Angebot', () => {
  it('nennt die wirklichen Zahlen der Vorlage', () => {
    render(TemplateOffer);
    const facts = screen.getAllByRole('listitem').map((entry) => entry.textContent?.replace(/\s+/g, ' ').trim());
    expect(facts).toEqual([
      `${TEMPLATE_TASKS.length} ${t('template.offer.tasks')}`,
      `${TEMPLATE_CATEGORIES.length} ${t('template.offer.categories')}`,
    ]);
  });
});
