/** Pure controls only: no Playwright import, browser, server, build or app. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { qualify, bounded, commands448, retainDownload, runSpreadsheet448 } from './consumer.mjs';

assert.ok(process.env.OOS448_Q4_ROOT, 'Set the pinned Q4 dependency root for pure driver controls');
const q4 = await import(pathToFileURL(resolve(process.env.OOS448_Q4_ROOT, 'qa/paste-special-20261210/browser.mjs')).href);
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
]) test('reject ' + label, () => { const r = request(); change(r); assert.throws(() => qualify(r)); });
for (const platform of ['darwin', 'linux', 'win32']) test('actual Q4 commands plus fill: ' + platform, () => {
  const k = commands448(q4, platform), mod = platform === 'darwin' ? 'Meta' : 'Control';
  assert.equal(k.fill, mod + '+Enter'); assert.equal(k.selectAll, mod + '+a');
  assert.equal(k.save, mod + '+s'); assert.equal(k.undo, mod + '+z'); assert.equal(k.redo, mod + '+y');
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
