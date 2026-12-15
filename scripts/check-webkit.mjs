// Scheitert laut, wenn WebKit für die festgelegte Playwright-Version fehlt.
import { webkit } from '@playwright/test';

try {
  const browser = await webkit.launch();
  console.log(`WebKit ${browser.version()} startet.`);
  await browser.close();
} catch (error) {
  console.error('WebKit startet nicht. Abhilfe in einer Cloud-Sitzung:');
  console.error('  apt-get update -qq && npx playwright install-deps webkit && npx playwright install webkit');
  console.error(String(error).split('\n').slice(0, 4).join('\n'));
  process.exit(1);
}
