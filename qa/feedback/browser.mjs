// Actual shell interaction with all non-local requests intercepted. Never live feedback.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createServer } from 'vite';
import { chromium } from 'playwright';
const out = resolve(process.argv[2] || '.local/feedback-browser');
await fs.mkdir(out, { recursive: true });
const endpoint = 'https://open-feedback-studio.pages.dev/api/feedback';
const report = { source: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(), harnessSha256: createHash('sha256').update(await fs.readFile(new URL(import.meta.url))).digest('hex'), started: new Date().toISOString(), platform: process.platform, node: process.version, liveFeedbackRequests: 0, cases: [], screenshots: [], unexpectedExternal: [], errors: [], cleanup: false };
let browser, server;
const activeContexts = new Set();
const casePass = (name, detail = {}) => { report.cases.push({ name, passed: true, ...detail }); console.log('PASS', name); };
const screenshot = async (page, name) => { const path = resolve(out, name); await page.screenshot({ path, fullPage: true }); const data = await fs.readFile(path); report.screenshots.push({ name, bytes: data.length, sha256: createHash('sha256').update(data).digest('hex') }); };
async function run(key, expectedProduct, detailed = false) {
  report.activeVariant = key;
  const database = key === 'database';
  process.env.VITE_STUDIO_VARIANT = key;
  server = await createServer({ configFile: resolve(database ? 'apps/database-studio/vite.config.ts' : 'vite.config.ts'),
    define: { 'import.meta.env.VITE_STUDIO_VARIANT': JSON.stringify(key) },
    cacheDir: resolve(out, `vite-${key}`), server: { host: '127.0.0.1', port: 0, strictPort: false, fs: { allow: [process.cwd(), await fs.realpath('node_modules')] } } });
  await server.listen();
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } }); activeContexts.add(context);
  await context.addInitScript(() => localStorage.setItem('openaec-office-instellingen', JSON.stringify({ taal: 'en', thema: 'light' })));
  const page = await context.newPage(); page.setDefaultTimeout(20000);
  const requests = [], loaded = [];
  report.activeLoadedRequests = loaded;
  let mode = 'success';
  page.on('request', request => loaded.push(request.url()));
  page.on('pageerror', error => report.errors.push(String(error)));
  await context.route('**/*', async route => {
    const url = route.request().url();
    if (/^http:\/\/127\.0\.0\.1:\d+\//.test(url)) return route.continue();
    if (url === endpoint) {
      const request = route.request();
      const body = request.postData() || '';
      requests.push({ method: request.method(), headers: request.headers(), body });
      if (mode === 'network') return route.abort('failed');
      if (mode === 'slow') { await new Promise(resolve => setTimeout(resolve, 600)); }
      const status = mode === 'limited' ? 429 : mode === 'validation' ? 400 : mode === 'duplicate' ? 409 : 200;
      return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(status >= 400 ? { error: 'Mock rejection' } : { success: true, githubIssueUrl: 'https://github.com/OpenAEC-Foundation/open-office-studio/issues/123' }) }).catch(() => {});
    }
    report.unexpectedExternal.push(url); return route.abort('blockedbyclient');
  });
  const url = `http://127.0.0.1:${server.httpServer.address().port}/`;
  // Gate on the actual shell control; unrelated resource load events are not a UI oracle.
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  const trigger = page.getByRole('button', { name: 'Send feedback', exact: true });
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Send feedback' });
  await dialog.waitFor();
  assert.equal(await dialog.getByLabel('Title', { exact: true }).evaluate(node => node === document.activeElement), true);
  assert((await dialog.innerText()).includes(expectedProduct));
  assert.equal(await dialog.getByRole('button', { name: 'Send feedback', exact: true }).isEnabled(), false);
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  assert.equal(await trigger.evaluate(node => node === document.activeElement), true);
  assert.equal(requests.length, 0);
  casePass(`${key}: autofocus, empty validation, Escape/cancel without request and trigger focus restore`);
  await page.keyboard.press('Enter'); await dialog.waitFor();
  const fill = async () => {
    await dialog.getByLabel('Title', { exact: true }).fill('Synthetic feedback contract check');
    await dialog.getByLabel('Description', { exact: true }).fill('Local intercepted browser request only; never sent to the service.');
  };
  await fill();
  if (detailed) {
    for (let i = 0; i < 18; i++) { await page.keyboard.press('Tab'); assert.equal(await page.evaluate(() => !!document.activeElement?.closest('[role=dialog]')), true); }
    await page.keyboard.press('Shift+Tab'); assert.equal(await page.evaluate(() => !!document.activeElement?.closest('[role=dialog]')), true);
    casePass('office: Tab and Shift+Tab stay inside dialog');
    await screenshot(page, 'office-light.png');
    await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    assert.equal(requests.length, 0);
    await page.locator('.office-themaknop').click();
    await trigger.click(); await dialog.waitFor();
    assert.equal(await page.locator('.oa-modal-overlay').getAttribute('data-thema'), 'forge');
    assert.equal(await dialog.getByLabel('Title', { exact: true }).inputValue(), 'Synthetic feedback contract check');
    await screenshot(page, 'office-dark.png');
    casePass('office: cancel retains draft and real theme button changes dialog to Forge');
    await dialog.getByLabel('Images (optional)', { exact: true }).setInputFiles({ name: 'not-supported.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg/>') });
    await dialog.getByRole('alert').waitFor();
    assert.equal(await dialog.getByRole('button', { name: 'Send feedback', exact: true }).isEnabled(), false);
    await dialog.getByRole('button', { name: 'Remove', exact: true }).click();
    assert.equal(await dialog.getByRole('button', { name: 'Send feedback', exact: true }).isEnabled(), true);
    casePass('office: invalid image rejected locally and removal restores valid draft');
    mode = 'limited';
    await dialog.getByRole('button', { name: 'Send feedback', exact: true }).click();
    await dialog.getByRole('alert').filter({ hasText: 'Too many messages' }).waitFor();
    assert.equal(requests.length, 1);
    assert.equal(await dialog.getByLabel('Title', { exact: true }).inputValue(), 'Synthetic feedback contract check');
    mode = 'validation';
    await dialog.getByRole('button', { name: 'Send feedback', exact: true }).click();
    await dialog.getByRole('alert').filter({ hasText: 'Check the title' }).waitFor();
    assert.equal(requests.length, 2);
    mode = 'slow';
    await dialog.getByLabel('Title', { exact: true }).click();
    await page.keyboard.press('Enter'); await page.keyboard.press('Enter');
    await dialog.getByRole('status').waitFor();
    assert.equal(requests.length, 3, 'repeated Enter while pending sends once');
    assert.equal(await dialog.getByRole('link', { name: 'View issue' }).getAttribute('href'), 'https://github.com/OpenAEC-Foundation/open-office-studio/issues/123');
    await screenshot(page, 'office-received.png');
    casePass('office: 429 and 400 preserve draft; explicit retry succeeds, rapid Enter sends only once');
    await dialog.getByRole('button', { name: 'New feedback' }).click(); await fill();
    mode = 'network';
    await dialog.getByRole('button', { name: 'Send feedback', exact: true }).click();
    await dialog.getByRole('alert').filter({ hasText: 'No receipt was confirmed' }).waitFor();
    assert.equal(requests.length, 4);
    assert.equal(await dialog.getByRole('button', { name: 'Send feedback', exact: true }).isEnabled(), false);
    assert.equal(await dialog.getByRole('link', { name: 'Open GitHub form' }).count(), 0);
    await page.keyboard.press('Escape'); await trigger.click();
    await dialog.getByRole('alert').filter({ hasText: 'No receipt was confirmed' }).waitFor();
    assert.equal(await dialog.getByRole('button', { name: 'Send feedback', exact: true }).isEnabled(), false);
    casePass('office: uncertain network outcome retains draft, blocks retry/fallback, persists across close/reopen');
    await dialog.getByRole('button', { name: 'New feedback' }).click(); await fill();
    await context.setOffline(true);
    await dialog.getByRole('button', { name: 'Send feedback', exact: true }).click();
    await dialog.getByRole('alert').filter({ hasText: 'You are offline' }).waitFor();
    assert.equal(requests.length, 4, 'offline fails before request');
    assert.match(await dialog.getByRole('link', { name: 'Open GitHub form' }).getAttribute('href'), /^https:\/\/github\.com\/OpenAEC-Foundation\/open-office-studio\/issues\/new\?/);
    await context.setOffline(false);
    mode = 'duplicate';
    await dialog.getByRole('button', { name: 'Send feedback', exact: true }).click();
    await dialog.getByRole('status').waitFor();
    assert.equal(await dialog.getByRole('link', { name: 'View issue' }).count(), 0);
    casePass('office: offline request prevented, explicit fallback form correct, HTTP409 counts as receipt without issue URL');
    await dialog.getByRole('button', { name: 'New feedback' }).click(); await fill();
    mode = 'slow';
    await dialog.getByRole('button', { name: 'Send feedback', exact: true }).click();
    await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    await trigger.click();
    await dialog.getByRole('alert').filter({ hasText: 'No receipt was confirmed' }).waitFor();
    assert.equal(requests.length, 6);
    assert.equal(await dialog.getByRole('button', { name: 'Send feedback', exact: true }).isEnabled(), false);
    casePass('office: cancelling in-flight request closes then preserves uncertain outcome without retry');
  } else {
    if (database) await screenshot(page, 'database-light.png');
    await dialog.getByRole('button', { name: 'Send feedback', exact: true }).click();
    await dialog.getByRole('status').waitFor();
    assert.equal(requests.length, 1);
  }
  for (const request of requests) {
    assert.equal(request.method, 'POST'); const body = JSON.parse(request.body);
    assert.equal(body.app, 'open-office-studio'); assert.equal(body.appVersion, '2026.48.2');
    assert(body.message.includes(`Product: ${expectedProduct}`)); assert(body.message.includes('Windows · browser'));
    assert.equal(body.website, ''); assert.equal(body.category, 'general');
  }
  if (database) assert(!loaded.some(url => url.includes('/src/OfficeStudio.tsx')), 'Database does not import the full Suite shell');
  casePass(`${key}: intercepted request identity/product/version/platform`, { requests: requests.length, product: expectedProduct, databaseWithoutSuiteShell: database || undefined });
  await context.close(); activeContexts.delete(context); await server.close(); server = null;
}
try {
  browser = await chromium.launch({ headless: true });
  const selected = (process.env.FEEDBACK_VARIANTS || 'office,writer,spreadsheet,presentation,email,notition,database').split(',');
  for (const [key, product] of [['office','Open Office Studio'], ['writer','Open Writer Studio'], ['spreadsheet','Open Spreadsheet Studio'], ['presentation','Open Presentation Studio'], ['email','Open Email Studio'], ['notition','Open Notition Studio'], ['database','Open Database Studio']]) if (selected.includes(key)) await run(key, product, key === 'office');
  assert.equal(report.unexpectedExternal.length, 0); assert.equal(report.errors.length, 0);
  report.passed = true;
} catch (error) {
  report.passed = false; report.failure = String(error?.stack || error); process.exitCode = 1;
} finally {
  for (const context of activeContexts) await context.close().catch(() => {});
  await browser?.close(); await server?.close();
  report.cleanup = true; report.finished = new Date().toISOString();
  await fs.writeFile(resolve(out, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ passed: report.passed, cases: report.cases.length, cleanup: report.cleanup, failure: report.failure }));
}
