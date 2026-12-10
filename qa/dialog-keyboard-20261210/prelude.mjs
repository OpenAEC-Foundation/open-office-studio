import assert from 'node:assert/strict';
import { sha256 } from './contract.mjs';

export function validatePreludeSource(contract, build, readGit) {
  assert.equal(contract.appCommit, 'd4ae9aeb17d2790354eb8b9be82d47a86e98cd5c');
  assert.equal(contract.appTree, '90c6b16b8f63476bc761d431478e44e867229948');
  assert.equal(build.source, contract.appCommit);
  assert.equal(build.tree, contract.appTree);
  assert.equal(contract.files.length, 5);
  assert.equal(new Set(contract.files.map(f => f.path)).size, 5);
  for (const file of contract.files) {
    assert(file.path.startsWith('src/') && !file.path.includes('..'));
    const bytes = readGit(file.path);
    assert.equal(bytes.length, file.bytes, file.path);
    assert.equal(sha256(bytes), file.sha256, file.path);
  }
}

export function passiveInit() {
  // Own observer state only. Never focus, write app state, prevent an event or
  // call an editor. Mutation sampling emits only changes to the observed state.
  const events = [], limit = 2000;
  let overflow = false, previous;
  const describe = e => e instanceof HTMLElement ? { tag: e.tagName, type: e.getAttribute('type'), id: e.id,
    role: e.getAttribute('role'), testId: e.getAttribute('data-testid'), className: e.className,
    connected: e.isConnected, visible: e.getClientRects().length > 0 && getComputedStyle(e).visibility === 'visible' } : null;
  function snapshot() {
    const tabs = [...document.querySelectorAll('.office-tabbalk [role=tab]')];
    const selected = tabs.filter(t => t.getAttribute('aria-selected') === 'true');
    const panel = selected.length === 1 ? document.getElementById(selected[0].getAttribute('aria-controls')) : null;
    const active = document.activeElement;
    const buttons = [...document.querySelectorAll('.office-titelbalk button[aria-label="Save as"]')];
    return { workspace: tabs.map(e => ({ text: e.textContent, selected: e.getAttribute('aria-selected'), title: e.getAttribute('title') })),
      focus: describe(active), focusInActivePanel: !!panel?.contains(active),
      uniqueFocusedDocxPortal: !!(active instanceof HTMLElement && active.classList.contains('paged-editor__yrs-input') &&
        document.querySelectorAll('.paged-editor__yrs-input').length === 1),
      selectedCount: selected.length, selectedText: selected[0]?.textContent,
      saveAsReady: buttons.length === 1 && !buttons[0].disabled && buttons[0].getClientRects().length > 0,
      modalCount: [...document.querySelectorAll('[role=dialog],[role=alertdialog]')].filter(e => e.getClientRects().length && !e.closest('[hidden],[inert]')).length };
  }
  function record(label, detail = null) {
    const row = { seq: events.length, monotonicMS: performance.now(), utc: new Date().toISOString(), label, detail, ...snapshot() };
    if (events.length < limit) events.push(row); else overflow = true;
    return row;
  }
  const changed = () => {
    const current = JSON.stringify(snapshot());
    if (current !== previous) { previous = current; record('observed-state-change'); }
  };
  for (const type of ['keydown', 'keyup', 'focusin']) document.addEventListener(type, event => {
    record(type, { key: event.key ?? null, code: event.code ?? null, ctrl: !!event.ctrlKey, meta: !!event.metaKey,
      alt: !!event.altKey, shift: !!event.shiftKey, trusted: event.isTrusted, target: describe(event.target) });
  }, { capture: true, passive: true });
  const observe = () => { new MutationObserver(changed).observe(document.documentElement,
    { subtree: true, childList: true, characterData: true, attributes: true,
      attributeFilter: ['title', 'disabled', 'aria-selected', 'aria-label', 'hidden', 'inert'] }); changed(); };
  if (document.documentElement) observe(); else document.addEventListener('DOMContentLoaded', observe, { once: true });
  globalThis.__oosDialogPassive = { mark: record, export: () => ({ events, overflow, limit }) };
}

export function assertCleanBaseline(baseline, name) {
  const selected = baseline.filter(r => r.selected === 'true');
  assert.equal(selected.length, 1);
  assert.equal(selected[0].text, name, 'Original baseline must be clean; never normalize dirty state');
  assert.equal(selected[0].title, name);
}

export async function mark(page, timeline, label, baseline = null) {
  const since = timeline.find(r => r.label === 'original-clean-baseline')?.seq ?? null;
  const row = await page.evaluate(({ label, since }) => {
    if (!globalThis.__oosDialogPassive) throw new Error('Missing passive observer');
    const row = globalThis.__oosDialogPassive.mark(label);
    const trace = globalThis.__oosDialogPassive.export();
    return { ...row, overflow: trace.overflow, workspaceSamples: trace.events.filter(e => e.seq >= (since ?? row.seq))
      .map(e => ({ seq: e.seq, label: e.label, monotonicMS: e.monotonicMS, workspace: e.workspace })) };
  }, { label, since });
  timeline.push(row);
  assert.equal(row.overflow, false, 'Passive evidence overflow');
  if (baseline) {
    assert.deepEqual(row.workspace, baseline, `Workspace changed at ${label}`);
    for (const sample of row.workspaceSamples) assert.deepEqual(sample.workspace, baseline,
      `Workspace transition at ${sample.label}/${sample.seq} before ${label}`);
  }
  return row;
}

export function qualifyOpener(facts, name, ext) {
  assert.equal(facts.selectedCount, 1);
  assert.equal(facts.selectedText, name);
  assert.equal(facts.saveAsReady, true);
  assert.equal(facts.modalCount, 0);
  assert(facts.focus?.connected && facts.focus.visible && !['BODY','HTML'].includes(facts.focus.tag));
  assert(facts.focusInActivePanel || (ext === 'docx' && facts.uniqueFocusedDocxPortal === true),
    'Actual product-restored opener must belong to current document, not a workspace control');
}

export async function prepareOpener({ page, baseline, name, ext, timeline, remaining, observe = mark }) {
  assertCleanBaseline(baseline, name);
  const budget = () => { const ms = remaining(); assert(Number.isFinite(ms) && ms > 0 && ms <= 15000, 'Existing readiness clock exhausted'); return ms; };
  budget();
  const before = await observe(page, timeline, 'before-public-readiness', baseline);
  assert.equal(before.modalCount, 0, 'No modal may precede the opener');
  await page.waitForFunction(() => {
    const buttons = [...document.querySelectorAll('.office-titelbalk button[aria-label="Save as"]')];
    return buttons.length === 1 && !buttons[0].disabled && buttons[0].getClientRects().length > 0;
  }, undefined, { timeout: budget() });
  budget();
  const ready = await observe(page, timeline, 'public-save-as-ready', baseline);
  assert.equal(ready.saveAsReady, true); assert.equal(ready.modalCount, 0);
  const beforeClick = await observe(page, timeline, 'before-active-tab-click', baseline);
  assert.equal(beforeClick.saveAsReady, true); assert.equal(beforeClick.modalCount, 0);
  await page.locator('.office-tabbalk [role=tab][aria-selected=true]').click({ timeout: budget() });
  const facts = await observe(page, timeline, 'after-active-tab-click', baseline);
  qualifyOpener(facts, name, ext);
  // No Tab, focus setter, editor call or other key before the real F12/F1.
  return page.evaluateHandle(() => document.activeElement);
}
