// Inert module: an integration-owned, verified production-browser consumer must
// explicitly call this export. Importing it never starts a browser or server.
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, sha256, errorEvidence } from './contract.mjs';

export async function installNetworkBoundary(context, origin, ledger) {
  assert.equal(typeof context.routeWebSocket, 'function', 'WebSocket routing support required before load');
  await context.routeWebSocket('**/*', socket => {
    ledger.websocket.push({ url: socket.url(), atUTC: new Date().toISOString(), action: 'close-without-connectToServer' });
    return socket.close();
  });
  await context.route('**/*', route => {
    const request = route.request(), url = new URL(request.url());
    const allowed = url.origin === origin || ['data:', 'blob:'].includes(url.protocol);
    ledger.http.push({ url: request.url(), method: request.method(), atUTC: new Date().toISOString(), action: allowed ? 'continue' : 'abort' });
    return allowed ? route.continue() : route.abort();
  });
}

export function expectedNext(count, start, step, backwards) {
  assert(Number.isInteger(count) && count > 0 && count <= 120);
  assert(Number.isInteger(start) && start >= 0 && start < count);
  return (start + (backwards ? -step : step) % count + count) % count;
}

// Read-only DOM observation. It neither changes focus nor app/model state.
function observeDialog(dialog) {
  const nodes = [...dialog.querySelectorAll('button,select,input,textarea,a[href],[tabindex],[contenteditable="true"]')]
    .filter(e => !e.matches(':disabled') && e.tabIndex >= 0 && e.getClientRects().length > 0 &&
      getComputedStyle(e).visibility === 'visible' && !e.closest('[inert],[aria-hidden="true"]'));
  const describe = e => ({ tag: e.tagName, type: e.getAttribute('type'), id: e.id,
    label: e.getAttribute('aria-label'), text: e.tagName === 'BUTTON' ? e.textContent.trim() : null });
  return { active: nodes.indexOf(document.activeElement), inside: dialog.contains(document.activeElement),
    nodes: nodes.map(describe), focusVisible: document.activeElement?.matches(':focus-visible') ?? false,
    values: [...dialog.querySelectorAll('input[type="text"],input[type="search"]')].map(e => e.value) };
}

async function tabRing(page, dialog, ledger) {
  const initial = await dialog.evaluate(observeDialog);
  assert(initial.inside && initial.active >= 0, 'Production initial focus is a visible enabled control');
  assert(initial.nodes.length >= 2 && initial.nodes.length <= 120, 'Bounded real production ring');
  for (const backwards of [false, true]) {
    for (let step = 1; step <= initial.nodes.length; step++) {
      await page.keyboard.press(backwards ? 'Shift+Tab' : 'Tab');
      const state = await dialog.evaluate(observeDialog);
      ledger.push({ key: backwards ? 'Shift+Tab' : 'Tab', state });
      assert.deepEqual(state.nodes, initial.nodes, 'No controls replaced during the ring');
      assert.deepEqual(state.values, initial.values, 'Unfinished field draft survives navigation');
      assert(state.inside && state.focusVisible, 'Visible keyboard focus remains within dialog');
      assert.equal(state.active, expectedNext(initial.nodes.length, initial.active, step, backwards));
    }
  }
}

function workspaceState() {
  return [...document.querySelectorAll('.office-tabbalk [role="tab"]')].map(e => ({
    text: e.textContent, selected: e.getAttribute('aria-selected'), title: e.getAttribute('title'),
  }));
}

export async function runDialogCases({ browser, baseURL, outputDir, binding, appRoot = ROOT }) {
  // This is a case library, not the authority/package consumer. Root must supply
  // and review that consumer with the actual frozen frontend before calling it.
  assert.match(binding?.appCommit ?? '', /^[a-f0-9]{40}$/);
  assert.match(binding?.appTree ?? '', /^[a-f0-9]{40}$/);
  assert.equal(binding?.productionInventoryVerified, true);
  assert.match(binding?.productionInventorySha256 ?? '', /^[a-f0-9]{64}$/);
  assert.match(binding?.qaCommit ?? '', /^[a-f0-9]{40}$/);
  const origin = new URL(baseURL);
  assert.equal(origin.protocol, 'http:');
  assert.equal(origin.hostname, '127.0.0.1');
  assert(['/', '/office/'].includes(origin.pathname));
  assert(!origin.username && !origin.password && !origin.search && !origin.hash);
  await mkdir(outputDir, { recursive: true });
  const report = { binding, status: 'NOTRUN', cases: [], network: [], native: 'NOTRUN', persistedDocumentContent: 'NOT_TESTED' };
  try {
    for (const ext of ['docx', 'xlsx', 'pptx']) {
      const context = await browser.newContext({ locale: 'en-US', viewport: { width: 1440, height: 1000 }, serviceWorkers: 'block' });
      const errors = [], effects = { filechoosers: 0, downloads: 0, popups: 0 };
      const network = { module: ext, http: [], websocket: [] };
      report.network.push(network);
      let page;
      try {
        // Settings only, same documented production preflight as existing script.
        await context.addInitScript(() => localStorage.setItem('openaec-office-instellingen', JSON.stringify({ taal: 'en', spelling: { controleren: false } })));
        await installNetworkBoundary(context, origin.origin, network);
        page = await context.newPage();
        page.setDefaultTimeout(15000);
        page.on('pageerror', e => errors.push(errorEvidence(e)));
        page.on('filechooser', () => effects.filechoosers++);
        page.on('download', () => effects.downloads++);
        page.on('popup', () => effects.popups++);
        await page.goto(`${baseURL}?offscreenReplay=0`);
        const bytes = await readFile(join(appRoot, `public/templates/nieuw.${ext}`));
        const source = binding.fixtures?.[ext];
        assert(source && source.sha256 === sha256(bytes), 'Pinned canonical template bytes');
        const name = `Dialog-keyboard.${ext}`;
        await page.locator('.office input[type=file]').first().setInputFiles({ name, mimeType: 'application/octet-stream', buffer: bytes });
        await page.waitForFunction(name => document.querySelector('.office-tabbalk [role=tab][aria-selected=true]')?.textContent?.includes(name), name);
        await page.locator('.office-lintplek:not([hidden]) .ribbon').waitFor();
        const baseline = await page.evaluate(workspaceState);
        for (const kind of ['save-as', 'help']) {
          const row = { id: `${ext}-${kind}`, status: 'NOTRUN', ledger: [] };
          report.cases.push(row);
          // Use real keyboard navigation to establish a live, connected opener.
          await page.locator('.office-tabbalk [role=tab][aria-selected=true]').click();
          await page.keyboard.press('Tab');
          const opener = await page.evaluateHandle(() => document.activeElement);
          assert(await opener.evaluate(e => e instanceof HTMLElement && e !== document.body && e.isConnected && e.getClientRects().length > 0), 'Visible live opener preflight');
          await page.keyboard.press(kind === 'save-as' ? 'F12' : 'F1');
          const dialog = page.getByRole('dialog');
          await dialog.waitFor();
          assert.equal(await dialog.count(), 1, 'One production dialog');
          assert.equal(await dialog.getAttribute('aria-modal'), 'true');
          // The filename label also contains the separate extension text.
          const field = kind === 'save-as' ? dialog.locator('.opslaanals-naam input[type=text]') : dialog.getByRole('searchbox', { name: 'Search keyboard shortcuts', exact: true });
          assert.equal(await field.count(), 1);
          assert(await field.evaluate(e => e === document.activeElement), 'Product gives the intended real field initial focus');
          row.initialValue = await field.inputValue();
          // Initial field selection is provided by product. Typing does not use fill/focus/model APIs.
          await page.keyboard.press('ControlOrMeta+a');
          const draft = kind === 'save-as' ? 'Unfinished-dialog-name' : 'Unfinished search';
          await page.keyboard.type(draft);
          assert.equal(await field.inputValue(), draft);
          await tabRing(page, dialog, row.ledger);
          await page.screenshot({ path: join(outputDir, `${ext}-${kind}-unfinished.png`) });
          await page.keyboard.press('Escape');
          await dialog.waitFor({ state: 'detached' });
          assert(await opener.evaluate(e => e.isConnected && document.activeElement === e), 'Escape restores the same actual opener element');
          assert.deepEqual(await page.evaluate(workspaceState), baseline, 'No tab/name/dirty UI change');
          assert.deepEqual(effects, { filechoosers: 0, downloads: 0, popups: 0 }, 'No chooser/save/download/popup action');
          assert.deepEqual(errors, []);
          // Reopen proves cancellation did not commit the local form draft.
          await page.keyboard.press(kind === 'save-as' ? 'F12' : 'F1');
          await dialog.waitFor();
          assert.equal(await field.inputValue(), row.initialValue, 'Canceled draft is not applied on reopening');
          await page.keyboard.press('Escape');
          await dialog.waitFor({ state: 'detached' });
          assert(await opener.evaluate(e => e.isConnected && document.activeElement === e), 'Second cancellation also restores opener focus');
          await opener.dispose();
          assert.deepEqual(effects, { filechoosers: 0, downloads: 0, popups: 0 });
          assert.deepEqual(errors, []);
          assert.deepEqual(await page.evaluate(workspaceState), baseline);
          row.keyboardFocusStyleEvidence = 'focus-visible pseudo-class; visual contrast/indicator review remains outside automatic verdict';
          await page.screenshot({ path: join(outputDir, `${ext}-${kind}-cancelled.png`) });
          assert.deepEqual(errors, []);
          row.status = 'PASS';
        }
      } catch (error) {
        report.error = String(error);
        report.errorDetail = errorEvidence(error);
        const last = report.cases.at(-1);
        if (last?.status === 'NOTRUN') { last.status = 'FAIL'; last.error = String(error); last.errorDetail = errorEvidence(error); }
        if (page) await page.screenshot({ path: join(outputDir, `${ext}-failure.png`) }).catch(() => {});
        throw error;
      } finally { await context.close(); }
    }
    report.status = 'PASS';
  } finally { await writeFile(join(outputDir, 'dialog-report.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' }); }
  return report;
}
