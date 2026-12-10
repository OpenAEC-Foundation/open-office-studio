import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveRuntimeTools, resourceLedger } from './module-contract.mjs';

test('real Node CJS import resolves the actual default namespace without launch', async () => {
  const namespace = await import('./fixtures/module-cjs.cjs');
  assert.equal(namespace.chromium, undefined, 'Fixture reproduces absent named Chromium export');
  const tools = resolveRuntimeTools(namespace, namespace);
  assert.equal(tools.chromium, namespace.default.chromium);
  assert.equal(tools.preview, namespace.default.preview);
  assert.deepEqual(tools.exportPaths, { vite: 'default.preview', playwright: 'default.chromium' });
});
test('real Node ESM import resolves named tooling exports without launch', async () => {
  const namespace = await import('./fixtures/module-esm.mjs');
  const tools = resolveRuntimeTools(namespace, namespace);
  assert.equal(tools.chromium, namespace.chromium);
  assert.equal(tools.preview, namespace.preview);
  assert.deepEqual(tools.exportPaths, { vite: 'preview', playwright: 'chromium' });
});
test('real imported malformed Chromium module refuses before either start function', async () => {
  const namespace = await import('./fixtures/module-invalid.mjs');
  assert.throws(() => resolveRuntimeTools(namespace, namespace), /chromium.launch must be an actual function/);
});
test('missing/nonfunction/ambiguous tooling exports refuse; identical aliases are allowed', () => {
  let starts = 0;
  const preview = () => starts++, chromium = { launch() { starts++; } };
  for (const bad of [undefined, null, {}, { chromium: {} }, { default: {} }, { chromium: { launch: 'bad' } }, { chromium, default: { chromium: { launch() {} } } }]) {
    assert.throws(() => resolveRuntimeTools({ preview }, bad));
  }
  for (const bad of [undefined, {}, { preview: 'bad' }, { preview, default: { preview() {} } }]) {
    assert.throws(() => resolveRuntimeTools(bad, { chromium }));
  }
  const tools = resolveRuntimeTools({ preview, default: { preview } }, { chromium, default: { chromium } });
  assert.equal(tools.chromium, chromium);
  assert.equal(starts, 0, 'Preflight does not create resources');
});
test('preflight refusal leaves resource attempts/creation/closure explicitly absent', () => {
  const ledger = resourceLedger();
  assert.throws(() => resolveRuntimeTools({}, {}));
  for (const resource of Object.values(ledger)) {
    assert.deepEqual(resource, { attempted: false, created: false, closeAttempted: false, closed: null });
  }
  assert.notEqual(ledger.browser, ledger.server);
});
