import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { prepareOpener, qualifyOpener, assertCleanBaseline, mark, validatePreludeSource } from './prelude.mjs';
import { git } from './contract.mjs';

const name = 'Dialog-keyboard.docx';
const baseline = [{ text: 'Start', title: 'Start', selected: 'false' }, { text: name, title: name, selected: 'true' }];
const facts = () => ({ workspace: structuredClone(baseline), selectedCount: 1, selectedText: name,
  saveAsReady: true, modalCount: 0, focus: { tag: 'INPUT', visible: true, connected: true },
  focusInActivePanel: true, uniqueFocusedDocxPortal: false });
function fixture() {
  const calls = [], timeline = [], handle = {};
  const page = {
    keyboard: { press: () => assert.fail('Prelude must never send Tab or another key') },
    waitForFunction: async (_fn, _arg, options) => { calls.push(['ready', options.timeout]); },
    locator: selector => ({ click: async options => { assert(selector.includes('aria-selected=true')); calls.push(['click', options.timeout]); } }),
    evaluateHandle: async () => { calls.push(['opener']); return handle; },
  };
  const observe = async (_page, rows, label, expected) => { const row = facts(); assert.deepEqual(row.workspace, expected); rows.push({ label }); return row; };
  return { page, calls, timeline, handle, observe, remaining: () => 400, baseline, name, ext: 'docx' };
}
test('actual prepareOpener waits public ready, genuinely clicks selected tab, returns handle with zero keys/setters', async () => {
  const f = fixture(); const original = structuredClone(baseline);
  assert.equal(await prepareOpener(f), f.handle);
  assert.deepEqual(f.calls, [['ready', 400], ['click', 400], ['opener']]);
  assert.deepEqual(f.timeline.map(r => r.label), ['before-public-readiness', 'public-save-as-ready', 'before-active-tab-click', 'after-active-tab-click']);
  assert.deepEqual(baseline, original);
});
test('actual prepareOpener rejects dirty/expired preflight before any click or opening key', async () => {
  for (const edit of [f => { f.baseline = [{ text: name+', unsaved changes', title: name, selected: 'true' }]; }, f => { f.remaining = () => 0; }]) {
    const f = fixture(); edit(f); await assert.rejects(prepareOpener(f)); assert.deepEqual(f.calls, []);
  }
  const f = fixture(); f.page.waitForFunction = async () => { throw new Error('Public readiness unavailable'); };
  await assert.rejects(prepareOpener(f), /readiness unavailable/); assert.deepEqual(f.calls, []);
});
test('actual prepareOpener does not reset a consumed readiness clock after waiting', async () => {
  const f = fixture(); let reads = 0; f.remaining = () => ++reads <= 2 ? 10 : 0;
  await assert.rejects(prepareOpener(f), /clock exhausted/);
  assert.deepEqual(f.calls, [['ready', 10]]);
});
test('actual prepareOpener plus actual mark stop dirty transition during readiness before the real tab click', async () => {
  const f = fixture(); f.observe = mark;
  f.page.evaluate = async (_fn, { label }) => ({ ...facts(), label, seq: 1, overflow: false, workspaceSamples: [],
    ...(label === 'public-save-as-ready' ? { workspace: [{ text: name+', unsaved changes' }] } : {}) });
  await assert.rejects(prepareOpener(f), /Workspace changed/);
  assert.deepEqual(f.calls, [['ready', 400]], 'No tab click, handle capture or key after dirty transition');
  assert.equal(f.timeline.at(-1).label, 'public-save-as-ready');
});
test('opener ownership rejects unknown/body/wrong-document/unready/modal/nonvisible focus; unique Docx portal only', () => {
  for (const edit of [f => { f.selectedCount = 0; }, f => { f.selectedText = 'Wrong.docx'; }, f => { f.saveAsReady = false; }, f => { f.modalCount = 1; }, f => { f.focus = null; }, f => { f.focus.tag = 'BODY'; }, f => { f.focus.visible = false; }, f => { f.focus.connected = false; }, f => { f.focusInActivePanel = false; }]) {
    const f = facts(); edit(f); assert.throws(() => qualifyOpener(f, name, 'docx'));
  }
  const portal = facts(); portal.focusInActivePanel = false; portal.uniqueFocusedDocxPortal = true;
  qualifyOpener(portal, name, 'docx'); assert.throws(() => qualifyOpener(portal, name, 'xlsx'));
  assert.throws(() => assertCleanBaseline([], name));
});
test('actual milestone keeps first dirty transition even if current state became clean again', async () => {
  const row = { seq: 4, label: 'after-key:Escape', overflow: false, workspace: baseline,
    workspaceSamples: [{ seq: 3, label: 'keydown', workspace: [{ text: name+', unsaved changes' }] }] };
  const page = { evaluate: async () => row };
  const timeline = [{ seq: 1, label: 'original-clean-baseline' }];
  await assert.rejects(mark(page, timeline, 'after-key:Escape', baseline), /Workspace transition/);
  assert.equal(timeline.at(-1), row, 'Rejected evidence is retained');
  await assert.rejects(mark({ evaluate: async () => ({ ...row, overflow: true }) }, [], 'test', baseline), /overflow/);
});
test('C1 extra opener/Tab/public-label source bindings are exact and reject any file/ref mutation', async () => {
  const contract = JSON.parse(await readFile(new URL('./prelude-source.json', import.meta.url)));
  const bytes = new Map(contract.files.map(f => [f.path, git('show', `${contract.appCommit}:${f.path}`)]));
  const build = { source: contract.appCommit, tree: contract.appTree };
  validatePreludeSource(contract, build, p => bytes.get(p));
  for (const file of contract.files) assert.throws(() => validatePreludeSource(contract, build,
    p => p === file.path ? Buffer.from('tampered source') : bytes.get(p)));
  assert.throws(() => validatePreludeSource(contract, { ...build, source: '0'.repeat(40) }, p => bytes.get(p)));
  assert.throws(() => validatePreludeSource(contract, { ...build, tree: '0'.repeat(40) }, p => bytes.get(p)));
});
