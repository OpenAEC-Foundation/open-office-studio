// Inert module: an integration-owned, verified production-browser consumer must
// explicitly call this export. Importing it never starts a browser or server.
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, sha256, errorEvidence } from './contract.mjs';
import { passiveInit, mark, assertCleanBaseline, prepareOpener } from './prelude.mjs';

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

export function sequentialOrder(nodes, policy) {
  assert(['explicit-controls', 'native-save-as-radios'].includes(policy));
  if (policy === 'explicit-controls') return nodes.map((_, i) => i);
  const groups = new Map();
  for (const [i, node] of nodes.entries()) {
    assert.equal(node.tabIndex, 0, 'Native Save-as order requires ordinary zero-tabindex controls');
    if (node.type !== 'radio') continue;
    const r = node.radio;
    assert.equal(node.tag, 'INPUT');
    assert(r && typeof r.name === 'string' && r.name.length && r.documentRoot && r.peersInsideDialog);
    assert(Number.isInteger(r.formOwner) && r.formOwner >= -1);
    assert(Number.isInteger(r.peerCount) && r.peerCount > 0);
    assert.equal(r.peerCheckedCount, 1, 'Exactly one checked native group member required');
    assert.equal(r.checkedEligible, true, 'Checked member must be a visible enabled candidate');
    assert.equal(typeof r.checked, 'boolean');
    const key = JSON.stringify([r.formOwner, r.name]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ index: i, radio: r });
  }
  for (const members of groups.values()) {
    assert(members[0].radio.peerCount >= members.length);
    assert.equal(members.filter(m => m.radio.checked).length, 1);
    assert(members.every(m => m.radio.peerCount === members[0].radio.peerCount));
  }
  // Keep the entire raw node list as the fingerprint; only expected sequential
  // Tab stops use the checked member of each qualified native HTML radio group.
  return nodes.flatMap((n, i) => n.type !== 'radio' || n.radio.checked ? [i] : []);
}

// Read-only DOM observation. It neither changes focus nor app/model state.
function observeDialog(dialog) {
  const nodes = [...dialog.querySelectorAll('button,select,input,textarea,a[href],[tabindex],[contenteditable="true"]')]
    .filter(e => !e.matches(':disabled') && e.tabIndex >= 0 && e.getClientRects().length > 0 &&
      getComputedStyle(e).visibility === 'visible' && !e.closest('[inert],[aria-hidden="true"]'));
  const describe = e => {
    let radio = null;
    if (e instanceof HTMLInputElement && e.type === 'radio') {
      const peers = [...document.querySelectorAll('input[type=radio]')].filter(p => p.name === e.name && p.form === e.form && p.getRootNode() === e.getRootNode());
      radio = { name: e.name, checked: e.checked, formOwner: e.form ? [...document.forms].indexOf(e.form) : -1,
        documentRoot: e.getRootNode() === document, peersInsideDialog: peers.every(p => dialog.contains(p)),
        peerCount: peers.length, peerCheckedCount: peers.filter(p => p.checked).length,
        checkedEligible: peers.some(p => p.checked && nodes.includes(p)) };
    }
    return { tag: e.tagName, type: e.getAttribute('type'), id: e.id, tabIndex: e.tabIndex, radio,
      label: e.getAttribute('aria-label'), text: e.tagName === 'BUTTON' ? e.textContent.trim() : null };
  };
  return { active: nodes.indexOf(document.activeElement), inside: dialog.contains(document.activeElement),
    nodes: nodes.map(describe), focusVisible: document.activeElement?.matches(':focus-visible') ?? false,
    values: [...dialog.querySelectorAll('input[type="text"],input[type="search"]')].map(e => e.value) };
}

async function tabRing(page, dialog, ledger, policy, observeKey) {
  const initial = await dialog.evaluate(observeDialog);
  assert(initial.inside && initial.active >= 0, 'Production initial focus is a visible enabled control');
  assert(initial.nodes.length >= 2 && initial.nodes.length <= 120, 'Bounded real production ring');
  const order = sequentialOrder(initial.nodes, policy), start = order.indexOf(initial.active);
  assert(start >= 0 && order.length >= 2, 'Initial focus must be a qualified sequential Tab stop');
  ledger.push({ observation: 'initial', policy, expectedRawIndices: order, state: initial });
  for (const backwards of [false, true]) {
    for (let step = 1; step <= order.length; step++) {
      await observeKey(backwards ? 'Shift+Tab' : 'Tab');
      const state = await dialog.evaluate(observeDialog);
      ledger.push({ key: backwards ? 'Shift+Tab' : 'Tab', state });
      assert.deepEqual(state.nodes, initial.nodes, 'No controls replaced during the ring');
      assert.deepEqual(sequentialOrder(state.nodes, policy), order, 'Native radio membership/selection stays fixed');
      assert.deepEqual(state.values, initial.values, 'Unfinished field draft survives navigation');
      assert(state.inside && state.focusVisible, 'Visible keyboard focus remains within dialog');
      assert.equal(state.active, order[expectedNext(order.length, start, step, backwards)]);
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
  const report = { binding, status: 'NOTRUN', cases: [], network: [], passive: [], native: 'NOTRUN', persistedDocumentContent: 'NOT_TESTED' };
  try {
    for (const ext of ['docx', 'xlsx', 'pptx']) {
      const context = await browser.newContext({ locale: 'en-US', viewport: { width: 1440, height: 1000 }, serviceWorkers: 'block' });
      const errors = [], effects = { filechoosers: 0, downloads: 0, popups: 0 };
      const network = { module: ext, http: [], websocket: [] };
      report.network.push(network);
      const passive = { module: ext, timeline: [], trace: null };
      report.passive.push(passive);
      let page;
      try {
        // Settings only, same documented production preflight as existing script.
        await context.addInitScript(() => localStorage.setItem('openaec-office-instellingen', JSON.stringify({ taal: 'en', spelling: { controleren: false } })));
        await context.addInitScript(passiveInit);
        await installNetworkBoundary(context, origin.origin, network);
        page = await context.newPage();
        page.setDefaultTimeout(15000);
        page.on('pageerror', e => errors.push(errorEvidence(e)));
        page.on('filechooser', () => effects.filechoosers++);
        page.on('download', () => effects.downloads++);
        page.on('popup', () => effects.popups++);
        await page.goto(`${baseURL}?offscreenReplay=0`);
        await mark(page, passive.timeline, 'page-loaded');
        const bytes = await readFile(join(appRoot, `public/templates/nieuw.${ext}`));
        const source = binding.fixtures?.[ext];
        assert(source && source.sha256 === sha256(bytes), 'Pinned canonical template bytes');
        const name = `Dialog-keyboard.${ext}`;
        await page.locator('.office input[type=file]').first().setInputFiles({ name, mimeType: 'application/octet-stream', buffer: bytes });
        await mark(page, passive.timeline, 'file-uploaded');
        const readinessEnd = Date.now() + 15000;
        const remaining = () => { const ms = readinessEnd - Date.now(); assert(ms > 0, 'Existing readiness clock exhausted'); return ms; };
        await page.waitForFunction(name => document.querySelector('.office-tabbalk [role=tab][aria-selected=true]')?.textContent?.includes(name), name, { timeout: remaining() });
        await page.locator('.office-lintplek:not([hidden]) .ribbon').waitFor({ timeout: remaining() });
        const baseline = await page.evaluate(workspaceState);
        assertCleanBaseline(baseline, name);
        await mark(page, passive.timeline, 'original-clean-baseline', baseline);
        const modalKey = async key => {
          const before = await mark(page, passive.timeline, `before-key:${key}`, baseline);
          assert.equal(before.modalCount, ['F12', 'F1'].includes(key) ? 0 : 1, 'Expected live modal boundary before key');
          await page.keyboard.press(key);
          await mark(page, passive.timeline, `after-key:${key}`, baseline);
        };
        for (const kind of ['save-as', 'help']) {
          const row = { id: `${ext}-${kind}`, status: 'NOTRUN', ledger: [] };
          report.cases.push(row);
          const opener = await prepareOpener({ page, baseline, name, ext, timeline: passive.timeline, remaining });
          assert(await opener.evaluate(e => e instanceof HTMLElement && e !== document.body && e.isConnected && e.getClientRects().length > 0), 'Visible live opener preflight');
          await modalKey(kind === 'save-as' ? 'F12' : 'F1');
          const dialog = page.getByRole('dialog');
          await dialog.waitFor();
          await mark(page, passive.timeline, 'dialog-visible', baseline);
          assert.equal(await dialog.count(), 1, 'One production dialog');
          assert.equal(await dialog.getAttribute('aria-modal'), 'true');
          // The filename label also contains the separate extension text.
          const field = kind === 'save-as' ? dialog.locator('.opslaanals-naam input[type=text]') : dialog.getByRole('searchbox', { name: 'Search keyboard shortcuts', exact: true });
          assert.equal(await field.count(), 1);
          assert(await field.evaluate(e => e === document.activeElement), 'Product gives the intended real field initial focus');
          row.initialValue = await field.inputValue();
          // Initial field selection is provided by product. Typing does not use fill/focus/model APIs.
          await modalKey('ControlOrMeta+a');
          const draft = kind === 'save-as' ? 'Unfinished-dialog-name' : 'Unfinished search';
          const beforeDraft = await mark(page, passive.timeline, 'before-draft-typing', baseline);
          assert.equal(beforeDraft.modalCount, 1);
          assert(await field.evaluate(e => e === document.activeElement), 'Draft field still owns focus before typing');
          await page.keyboard.type(draft);
          await mark(page, passive.timeline, 'draft-typed', baseline);
          assert.equal(await field.inputValue(), draft);
          await tabRing(page, dialog, row.ledger, kind === 'save-as' ? 'native-save-as-radios' : 'explicit-controls', modalKey);
          await page.screenshot({ path: join(outputDir, `${ext}-${kind}-unfinished.png`) });
          await modalKey('Escape');
          await dialog.waitFor({ state: 'detached' });
          assert(await opener.evaluate(e => e.isConnected && document.activeElement === e), 'Escape restores the same actual opener element');
          assert.deepEqual(await page.evaluate(workspaceState), baseline, 'No tab/name/dirty UI change');
          assert.deepEqual(effects, { filechoosers: 0, downloads: 0, popups: 0 }, 'No chooser/save/download/popup action');
          assert.deepEqual(errors, []);
          // Reopen proves cancellation did not commit the local form draft.
          await modalKey(kind === 'save-as' ? 'F12' : 'F1');
          await dialog.waitFor();
          assert.equal(await field.inputValue(), row.initialValue, 'Canceled draft is not applied on reopening');
          await modalKey('Escape');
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
      } finally {
        try {
          if (page) {
            try {
              passive.trace = await page.evaluate(() => globalThis.__oosDialogPassive?.export());
              assert(passive.trace && !passive.trace.overflow, 'Complete bounded passive trace required');
            } catch (error) {
              passive.archiveError = errorEvidence(error);
              if (!report.error) { report.error = String(error); report.errorDetail = errorEvidence(error); throw error; }
            }
          }
        } finally { await context.close(); }
      }
    }
    report.status = 'PASS';
  } finally { await writeFile(join(outputDir, 'dialog-report.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' }); }
  return report;
}
