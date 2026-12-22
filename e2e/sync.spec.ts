// Zwei gekoppelte „iPhones“ (zwei Browser-Kontexte) gegen den lokalen Sync-Server mit D1.
import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { readRecords, seed, setLanguage, type SeedRecord } from './helpers/app';
import { expectScreenOk, shoot, simulateSafeArea } from './helpers/layout';
import {
  addGuest,
  closePhones,
  createCode,
  goOffline,
  goOnline,
  joinWithCode,
  newPhone,
  openSettings,
  status,
  syncNow,
  SYNC_ORIGIN,
  type Phone,
} from './helpers/sync';

test.setTimeout(90_000);
test.afterEach(closePhones);

async function pair(browser: Parameters<typeof newPhone>[0]): Promise<{ a: Phone; b: Phone; code: string }> {
  const a = await newPhone(browser);
  const b = await newPhone(browser);
  const code = await createCode(a.page);
  await joinWithCode(b.page, code);
  return { a, b, code };
}

/** Code zeigen, umziehen und lösen liegen hinter „Code und Kopplung“. */
const openDetails = (page: Phone['page']) => page.getByRole('button', { name: 'Code und Kopplung' }).tap();

const guestRow = (phone: Phone, name: string) => phone.page.getByRole('listitem').filter({ hasText: name });

async function showGuests(phone: Phone): Promise<void> {
  await phone.page.locator('[data-tab="guests"]').tap();
}

test('Koppeln per getipptem Code: beide Geräte sind danach aktuell, und der Code erscheint in keiner Anfrage', async ({ browser }) => {
  const { a, b, code } = await pair(browser);
  expect(code).toMatch(/^([0-9A-Z]{4}-){5}[0-9A-Z]{4}$/);

  await syncNow(b.page);
  await syncNow(a.page);
  for (const phone of [a, b]) {
    await openSettings(phone.page);
    await expect(status(phone.page)).toHaveAttribute('data-sync-status', 'current');
  }
  // Der Code erscheint in keiner Anfrage.
  const plain = code.replace(/-/g, '');
  for (const request of [...a.requests, ...b.requests]) {
    expect(request).not.toContain(plain);
    expect(request).not.toContain(code);
  }
});

test('Änderungen wandern von A nach B und von B nach A', async ({ browser }) => {
  const { a, b } = await pair(browser);
  await addGuest(a.page, 'Gast von A');
  await syncNow(a.page);
  await syncNow(b.page);
  await showGuests(b);
  await expect(guestRow(b, 'Gast von A')).toBeVisible();

  await addGuest(b.page, 'Mẫu Ắng von B');
  await syncNow(b.page);
  await syncNow(a.page);
  await showGuests(a);
  await expect(guestRow(a, 'Mẫu Ắng von B')).toBeVisible();
  await expect(guestRow(a, 'Gast von A')).toBeVisible();
});

test('ohne Zutun: eine Änderung kommt nach wenigen Sekunden beim anderen Gerät an, wenn es in die App zurückkehrt', async ({ browser }) => {
  const { a, b } = await pair(browser);
  await addGuest(a.page, 'Gast ohne Knopf');
  // A sendet zwei Sekunden nach der Änderung von selbst.
  await openSettings(a.page);
  await expect(status(a.page)).toHaveAttribute('data-sync-status', 'current', { timeout: 10_000 });
  // B kehrt in die App zurück (iOS meldet das als Sichtbarkeitswechsel).
  await b.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await showGuests(b);
  await expect(guestRow(b, 'Gast ohne Knopf')).toBeVisible({ timeout: 10_000 });
});

test('Offline-Phase: Status zeigt ausstehend und offline, danach holt das Gerät nach', async ({ browser }) => {
  const { a, b } = await pair(browser);
  await syncNow(a.page);
  await expect(status(a.page)).toHaveAttribute('data-sync-status', 'current');

  await goOffline(a);
  await addGuest(a.page, 'Gast aus dem Funkloch');
  await openSettings(a.page);
  await expect(status(a.page)).toHaveAttribute('data-sync-status', /pending|offline/);
  await a.page.getByRole('button', { name: 'Jetzt abgleichen' }).tap();
  await expect(status(a.page)).toHaveAttribute('data-sync-status', 'offline');
  await expect(status(a.page)).toContainText('Offline');

  await syncNow(b.page);
  await showGuests(b);
  await expect(guestRow(b, 'Gast aus dem Funkloch')).toHaveCount(0);

  await goOnline(a);
  await syncNow(a.page);
  await expect(status(a.page)).toContainText('Aktuell');
  await syncNow(b.page);
  await showGuests(b);
  await expect(guestRow(b, 'Gast aus dem Funkloch')).toBeVisible();
});

test('gleichzeitige Änderung desselben Datensatzes endet auf beiden Geräten gleich: die letzte gewinnt', async ({ browser }) => {
  const { a, b } = await pair(browser);
  await addGuest(a.page, 'Gast Eins');
  await syncNow(a.page);
  await syncNow(b.page);

  const editNote = async (phone: Phone, note: string): Promise<void> => {
    await showGuests(phone);
    await guestRow(phone, 'Gast Eins').getByRole('button').first().tap();
    await phone.page.getByLabel('Notiz').fill(note);
    await phone.page.getByRole('button', { name: 'Speichern', exact: true }).tap();
  };
  await goOffline(a);
  await goOffline(b);
  await editNote(a, 'Notiz von A (früher)');
  await a.page.waitForTimeout(50);
  await editNote(b, 'Notiz von B (später)');
  await goOnline(a);
  await goOnline(b);
  // B sendet zuerst, A danach – trotzdem gewinnt die spätere Änderung.
  await syncNow(b.page);
  await syncNow(a.page);
  await syncNow(b.page);

  for (const phone of [a, b]) {
    const guests = (await readRecords(phone.page)).filter((record) => record.type === 'guest');
    expect(guests).toHaveLength(1);
    expect(guests[0]!.note).toBe('Notiz von B (später)');
  }
  expect((await readRecords(a.page)).sort(byId)).toEqual((await readRecords(b.page)).sort(byId));
});

const byId = (x: SeedRecord, y: SeedRecord): number => x.id.localeCompare(y.id);

test('ein Tippfehler im Code wird auf dem Gerät erkannt; ein unbekannter Code liefert nichts', async ({ browser }) => {
  const a = await newPhone(browser);
  const b = await newPhone(browser);
  const code = await createCode(a.page);

  await openSettings(b.page);
  await b.page.getByRole('button', { name: 'Code scannen oder eingeben' }).tap();
  // Ein Zeichen vertauscht: Die Prüfzeichen passen nicht mehr.
  const plain = code.replace(/-/g, '');
  const swapped = plain[0] === plain[1] ? `${plain[0] === 'A' ? 'B' : 'A'}${plain.slice(1)}` : plain[1]! + plain[0]! + plain.slice(2);
  const before = b.requests.length;
  await b.page.getByLabel('Paar-Code').fill(swapped);
  await expect(b.page.getByText('Tippfehler')).toBeVisible();
  await expect(b.page.getByRole('button', { name: 'Koppeln', exact: true })).toBeDisabled();
  expect(b.requests.length).toBe(before);

  // Ein gültiger, aber fremder Code: Der Raum ist leer.
  const c = await newPhone(browser);
  const other = await createCode(c.page);
  await openDetails(c.page);
  await c.page.getByRole('button', { name: 'Kopplung lösen' }).tap();
  expect(other).not.toBe(code);
  const unknown = await c.page.evaluate(async () => {
    // Derselbe Baustein wie in der App erzeugt einen Code, den es auf dem Server nicht gibt.
    const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
    const random = Array.from(crypto.getRandomValues(new Uint8Array(22)), (byte) => alphabet[byte & 31]).join('');
    let sum = 0;
    let weight = 1;
    for (const char of random) {
      weight = (weight * 2) % 1021;
      sum = (sum + alphabet.indexOf(char) * weight) % 1021;
    }
    return random + alphabet[sum >> 5] + alphabet[sum & 31];
  });
  await b.page.getByLabel('Paar-Code').fill(unknown);
  await b.page.getByRole('button', { name: 'Koppeln', exact: true }).tap();
  await expect(b.page.getByText('Unter diesem Code liegt nichts')).toBeVisible();
  await expect(status(b.page)).toHaveAttribute('data-sync-status', 'unpaired');
});

test('die Datenbank des Servers enthält keinen Klartext', async ({ browser }) => {
  const { a, b } = await pair(browser);
  await seed(a.page, [
    { id: 'g-secret', type: 'guest', updatedAt: Date.now(), deleted: false, name: 'Mẫu Nguyễn Geheimgast', side: 'bride', household: 'Haushalt Geheim', status: 'yes', companions: 1, note: 'Streng vertrauliche Notiz', fromGermany: false },
    { id: 'setting:wedding', type: 'wedding', updatedAt: Date.now(), deleted: false, date: '2028-03-04' },
    { id: 'tpl:task:venue', type: 'task', updatedAt: 1, deleted: false, title: '', tpl: 'venue', done: false, note: '' },
  ]);
  // Eine echte Änderung über die Oberfläche, dann alles einreihen lassen: Der Gast wird bearbeitet.
  await showGuests(a);
  await guestRow(a, 'Geheimgast').getByRole('button').first().tap();
  await a.page.getByLabel('Notiz').fill('Streng vertrauliche Notiz, geändert');
  await a.page.getByRole('button', { name: 'Speichern', exact: true }).tap();
  await syncNow(a.page);

  const room = /\/v1\/rooms\/([0-9a-f]{64})\//.exec(a.requests.at(-1) ?? '')?.[1];
  expect(room).toBeDefined();
  const output = execFileSync(
    'npx',
    ['wrangler', 'd1', 'execute', 'double-joy-sync', '--local', '--json', '--command', `SELECT room, id, seq, updated_at, data FROM records WHERE room = '${room}'`],
    { cwd: 'worker', encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
  );
  const rows = (JSON.parse(output) as { results: { room: string; id: string; data: string }[] }[])[0]!.results;
  // Mindestens das Hochzeitsdatum aus dem Erzeugen des Codes und der geänderte Gast liegen auf dem Server.
  expect(rows.length).toBeGreaterThanOrEqual(2);

  const secrets = ['Geheimgast', 'Nguy', 'Haushalt', 'vertrauliche', 'guest', 'setting:', 'tpl:', 'g-secret', 'updatedAt', 'deleted', 'bride'];
  /** Welche der Begriffe in Kennung oder Daten lesbar sind – roh oder nach Base64-Dekodierung. */
  const readable = (found: { id: string; data: string }[]): string[] => {
    const haystack = found
      .map((row) => `${row.id} ${row.data} ${Buffer.from(row.data, 'base64').toString('latin1')} ${Buffer.from(row.data, 'base64').toString('utf8')}`)
      .join('\n');
    return secrets.filter((secret) => haystack.includes(secret));
  };
  expect(readable(rows)).toEqual([]);
  // Gegenprobe: Läge derselbe Gast unverschlüsselt im Umschlag, fiele er der Suche auf.
  const plain = Buffer.concat([
    Buffer.from([1]),
    Buffer.alloc(12),
    Buffer.from(JSON.stringify({ v: 1, r: { id: 'g-secret', type: 'guest', name: 'Mẫu Nguyễn Geheimgast', side: 'bride' } })),
  ]);
  expect(readable([{ id: rows[0]!.id, data: plain.toString('base64') }])).toEqual(
    expect.arrayContaining(['Geheimgast', 'Nguy', 'guest', 'g-secret', 'bride']),
  );
  for (const row of rows) {
    expect(row.id).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(Buffer.from(row.data, 'base64')[0]).toBe(1);
  }
  // Gegenprobe: Dieselbe Suche findet die Texte im Speicher des Geräts.
  const local = JSON.stringify(await readRecords(a.page));
  for (const secret of ['Geheimgast', 'vertrauliche', 'guest']) expect(local).toContain(secret);
});

test('je 500 Datensätze auf beiden Geräten laufen beim Koppeln zusammen', async ({ browser }) => {
  const a = await newPhone(browser);
  const b = await newPhone(browser);
  const guests = (prefix: string, stamp: number): SeedRecord[] =>
    Array.from({ length: 500 }, (_, index) => ({
      id: `${prefix}-${index}`,
      type: 'guest',
      updatedAt: stamp + index,
      deleted: false,
      name: `Gast ${prefix.toUpperCase()} ${index}`,
      side: 'both',
      household: '',
      status: 'open',
      companions: 0,
      note: '',
      fromGermany: false,
    }));
  await seed(a.page, guests('a', 1_800_000_000_000));
  await seed(b.page, guests('b', 1_800_000_500_000));

  const code = await createCode(a.page);
  await joinWithCode(b.page, code);
  await syncNow(b.page);
  await syncNow(a.page);
  await syncNow(b.page);

  const inA = (await readRecords(a.page)).sort(byId);
  const inB = (await readRecords(b.page)).sort(byId);
  expect(inA.filter((record) => record.type === 'guest')).toHaveLength(1000);
  expect(inA).toEqual(inB);
});

test('die Kopplung übersteht ein Neuladen', async ({ browser }) => {
  const { a, b } = await pair(browser);
  await a.page.reload();
  await addGuest(a.page, 'Gast nach dem Neuladen');
  await syncNow(a.page);
  await syncNow(b.page);
  await showGuests(b);
  await expect(guestRow(b, 'Gast nach dem Neuladen')).toBeVisible();
});

test('Umzug: Nach einem neuen Code hält das andere Gerät an, bis es den neuen Code erhält', async ({ browser }) => {
  const { a, b, code } = await pair(browser);
  await addGuest(a.page, 'Gast Eins');
  await syncNow(a.page);

  a.page.once('dialog', (dialog) => void dialog.accept());
  await openDetails(a.page);
  await a.page.getByRole('button', { name: 'Neuen Code erzeugen' }).tap();
  const fresh = ((await a.page.getByTestId('pair-code').textContent()) ?? '').trim();
  expect(fresh).not.toBe(code);
  await a.page.getByRole('button', { name: 'Fertig', exact: true }).tap();

  await openSettings(b.page);
  // Der nächste Abgleich meldet den Umzug: auf Tippen – oder schon von selbst (alle 30 s), dann
  // gibt es den Knopf nicht mehr.
  await b.page
    .getByRole('button', { name: 'Jetzt abgleichen' })
    .tap({ timeout: 3000 })
    .catch(() => undefined);
  await expect(status(b.page)).toHaveAttribute('data-sync-status', 'moved');
  await expect(b.page.getByText('neuen Code scannen')).toBeVisible();

  await b.page.getByRole('button', { name: 'Code scannen oder eingeben' }).tap();
  await b.page.getByLabel('Paar-Code').fill(fresh);
  await b.page.getByRole('button', { name: 'Koppeln', exact: true }).tap();
  await expect(b.page.getByText('Gekoppelt.', { exact: false })).toBeVisible();
  await b.page.getByRole('button', { name: 'Fertig', exact: true }).tap();
  await expect(status(b.page)).toHaveAttribute('data-sync-status', 'current');
  await showGuests(b);
  await expect(guestRow(b, 'Gast Eins')).toBeVisible();
});

for (const locale of ['de', 'vi'] as const) {
  test(`Bildschirme der Kopplung ohne verdeckte Inhalte (${locale})`, async ({ browser }) => {
    const a = await newPhone(browser);
    await setLanguage(a.page, locale);
    const label = (de: string, vi: string): string => (locale === 'de' ? de : vi);
    await a.page.getByRole('button', { name: label('Einstellungen öffnen', 'Mở cài đặt') }).tap();

    await a.page.getByRole('button', { name: label('Code scannen oder eingeben', 'Quét hoặc nhập mã') }).tap();
    await simulateSafeArea(a.page, 'portrait');
    await expectScreenOk(a.page);
    await shoot(a.page, `${locale}/sync-join`);
    await a.page.getByRole('button', { name: label('Abbrechen', 'Hủy') }).tap();

    await a.page.getByRole('button', { name: label('Code erzeugen', 'Tạo mã'), exact: true }).tap();
    await simulateSafeArea(a.page, 'portrait');
    await expectScreenOk(a.page);
    await a.page.getByRole('button', { name: label('Erzeugen', 'Tạo'), exact: true }).tap();
    await expect(a.page.getByTestId('pair-code')).toBeVisible();
    await expect(a.page.getByRole('img', { name: label('QR-Code mit dem Paar-Code', 'Mã QR chứa mã ghép đôi') }).first()).toBeVisible();
    await simulateSafeArea(a.page, 'portrait');
    await expectScreenOk(a.page);
    await shoot(a.page, `${locale}/sync-code`);
    await a.page.getByRole('button', { name: label('Fertig', 'Xong'), exact: true }).tap();

    await simulateSafeArea(a.page, 'portrait');
    await expectScreenOk(a.page);
    await shoot(a.page, `${locale}/settings-paired`);

    await a.page.getByRole('button', { name: label('Code und Kopplung', 'Mã và ghép đôi') }).tap();
    await expect(a.page.getByRole('button', { name: label('Kopplung lösen', 'Hủy ghép đôi') })).toBeVisible();
    await simulateSafeArea(a.page, 'portrait');
    await expectScreenOk(a.page);
    await shoot(a.page, `${locale}/sync-details`);
  });
}

for (const locale of ['de', 'vi'] as const) {
  test(`Koppeln ohne ersten Abgleich: das Formular wartet und meldet „Gekoppelt“ erst danach (${locale})`, async ({ browser }) => {
    const a = await newPhone(browser);
    const code = await createCode(a.page);
    const b = await newPhone(browser);
    await setLanguage(b.page, locale);
    const label = (de: string, vi: string): string => (locale === 'de' ? de : vi);

    // Die Raum-Prüfung (erste Anfrage) kommt durch, danach ist der Server nicht mehr erreichbar.
    let requests = 0;
    await b.context.route(`${SYNC_ORIGIN}/**`, (route) => ((requests += 1) === 1 ? route.continue() : route.abort()));
    await b.page.getByRole('button', { name: label('Einstellungen öffnen', 'Mở cài đặt') }).tap();
    await b.page.getByRole('button', { name: label('Code scannen oder eingeben', 'Quét hoặc nhập mã') }).tap();
    await b.page.getByLabel(label('Paar-Code', 'Mã ghép đôi')).fill(code);
    await b.page.getByRole('button', { name: label('Koppeln', 'Ghép đôi'), exact: true }).tap();

    const sheet = b.page.getByRole('dialog');
    await expect(sheet.getByText(label('Der erste Abgleich steht noch aus', 'Lần đồng bộ đầu tiên chưa xong'), { exact: false })).toBeVisible();
    await expect(sheet.locator('[data-sync-status]')).toHaveAttribute('data-sync-status', 'offline');
    // Noch keine Bestätigung: Die Daten des anderen Geräts sind nicht angekommen.
    const done = sheet.getByText(label('Beide Geräte zeigen jetzt denselben Stand.', 'Hai máy hiện hiển thị cùng một dữ liệu.'), { exact: false });
    await expect(done).toHaveCount(0);
    await simulateSafeArea(b.page, 'portrait');
    await expectScreenOk(b.page);
    await shoot(b.page, `${locale}/sync-join-waiting`);

    await b.context.unroute(`${SYNC_ORIGIN}/**`);
    await sheet.getByRole('button', { name: label('Erneut versuchen', 'Thử lại'), exact: true }).tap();
    await expect(done).toBeVisible();
    await simulateSafeArea(b.page, 'portrait');
    await expectScreenOk(b.page);
    await shoot(b.page, `${locale}/sync-join-done`);
  });
}

test('der Sync-Server antwortet nur der App: fremde Herkunft wird abgewiesen', async () => {
  const url = `${SYNC_ORIGIN}/v1/rooms/${'a'.repeat(64)}/changes`;
  expect((await fetch(url, { headers: { Origin: 'https://example.org' } })).status).toBe(403);
  expect((await fetch(url)).status).toBe(403);
  const allowed = await fetch(url, { headers: { Origin: 'http://localhost:4173' } });
  expect(allowed.status).toBe(200);
  expect(allowed.headers.get('access-control-allow-origin')).toBe('http://localhost:4173');
});
