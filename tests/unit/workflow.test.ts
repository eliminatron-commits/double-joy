// Der Workflow liefert nur aus, wenn Typecheck, Tests und Build grün sind – und die App erst nach
// dem Sync-Server.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const yml = readFileSync(join(import.meta.dirname, '../../.github/workflows/deploy.yml'), 'utf8');

/** Der Text eines Jobs (bis zum nächsten Job auf derselben Einrückung). */
function job(name: string): string {
  const start = yml.indexOf(`\n  ${name}:\n`);
  expect(start, `Job ${name}`).toBeGreaterThan(-1);
  const rest = yml.slice(start + 1);
  const next = rest.slice(3).search(/\n {2}[a-z][\w-]*:\n/);
  return next === -1 ? rest : rest.slice(0, next + 3);
}

describe('Workflow', () => {
  it('prüft bei jedem Push und liefert nur von main aus', () => {
    expect(yml).toContain("branches: [main, 'claude/**']");
    expect(job('deploy')).toContain("github.ref == 'refs/heads/main'");
    expect(job('worker')).toContain("github.ref == 'refs/heads/main'");
  });

  it('hält die Reihenfolge Typecheck → Tests → Build → Playwright ein', () => {
    const check = job('check');
    const order = ['npm run check', 'npm test', 'npm run build', 'node scripts/check-build.mjs', 'npm run e2e'].map((step) => check.indexOf(step));
    expect(order.every((index) => index > -1)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('liefert die App nur nach grüner Prüfung und nach dem Sync-Server aus', () => {
    const deploy = job('deploy');
    expect(deploy).toContain('needs: [check, worker]');
    expect(deploy).toContain("needs.check.result == 'success'");
    expect(deploy).toContain("needs.worker.result == 'success' || needs.worker.result == 'skipped'");
    expect(job('worker')).toContain('needs: check');
  });

  it('liefert nach einem abgebrochenen Lauf nicht mehr aus', () => {
    // always() liefe auch nach „Cancel run“ weiter; !cancelled() lässt den Job trotz übersprungenem
    // Sync-Server laufen und achtet den Abbruch.
    expect(job('deploy')).toMatch(/\n {4}if: >-\n\s+!cancelled\(\) && github\.ref == 'refs\/heads\/main'/);
  });

  it('wendet beim Sync-Server zuerst die Migrationen an und liefert dann den Worker aus', () => {
    const worker = job('worker');
    expect(worker.indexOf('d1 migrations apply')).toBeGreaterThan(-1);
    expect(worker.indexOf('d1 migrations apply')).toBeLessThan(worker.indexOf('\n            deploy'));
  });

  it('nimmt Zugangsdaten nur aus Repo-Secrets und die Sync-Adresse aus einer Repo-Variable', () => {
    expect(yml).toContain('${{ secrets.CLOUDFLARE_API_TOKEN }}');
    expect(yml).toContain('${{ secrets.CLOUDFLARE_ACCOUNT_ID }}');
    expect(yml).toContain('VITE_SYNC_URL: ${{ vars.SYNC_URL }}');
    expect(yml).not.toMatch(/workers\.dev/);
  });

  it('legt Runner und Rechte fest', () => {
    expect(yml.match(/runs-on: ubuntu-24\.04/g)).toHaveLength(3);
    expect(job('deploy')).toContain('pages: write');
    expect(job('deploy')).toContain('id-token: write');
  });
});
