/** Actual-function/AST controls only. Fake DOM is not browser acceptance. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import { observeLocaleDiagnostics, retainLocaleDiagnostic } from './consumer.mjs';

function fixture() {
  const listeners = new Map(), microtasks = [];
  const field = { tagName: 'SELECT', isConnected: true, value: 'en-US', outerHTML: '<select>locale</select>' };
  const label = { textContent: 'Workbook locale English Nederlands', querySelectorAll: () => [field] };
  const dialog = { isConnected: true, outerHTML: '<section role="dialog">Format Cells</section>',
    querySelector: () => ({ textContent: 'Format Cells › Number' }), querySelectorAll: () => [label] };
  const state = { dialogs: [dialog], active: field, error: false };
  const document = { readyState: 'complete', hasFocus: () => true,
    get activeElement() { return state.active; }, body: { outerHTML: '<body>synthetic</body>' },
    querySelector: () => ({ textContent: 'QA448-locale-only.xlsx' }),
    querySelectorAll: selector => { if (state.error) throw Error('OBSERVATION_ERROR');
      return selector === '[role=dialog]' ? state.dialogs : [{}]; } };
  let mutation;
  const window = { __pasteQA: { events: [{ type: 'pointerdown', trusted: true }], calls: [] },
    addEventListener(type, fn, options) {
      assert.deepEqual(JSON.parse(JSON.stringify(options)), { capture: true, passive: true }); listeners.set(type, fn);
    } };
  const sandbox = { window, document, location: { href: 'http://127.0.0.1:123/office/' }, performance: { now: () => 1 },
    queueMicrotask: fn => microtasks.push(fn), MutationObserver: class { constructor(cb) { mutation = cb; }
      observe(node, opts) { assert.equal(node, document); assert.equal(opts.subtree, true); } } };
  runInNewContext('(' + observeLocaleDiagnostics.toString() + ')()', sandbox);
  const read = dom => JSON.parse(JSON.stringify(window.__qa448Diagnostic.read(dom)));
  function fire(type, extra = {}) {
    const e = { type, isTrusted: true, target: field, key: 'Enter', code: 'Enter', defaultPrevented: false, eventPhase: 1,
      preventDefault() { throw Error('OBSERVER_MUST_NOT_PREVENT'); },
      stopPropagation() { throw Error('OBSERVER_MUST_NOT_STOP'); }, ...extra };
    listeners.get(type)(e); return e;
  }
  return { state, field, dialog, read, fire, mutate: () => mutation(), flush: () => {
    while (microtasks.length) microtasks.shift()();
  } };
}

test('actual observer records pre-event and post-dispatch native state without changing the event', () => {
  const f = fixture(); f.mutate();
  const event = f.fire('keydown'); f.field.value = 'nl-NL'; event.defaultPrevented = true; event.eventPhase = 0;
  f.flush(); const r = f.read(true);
  const before = r.rows.find(e => e.phase === 'capture'), after = r.rows.find(e => e.phase === 'after-capture-microtask');
  assert.equal(before.state.select.value, 'en-US'); assert.equal(after.state.select.value, 'nl-NL');
  assert.equal(before.state.select.focused, true); assert.equal(before.trusted, true);
  assert.equal(before.defaultPrevented, false); assert.equal(after.defaultPrevented, true);
  assert.equal(before.dispatchEnded, false); assert.equal(after.dispatchEnded, true);
  assert.equal(r.dom.rememberedSelect, '<select>locale</select>');
  assert.equal(r.q4.events[0].trusted, true);
  assert.deepEqual(r.errors, []);
});

test('microtask observation does not pretend an unfinished dispatch already ended', () => {
  const f = fixture(); f.fire('keydown'); f.flush();
  assert.equal(f.read().rows.at(-1).dispatchEnded, false);
});

test('actual submit/removal observer preserves the disconnected SELECT and actual focus', () => {
  const f = fixture(); f.mutate(); f.fire('submit');
  f.dialog.isConnected = false; f.field.isConnected = false; f.state.dialogs = []; f.state.active = { tagName: 'BODY', isConnected: true };
  f.mutate(); f.flush(); const r = f.read(true);
  assert.equal(r.current.dialogCount, 0); assert.equal(r.current.selectCount, 0);
  assert.equal(r.current.select.connected, false); assert.equal(r.current.select.focused, false);
  assert.ok(r.rows.some(e => e.type === 'submit' && e.trusted));
  assert.ok(r.rows.some(e => e.phase === 'dialog-removal' && e.trusted === null));
});

for (const type of ['keyup', 'change', 'input', 'focusin', 'focusout', 'focus', 'blur'])
  test('actual observer retains ' + type + ' and does not invent trust', () => {
    const f = fixture(); f.fire(type, { isTrusted: false, inputType: 'insertText' }); f.flush();
    const e = f.read().rows.find(row => row.phase === 'capture');
    assert.equal(e.type, type); assert.equal(e.trusted, false); assert.equal(e.inputType, 'insertText');
  });

test('actual ledger, error, microtask and DOM caps stay bounded', () => {
  const f = fixture();
  for (let i = 0; i < 1000; i++) f.fire('input', { key: 'x'.repeat(1000) });
  assert.ok(f.read().pending <= 96); f.flush();
  let r = f.read(); assert.equal(r.rows.length, 96); assert.ok(r.dropped > 0);
  assert.ok(r.rows.every(e => e.key.length <= 32)); assert.equal(r.pending, 0);
  f.dialog.outerHTML = f.field.outerHTML = 'x'.repeat(50000);
  r = f.read(true); assert.equal(r.dom.dialogs[0].length, 16384); assert.equal(r.dom.rememberedSelect.length, 4096);
  f.state.error = true;
  for (let i = 0; i < 20; i++) assert.doesNotThrow(() => f.read(true));
  assert.equal(f.read().errors.length, 8);
});

test('observer errors and post-dispatch target errors never escape into app events', () => {
  const f = fixture(); f.state.error = true;
  assert.doesNotThrow(() => f.fire('keydown')); f.state.error = false;
  const e = f.fire('keydown'); Object.defineProperty(e.target, 'value', { get() { throw Error('TARGET_READ_ERROR'); } });
  assert.doesNotThrow(() => f.flush()); assert.ok(f.read().errors.includes('TARGET_READ_ERROR'));
});

const budget = () => ({ check() {}, workDeadlineMs: Date.now() + 2000, signal: { aborted: false } });
test('actual retention journals raw state and requests failure DOM only for failure', async () => {
  for (const phase of ['after-three-keys', 'failure']) {
    const row = {}; let saved = 0;
    await retainLocaleDiagnostic({ evaluate: async (_fn, dom) => {
      assert.equal(dom, phase === 'failure'); return { errors: [], current: { dialogCount: 0 } };
    } }, row, phase, budget(), async () => { saved++; assert.equal(row.localeDiagnostics[0].status, 'RECORDED'); });
    assert.equal(saved, 1);
  }
});
for (const mode of ['transport', 'journal', 'observer', 'missing', 'aborted', 'expired', 'parent-check'])
  test('actual optional diagnostics preserve the original main error: ' + mode, async () => {
    const original = Error('ORIGINAL_INPUT_FAILURE'), row = {}; let evaluations = 0;
    const b = budget(); if (mode === 'aborted') b.signal.aborted = true;
    if (mode === 'parent-check') b.check = () => { throw Error('PARENT_ABORT'); };
    if (mode === 'expired') b.workDeadlineMs = Date.now() - 1;
    let caught;
    try { throw original; } catch (e) {
      caught = e;
      await retainLocaleDiagnostic({ evaluate: async () => {
        evaluations++; if (mode === 'transport') throw Error('DIAGNOSTIC_TRANSPORT');
        return mode === 'missing' ? null : { errors: mode === 'observer' ? ['OBSERVER_ERROR'] : [] };
      } }, row, 'failure', b, async () => { if (mode === 'journal') throw Error('JOURNAL_ERROR'); });
    }
    assert.equal(caught, original);
    const receipt = row.localeDiagnostics[0];
    if (mode === 'journal') assert.match(receipt.journalError, /JOURNAL_ERROR/);
    else assert.equal(receipt.status, 'UNAVAILABLE');
    if (['aborted','expired','parent-check'].includes(mode)) assert.equal(evaluations, 0);
  });
test('actual diagnostic reads cannot extend original work time or grow unlimited receipts', async () => {
  const row = {}, b = budget(); b.workDeadlineMs = Date.now() + 15;
  await retainLocaleDiagnostic({ evaluate: () => new Promise(() => {}) }, row, 'failure', b, async () => {});
  assert.equal(row.localeDiagnostics[0].status, 'UNAVAILABLE');
  for (let i = 0; i < 10; i++) await retainLocaleDiagnostic({}, row, 'failure', b, async () => {});
  assert.equal(row.localeDiagnostics.length, 4);
});

test('actual full consumer AST reverts exactly to 7c71 when ONLY diagnostic additions are removed', async () => {
  assert.ok(process.env.OOS448_TYPESCRIPT, 'Use the existing pinned project TypeScript; no install');
  const ts = createRequire(import.meta.url)(process.env.OOS448_TYPESCRIPT);
  const current = await readFile(new URL('./consumer.mjs', import.meta.url), 'utf8');
  const prior = execFileSync('git', ['show', '7c71b0d87c62daefede8c407f7c762f4c751aaf7:qa/spreadsheet448-20261215/consumer.mjs'], { encoding: 'utf8' });
  function ast(text) { const file = ts.createSourceFile('consumer.mjs', text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
    assert.deepEqual(file.parseDiagnostics, []); return file; }
  function restore(text) {
    const file = ast(text); const ranges = file.statements.filter(s => ts.isFunctionDeclaration(s) &&
      ['observeLocaleDiagnostics','retainLocaleDiagnostic'].includes(s.name?.text)).map(s => [s.getFullStart(), s.end]);
    assert.equal(ranges.length, 2);
    for (const [start, end] of ranges.reverse()) text = text.slice(0, start) + text.slice(end);
    for (const [from,to] of [
      ['page, driver, keys, call, diagnostic)', 'page, driver, keys, call)'],
      ["  if (diagnostic) await diagnostic('after-three-keys');\n", ''],
      ['  let failure, active;', '  let failure;'],
      ['    async function open(bytes, name)', '    let active;\n    async function open(bytes, name)'],
      ["      if (process.platform === 'darwin' && name === 'QA448-locale-only.xlsx')\n        await call(() => ctx.addInitScript(observeLocaleDiagnostics));\n", ''],
      ["changeWorkbookLocale(active.page, driver, keys, call,\n      process.platform === 'darwin' ? phase => retainLocaleDiagnostic(active.page, active.row, phase, budget, journal) : undefined)",
        'changeWorkbookLocale(active.page, driver, keys, call)'],
      ["    if (process.platform === 'darwin' && active?.row.name === 'QA448-locale-only.xlsx' && !active.row.closed)\n      await retainLocaleDiagnostic(active.page, active.row, 'failure', budget, journal).catch(e => {\n        report.diagnosticRetentionError = String(e).slice(0, 512);\n      });\n", ''],
    ]) { assert.equal(text.split(from).length, 2, from); text = text.replace(from,to); }
    return ts.createPrinter({ removeComments: true }).printFile(ast(text));
  }
  const originalAST = ts.createPrinter({ removeComments: true }).printFile(ast(prior));
  assert.equal(restore(current), originalAST);
  assert.notEqual(restore(current.replace("['ArrowUp', 'ArrowUp', 'Enter']", "['ArrowUp', 'Enter']")), originalAST);
  assert.notEqual(restore(current.replace('Math.min(8000,', 'Math.min(16000,')), originalAST);
  assert.notEqual(restore(current.replace('await call(() => page.keyboard.press(command));',
    '{ await Promise.resolve(); await call(() => page.keyboard.press(command)); }')), originalAST);
});
