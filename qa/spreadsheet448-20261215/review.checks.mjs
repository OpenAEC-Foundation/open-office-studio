/** Pure controls only: no Playwright import, browser, server, build or app. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { runInNewContext } from 'node:vm';
import { qualify, bounded, commands448, retainDownload, runSpreadsheet448, productGitHash, loadQualifiedQ4,
  changeWorkbookLocale, reopenLocaleOnly } from './consumer.mjs';

assert.ok(process.env.OOS448_Q4_ROOT, 'Set the pinned Q4 dependency root for pure driver controls');
const q4 = await import(pathToFileURL(resolve(process.env.OOS448_Q4_ROOT, 'qa/paste-special-20261210/browser.mjs')).href);
const HERE = dirname(fileURLToPath(import.meta.url));
const pins = JSON.parse(await readFile(join(HERE, 'source-pins.json'), 'utf8'));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
function request(route = '/') {
  const now = Date.now(), output = resolve('.local/qa448-never-started');
  return { url: 'http://127.0.0.1:12345' + route, output,
    budget: { check() {}, workDeadlineMs: now + 2000, cleanupDeadlineMs: now + 5000 },
    allocation: { authorized: true, scope: 'spreadsheet448-browser-ctrlenter-locale',
      route, url: 'http://127.0.0.1:12345' + route, output, source: 'a'.repeat(40), tree: 'b'.repeat(40),
      platform: process.platform, qaManifestSha256: 'c'.repeat(64), buildReceiptSha256: 'd'.repeat(64),
      stopAtUTC: new Date(now + 5000).toISOString() } };
}
test('import/default-disabled rejects before context or output creation', async () => {
  const r = request(); r.allocation.authorized = false;
  let contexts = 0;
  await assert.rejects(runSpreadsheet448({ ...r, browser: { newContext() { contexts++; } } }), /DISABLED/);
  assert.equal(contexts, 0);
});
for (const route of ['/', '/office/']) test('exact supported route ' + route, () => qualify(request(route)));
for (const [label, change] of [
  ['unauthorized', r => r.allocation.authorized = false],
  ['wrong scope', r => r.allocation.scope = 'other'],
  ['external origin', r => r.url = 'https://example.com/'],
  ['unsupported route', r => r.url = 'http://127.0.0.1:12345/not-office/'],
  ['changed URL', r => r.allocation.url += '?changed=1'],
  ['wrong output', r => r.allocation.output += '-other'],
  ['bad source', r => r.allocation.source = 'HEAD'],
  ['bad QA inventory', r => r.allocation.qaManifestSha256 = null],
  ['expired work', r => r.budget.workDeadlineMs = Date.now() - 1],
  ['reset/extended reserve', r => r.budget.cleanupDeadlineMs += 600001],
  ['unknown platform', r => r.allocation.platform = 'other'],
  ['aborted', r => r.budget.signal = { aborted: true }],
  ['obsolete allocation stop', r => r.allocation.stopAtUTC = '2026-12-15T14:00:00Z'],
]) test('reject ' + label, () => { const r = request(); change(r); assert.throws(() => qualify(r)); });
for (const platform of ['darwin', 'linux', 'win32']) test('actual Q4 commands plus fill: ' + platform, () => {
  const k = commands448(q4, platform), mod = platform === 'darwin' ? 'Meta' : 'Control';
  assert.equal(k.fill, mod + '+Enter'); assert.equal(k.selectAll, mod + '+a');
  assert.equal(k.save, mod + '+s'); assert.equal(k.undo, mod + '+z'); assert.equal(k.redo, mod + '+y');
  assert.equal(k.formatCells, mod + '+1');
});
test('parent abort/deadline never invokes a transport', async () => {
  let called = false;
  await assert.rejects(bounded(() => { called = true; }, Date.now() - 1, () => {}));
  await assert.rejects(bounded(() => { called = true; }, Date.now() + 100, () => { throw Error('parent abort'); }));
  assert.equal(called, false);
});
test('in-flight helper cannot extend the parent deadline', async () => {
  await assert.rejects(bounded(() => new Promise(() => {}), Date.now() + 15, () => {}), /Original deadline/);
});
test('retain actual file and first ledger before an oracle FAIL', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'qa448-')), path = join(dir, 'saved.xlsx');
  const report = { outputs: [] }, snapshots = [];
  try {
    await assert.rejects(retainDownload({ saveAs: f => writeFile(f, 'actual-failing-download') }, path,
      report, async () => snapshots.push(JSON.parse(JSON.stringify(report))), async bytes => {
        assert.equal(snapshots.length, 1); assert.equal(bytes.toString(), 'actual-failing-download');
        return { pass: false, actual: 'wrong', expected: 'correct' };
      }));
    assert.equal((await readFile(path)).toString(), 'actual-failing-download');
    assert.equal(snapshots[0].outputs[0].oracle, undefined);
    assert.equal(snapshots[1].outputs[0].oracle.pass, false);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
test('reused Q4 WebSocket deny guard never connects', async () => {
  const attempts = []; let handler, connected = false;
  await q4.blockWebSockets({ routeWebSocket: async (_pattern, fn) => { handler = fn; } }, attempts);
  await handler({ url: () => 'ws://127.0.0.1:12345/unexpected',
    close: async () => {}, connectToServer() { connected = true; } });
  assert.equal(connected, false); assert.equal(attempts[0].closed, true);
  await assert.rejects(q4.blockWebSockets({}, []));
});

async function temporary(t) {
  const dir = await mkdtemp(join(tmpdir(), 'qa448-closure-'));
  t.after(async () => {
    assert.equal(dirname(resolve(dir)), resolve(tmpdir()));
    assert.ok(basename(dir).startsWith('qa448-closure-'));
    await rm(dir, { recursive: true, force: true });
  });
  return dir;
}
async function canonicalQ4(dir) {
  const root = join(dir, 'q4');
  for (const file of Object.keys(pins.q4)) {
    await mkdir(dirname(join(root, file)), { recursive: true });
    await cp(resolve(process.env.OOS448_Q4_ROOT, file), join(root, file));
  }
  return root;
}
test('complete actual 7.8MB Git object hashes; old 1MiB-cap mutant is rejected', async t => {
  const file = 'vendor/rekenbladengine/xlsx_wasm_bg.wasm';
  const actual = productGitHash(pins.productCommit, file, process.cwd(), Date.now() + 5000);
  assert.equal(actual.bytes, 7797977); assert.equal(actual.sha256, pins.product[file]);
  assert.throws(() => productGitHash(pins.productCommit, file, process.cwd(), Date.now() - 1));
  const dir = await temporary(t), moduleFile = join(dir, 'old-cap.mjs');
  const source = await readFile(join(HERE, 'consumer.mjs'), 'utf8');
  assert.equal(source.split('maxBuffer: 16 * 1024 * 1024').length, 2);
  await writeFile(moduleFile, source.replace('maxBuffer: 16 * 1024 * 1024', 'maxBuffer: 1024 * 1024'));
  const mutant = await import(pathToFileURL(moduleFile).href);
  assert.throws(() => mutant.productGitHash(pins.productCommit, file, process.cwd(), Date.now() + 5000),
    error => error.code === 'ENOBUFS');
});
test('qualified actual validator rejects missing dist; unqualified sibling is never imported/called', async t => {
  const dir = await temporary(t), assembly = join(dir, 'assembly'), qa = join(assembly, 'qa/spreadsheet448-20261215');
  await cp(HERE, qa, { recursive: true });
  await mkdir(join(assembly, 'scripts'));
  globalThis.__qa448UnusedVerifierLoaded = 0; globalThis.__qa448UnusedVerifierCalled = 0;
  await writeFile(join(assembly, 'scripts/writer-proefbuild.mjs'), `
    globalThis.__qa448UnusedVerifierLoaded++;
    export function verifyBuildReceipt() {
      globalThis.__qa448UnusedVerifierCalled++; throw Error('UNQUALIFIED_VERIFIER_MUST_NOT_RUN');
    }
  `);
  const r = request(), now = Date.now(); let contexts = 0;
  r.output = r.allocation.output = join(dir, 'output');
  r.budget.workDeadlineMs = now + 10000; r.budget.cleanupDeadlineMs = now + 15000;
  Object.assign(r.allocation, { stopAtUTC: new Date(now + 15000).toISOString(),
    appRoot: process.cwd(), dist: join(dir, 'DIST_DOES_NOT_EXIST'), receipt: join(dir, 'NO_RECEIPT'),
    q4Root: await canonicalQ4(dir), qaManifestSha256: sha(await readFile(join(qa, 'files.json'))) });
  const consumer = await import(pathToFileURL(join(qa, 'consumer.mjs')).href);
  await assert.rejects(consumer.runSpreadsheet448({ ...r, fixture: join(qa, 'fixtures'),
    browser: { newContext() { contexts++; throw Error('NO_BROWSER_ALLOWED'); } } }), /ENOENT/);
  assert.equal(contexts, 0); assert.equal(globalThis.__qa448UnusedVerifierLoaded, 0);
  assert.equal(globalThis.__qa448UnusedVerifierCalled, 0);
  const report = JSON.parse(await readFile(join(r.output, 'report.json'), 'utf8'));
  assert.equal(report.status, 'FAIL_OR_NOT_COMPLETED'); assert.equal(report.resourcesClosed, true);
  delete globalThis.__qa448UnusedVerifierLoaded; delete globalThis.__qa448UnusedVerifierCalled;
});
test('tampering the actually selected validator rejects before any module code is imported', async t => {
  const dir = await temporary(t), root = await canonicalQ4(dir);
  globalThis.__qa448TamperedVerifierLoaded = 0;
  await writeFile(join(root, 'scripts/writer-proefbuild.mjs'),
    'globalThis.__qa448TamperedVerifierLoaded++; throw Error("TAMPERED_VERIFIER_MUST_NOT_LOAD");');
  await assert.rejects(loadQualifiedQ4(root, pins), /writer-proefbuild/);
  assert.equal(globalThis.__qa448TamperedVerifierLoaded, 0);
  delete globalThis.__qa448TamperedVerifierLoaded;
});

function localeTransport(change = {}) {
  const events = [], element = {}, state = { value: 'en-US', focused: true,
    options: ['nl-NL','en-GB','en-US','de-DE','fr-FR','es-ES','it-IT','pt-BR','zh-CN','lo-LA'],
    changes: [{ trusted: true, focused: true, intended: true, value: 'nl-NL' }], ...change };
  const field = { inputValue: async () => state.value,
    locator: selector => { assert.equal(selector, 'option'); return {
      evaluateAll: async fn => fn(state.options.map(value => ({ value }))) }; },
    evaluate: async fn => runInNewContext('(' + fn.toString() + ')(element)', {
      element, document: { activeElement: state.focused ? element : {}, hasFocus: () => true } }), };
  const submit = {};
  const dialog = {
    waitFor: async ({ state: value }) => { events.push('dialog:' + value); },
    locator: selector => { assert.equal(selector, 'label'); return {
      filter: opts => { assert.deepEqual(opts, { hasText: 'Workbook locale' }); return {
        locator: tag => { assert.equal(tag, 'select'); return field; },
      }; },
    }; },
    getByRole: (role, opts) => { assert.equal(role, 'button'); assert.deepEqual(opts, { name: 'OK', exact: true }); return submit; },
  };
  const page = {
    getByRole: (role, opts) => { assert.equal(role, 'dialog');
      assert.deepEqual(opts, { name: 'Format Cells › Number', exact: true }); return dialog; },
    keyboard: { press: async key => { events.push('key:' + key);
      if (state.throwKey === key) throw Error('INPUT_ERROR');
      if (key === 'Enter') state.value = state.deliveredValue ?? 'nl-NL'; } },
    evaluate: async fn => runInNewContext('(' + fn.toString() + ')()', { window: { __qa448: { localeChanges: state.changes } } }),
    waitForFunction: async fn => {
      const actual = runInNewContext('(' + fn.toString() + ')()', { document: {
        querySelectorAll: () => [{ querySelector: () => ({ textContent: 'Format Cells › Number' }),
          querySelectorAll: () => [{ isConnected: true, disabled: !!state.previewNotReady }] }],
      } });
      if (!actual) throw Error('PARENT_BOUNDED_READINESS_TIMEOUT');
    },
  };
  const driver = { clickOnce: async (_p, target) => {
    events.push(target === field ? 'pointer:locale' : 'pointer:OK');
    if (state.pointerError) throw Error('POINTER_ERROR');
  } };
  return { page, driver, events };
}
test('actual locale helper uses one existing pointer contract and platform keys, without setters', async () => {
  for (const platform of ['darwin', 'linux', 'win32']) {
    const t = localeTransport(), keys = commands448(q4, platform);
    await changeWorkbookLocale(t.page, t.driver, keys, fn => fn());
    assert.deepEqual(t.events, ['key:' + keys.formatCells, 'dialog:visible', 'pointer:locale',
      'key:ArrowUp', 'key:ArrowUp', 'key:Enter', 'pointer:OK', 'dialog:hidden']);
  }
});
for (const [label, change] of [
  ['wrong initial locale', { value: 'nl-NL' }], ['changed option order', { options: ['en-US','nl-NL'] }],
  ['lost SELECT focus', { focused: false }], ['intercepted pointer', { pointerError: true }],
  ['keyboard error', { throwKey: 'ArrowUp' }], ['partial delivery', { deliveredValue: 'en-GB' }],
  ['no event', { changes: [] }],
  ...['trusted','focused','intended'].map(key => [key + ' event false',
    { changes: [{ trusted: true, focused: true, intended: true, value: 'nl-NL', [key]: false }] }]),
  ['wrong final event', { changes: [{ trusted: true, focused: true, intended: true, value: 'en-GB' }] }],
  ['preview never ready', { previewNotReady: true }],
]) test('locale helper stops without submit/retry: ' + label, async () => {
  const t = localeTransport(change);
  await assert.rejects(changeWorkbookLocale(t.page, t.driver, commands448(q4, 'linux'), fn => fn()));
  assert.equal(t.events.includes('pointer:OK'), false);
  assert.ok(t.events.filter(e => e === 'pointer:locale').length <= 1);
  if (change.throwKey) assert.equal(t.events.includes('key:Enter'), false);
});

test('actual fresh-reopen helper verifies retained bytes and close before new context', async t => {
  const dir = await temporary(t), file = join(dir, 'locale-only.xlsx'), bytes = Buffer.from('retained-XML-checked-file');
  await writeFile(file, bytes);
  const before = { ctx: {}, row: { closed: false, ordinal: 1 } }, calls = [];
  const result = await reopenLocaleOnly(before, { file, sha256: sha(bytes) }, async () => {
    calls.push('close'); before.row.closed = true;
  }, async input => { calls.push('open'); assert.equal(before.row.closed, true); assert.deepEqual(input, bytes);
    return { ctx: {}, row: { ordinal: 2, inputSha256: sha(input) } }; });
  assert.deepEqual(calls, ['close','open']); assert.equal(result.closedBeforeReopen, true);
  assert.equal(result.inputSha256, sha(bytes));
});
for (const mode of ['unclosed','close-error','changed-bytes','same-context','wrong-input','old-ordinal'])
  test('fresh-reopen helper rejects ' + mode, async t => {
    const dir = await temporary(t), file = join(dir, 'locale-only.xlsx'), bytes = Buffer.from('saved');
    await writeFile(file, bytes);
    const before = { ctx: {}, row: { closed: false, ordinal: 1 } }; let opened = 0;
    await assert.rejects(reopenLocaleOnly(before, { file, sha256: mode === 'changed-bytes' ? 'f'.repeat(64) : sha(bytes) },
      async () => { if (mode === 'close-error') throw Error('CLOSE_ERROR'); before.row.closed = mode !== 'unclosed'; },
      async () => { opened++; return { ctx: mode === 'same-context' ? before.ctx : {}, row: {
        ordinal: mode === 'old-ordinal' ? 1 : 2, inputSha256: mode === 'wrong-input' ? 'f'.repeat(64) : sha(bytes) } }; }));
    if (['unclosed','close-error','changed-bytes'].includes(mode)) assert.equal(opened, 0);
  });

test('all eleven actual APP source pins qualify, distinct QA main lacks unmerged handler', () => {
  for (const [file, digest] of Object.entries(pins.product))
    assert.equal(productGitHash(pins.uiSource, file, process.cwd(), Date.now() + 5000).sha256, digest, file);
  assert.notEqual(productGitHash(pins.qaBase, 'src/lint/rekenblad-toetsen.ts', process.cwd(), Date.now() + 5000).sha256,
    pins.product['src/lint/rekenblad-toetsen.ts']);
});
