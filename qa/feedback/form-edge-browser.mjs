// Dutch/narrow-screen form edge cases. No submission is made, even to a mock.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createServer } from 'vite';
import { chromium } from 'playwright';
const out = resolve(process.argv[2] || '.local/feedback-edges'); await fs.mkdir(out, { recursive: true });
const report = { source: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(), started: new Date().toISOString(), cases: [], feedbackRequests: 0, errors: [], cleanup: false };
let server, browser;
try {
  server = await createServer({ configFile: resolve('vite.config.ts'), cacheDir: resolve(out, 'vite'), server: { host: '127.0.0.1', port: 0, strictPort: false, fs: { allow: [process.cwd(), await fs.realpath('node_modules')] } } });
  await server.listen(); browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 800, height: 600 } });
  await context.addInitScript(() => localStorage.setItem('openaec-office-instellingen', JSON.stringify({ taal: 'nl', thema: 'light' })));
  const page = await context.newPage(); page.setDefaultTimeout(20000); page.on('pageerror', error => report.errors.push(String(error)));
  await context.route('**/*', route => {
    if (/^http:\/\/127\.0\.0\.1:\d+\//.test(route.request().url())) return route.continue();
    if (route.request().url().startsWith('https://open-feedback-studio.pages.dev/')) report.feedbackRequests++;
    return route.abort('blockedbyclient');
  });
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/`, { waitUntil: 'domcontentloaded' });
  const trigger = page.getByRole('button', { name: 'Feedback verzenden', exact: true }); await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Feedback verzenden' }); await dialog.waitFor();
  const send = dialog.getByRole('button', { name: 'Feedback verzenden', exact: true });
  await dialog.getByLabel('Titel', { exact: true }).fill('kort'); assert.equal(await send.isEnabled(), false);
  await dialog.getByLabel('Beschrijving', { exact: true }).fill('Een echte test van de lokale formulierbediening.'); assert.equal(await send.isEnabled(), true);
  await dialog.getByLabel('E-mail (optioneel)', { exact: true }).fill('ongeldig'); assert.equal(await send.isEnabled(), false);
  await dialog.getByLabel('E-mail (optioneel)', { exact: true }).fill(''); assert.equal(await send.isEnabled(), true);
  report.cases.push('Dutch labels and minimum length/email guard');
  const picker = dialog.getByLabel('Afbeeldingen (optioneel)', { exact: true });
  const file = { name: 'synthetisch.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6VfYAAAAASUVORK5CYII=', 'base64') };
  await picker.setInputFiles([file, file, file, file]); await dialog.getByRole('alert').waitFor(); assert.equal(await send.isEnabled(), false);
  await dialog.getByRole('button', { name: 'Verwijderen', exact: true }).click();
  await picker.setInputFiles({ ...file, name: 'te-groot.png', buffer: Buffer.alloc(1024 * 1024 + 1) }); await dialog.getByRole('alert').waitFor(); assert.equal(await send.isEnabled(), false);
  await dialog.getByRole('button', { name: 'Verwijderen', exact: true }).click();
  await picker.setInputFiles(file); await dialog.getByRole('listitem').filter({ hasText: 'synthetisch.png' }).waitFor(); assert.equal(await send.isEnabled(), true);
  await dialog.getByRole('button', { name: 'Verwijderen', exact: true }).click(); assert.equal(await dialog.getByRole('listitem').count(), 0);
  report.cases.push('Actual picker: four files and >1MiB rejected, valid PNG accepted and removable');
  const footer = await dialog.locator('.oa-modal-voet').boundingBox(); assert(footer.y >= 0 && footer.y + footer.height <= 600);
  await page.screenshot({ path: resolve(out, 'dutch-800x600.png') });
  await dialog.getByRole('button', { name: 'Annuleren', exact: true }).click();
  assert.equal(await trigger.evaluate(node => node === document.activeElement), true);
  report.cases.push('800x600 footer remains visible; Cancel returns focus; no submission');
  assert.equal(report.feedbackRequests, 0); assert.equal(report.errors.length, 0); report.passed = true;
} catch (error) { report.passed = false; report.failure = String(error.stack || error); process.exitCode = 1; }
finally { await browser?.close(); await server?.close(); report.cleanup = true; report.finished = new Date().toISOString(); await fs.writeFile(resolve(out, 'report.json'), JSON.stringify(report, null, 2) + '\n'); console.log(JSON.stringify(report)); }
