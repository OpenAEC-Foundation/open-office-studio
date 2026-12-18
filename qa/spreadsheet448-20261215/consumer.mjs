/** Import-only consumer. The parent owns the verified build, server, browser and clock. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const hash = b => createHash('sha256').update(b).digest('hex');
const SCOPE = 'spreadsheet448-browser-ctrlenter-locale';

/** Hash the complete pinned Git object, including the 7.8 MB production WASM. */
export function productGitHash(source, file, cwd, deadlineMs) {
  assert.match(source, /^[a-f0-9]{40}$/);
  const left = deadlineMs - Date.now();
  assert.ok(left > 0, 'Original deadline');
  const bytes = execFileSync('git', ['show', `${source}:${file}`], {
    cwd, timeout: Math.min(5000, left), maxBuffer: 16 * 1024 * 1024,
  });
  return { bytes: bytes.length, sha256: hash(bytes) };
}

/** Qualify the exact dependency closure before importing either used module. */
export async function loadQualifiedQ4(q4Root, pins) {
  for (const [file, pin] of Object.entries(pins.q4)) {
    const bytes = await readFile(join(q4Root, file));
    assert.equal(bytes.length, pin.bytes, file);
    assert.equal(hash(bytes), pin.sha256, file);
  }
  function qualifiedUrl(file) {
    const url = pathToFileURL(join(q4Root, file));
    url.searchParams.set('sha256', pins.q4[file].sha256);
    return url.href;
  }
  const driver = await import(qualifiedUrl('qa/paste-special-20261210/browser.mjs'));
  const validator = await import(qualifiedUrl('scripts/writer-proefbuild.mjs'));
  assert.equal(typeof validator.verifyBuildReceipt, 'function');
  return { driver, verifyBuildReceipt: validator.verifyBuildReceipt };
}

export function qualify({ url, output, budget, allocation }, now = Date.now()) {
  assert.equal(allocation?.authorized, true, 'DISABLED: explicit parent allocation required');
  assert.equal(allocation.scope, SCOPE);
  const u = new URL(url);
  assert.equal(u.protocol, 'http:');
  assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname));
  assert.equal(u.search + u.hash + u.username + u.password, '');
  assert.ok(['/', '/office/'].includes(u.pathname));
  assert.equal(allocation.url, u.href);
  assert.equal(allocation.route, u.pathname);
  assert.equal(resolve(allocation.output), resolve(output));
  for (const key of ['source', 'tree']) assert.match(allocation[key] ?? '', /^[a-f0-9]{40}$/);
  for (const key of ['buildReceiptSha256', 'qaManifestSha256'])
    assert.match(allocation[key] ?? '', /^[a-f0-9]{64}$/);
  assert.equal(allocation.platform, process.platform);
  assert.equal(typeof budget?.check, 'function', 'Use the parent check, not a new job clock');
  assert.ok(Number.isFinite(budget.workDeadlineMs) && Number.isFinite(budget.cleanupDeadlineMs));
  assert.ok(now < budget.workDeadlineMs && budget.workDeadlineMs < budget.cleanupDeadlineMs);
  assert.ok(budget.cleanupDeadlineMs - now <= 600000, 'At most the existing 10-minute parent budget');
  assert.equal(Date.parse(allocation.stopAtUTC), budget.cleanupDeadlineMs);
  assert.ok(!budget.signal?.aborted);
  budget.check();
  return u;
}

export function commands448(driver, platform) {
  const keys = driver.platformCommands(platform);
  const mod = platform === 'darwin' ? 'Meta' : 'Control';
  return { ...keys, fill: `${mod}+Enter`, formatCells: `${mod}+1` };
}

/** Ordinary UI only. Initial en-US is the third source-pinned option; nl-NL is first. */
export async function changeWorkbookLocale(page, driver, keys, call, diagnostic) {
  await call(() => page.keyboard.press(keys.formatCells));
  const dialog = page.getByRole('dialog', { name: 'Format Cells › Number', exact: true });
  await call(() => dialog.waitFor({ state: 'visible' }));
  // The implicit label also contains all option text: qualify its source label, then its SELECT.
  const field = dialog.locator('label').filter({ hasText: 'Workbook locale' }).locator('select');
  assert.equal(await call(() => field.inputValue()), 'en-US');
  assert.deepEqual(await call(() => field.locator('option').evaluateAll(nodes => nodes.map(n => n.value))),
    ['nl-NL', 'en-GB', 'en-US', 'de-DE', 'fr-FR', 'es-ES', 'it-IT', 'pt-BR', 'zh-CN', 'lo-LA']);
  await call(() => driver.clickOnce(page, field));
  assert.equal(await call(() => field.evaluate(e => document.activeElement === e && document.hasFocus())), true);
  for (const command of ['ArrowUp', 'ArrowUp', 'Enter']) await call(() => page.keyboard.press(command));
  if (diagnostic) await diagnostic('after-three-keys');
  assert.equal(await call(() => field.inputValue()), 'nl-NL');
  const changes = await call(() => page.evaluate(() => window.__qa448.localeChanges));
  assert.ok(changes.length > 0);
  assert.ok(changes.every(e => e.trusted && e.focused && e.intended));
  assert.equal(changes.at(-1).value, 'nl-NL');
  // The dialog loads its preview kernel asynchronously. Wait read-only within the parent clock.
  await call(() => page.waitForFunction(() => {
    const dialogs = [...document.querySelectorAll('[role=dialog]')].filter(d =>
      d.querySelector('h2')?.textContent === 'Format Cells › Number');
    const buttons = dialogs.length === 1 ? dialogs[0].querySelectorAll('button[type=submit]') : [];
    return buttons.length === 1 && buttons[0].isConnected && !buttons[0].disabled;
  }));
  await call(() => driver.clickOnce(page, dialog.getByRole('button', { name: 'OK', exact: true })));
  await call(() => dialog.waitFor({ state: 'hidden' }));
  return changes;
}

/** Close first, reopen exactly the retained locale-only bytes, and reject reused contexts. */
export async function reopenLocaleOnly(previous, saved, close, openSaved) {
  await close();
  assert.equal(previous.row.closed, true);
  const bytes = await readFile(saved.file);
  assert.equal(hash(bytes), saved.sha256, 'Locale-only saved bytes changed before reopen');
  const next = await openSaved(bytes);
  assert.notEqual(next.ctx, previous.ctx, 'Locale-only file must reopen in a fresh context');
  assert.equal(next.row.inputSha256, saved.sha256);
  assert.ok(next.row.ordinal > previous.row.ordinal);
  return { previousOrdinal: previous.row.ordinal, ordinal: next.row.ordinal,
    inputSha256: next.row.inputSha256, closedBeforeReopen: true };
}

/** Every transport/helper call shares the original work deadline; no per-case reset. */
export async function bounded(action, deadline, check) {
  check();
  const left = deadline - Date.now();
  assert.ok(left > 0, 'Original deadline');
  let timer;
  try {
    return await Promise.race([Promise.resolve().then(() => {
      check(); assert.ok(Date.now() < deadline, 'Original deadline'); return action();
    }), new Promise((_, reject) => {
      timer = setTimeout(() => reject(Error('Original deadline')), left);
    })]);
  } finally { clearTimeout(timer); }
}

/** The actual download is persisted and journalled before any content assertion. */
export async function retainDownload(download, file, report, journal, checkContent) {
  await download.saveAs(file);
  const bytes = await readFile(file);
  const row = { file, bytes: bytes.length, sha256: hash(bytes) };
  report.outputs.push(row);
  await journal();
  row.oracle = await checkContent(bytes);
  await journal();
  assert.equal(row.oracle.pass, true, 'Actual saved XLSX differs; retained output/oracle are authoritative');
  return row;
}

function observe448() {
  window.__qa448 = { enters: [], localeChanges: [] };
  window.addEventListener('change', e => {
    if (e.target?.tagName !== 'SELECT') return;
    const intended = [...document.querySelectorAll('label')].filter(l =>
      l.textContent.includes('Workbook locale') && l.contains(e.target));
    if (intended.length === 1) window.__qa448.localeChanges.push({
      trusted: e.isTrusted, focused: document.activeElement === e.target,
      intended: e.target.closest('[role=dialog]')?.querySelector('h2')?.textContent === 'Format Cells › Number',
      value: e.target.value,
    });
  }, true);
  // Read-only observation before the app's window-capture shortcut handler.
  window.addEventListener('keydown', e => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) window.__qa448.enters.push({
      trusted: e.isTrusted, ctrl: e.ctrlKey, meta: e.metaKey, alt: e.altKey, shift: e.shiftKey,
      formula: e.target?.matches?.('[data-testid=xlsx-formula-input]') === true,
      focused: document.activeElement === e.target, input: e.target?.value,
    });
  }, true);
}

/** Mac-only passive observer, installed before app scripts. Never changes product events/state. */
export function observeLocaleDiagnostics() {
  const rows = [], errors = [], cap = 96;
  let dropped = 0, pending = 0, rememberedDialog, rememberedField, lastConnected;
  const text = (value, limit = 160) => String(value ?? '').slice(0, limit);
  const error = e => { if (errors.length < 8) errors.push(text(e?.message ?? e, 512)); };
  const describe = e => e ? { tag: e.tagName, connected: e.isConnected,
    focused: document.activeElement === e, value: e.tagName === 'SELECT' ? text(e.value, 32) : null } : null;
  function snapshot() {
    const dialogs = [...document.querySelectorAll('[role=dialog]')].filter(d =>
      d.querySelector('h2')?.textContent === 'Format Cells › Number');
    const fields = dialogs.flatMap(d => [...d.querySelectorAll('label')].filter(l =>
      l.textContent.includes('Workbook locale')).flatMap(l => [...l.querySelectorAll('select')]));
    if (dialogs.length === 1) rememberedDialog = dialogs[0];
    if (fields.length === 1) rememberedField = fields[0];
    return { at: performance.now(), url: text(location.href, 256), readyState: document.readyState,
      documentFocus: document.hasFocus(), dialogCount: dialogs.length, selectCount: fields.length,
      dialogConnected: rememberedDialog?.isConnected ?? null, select: describe(rememberedField),
      active: describe(document.activeElement), selectedTab: text(document.querySelector('.office-tab[aria-selected=true]')?.textContent),
      activePaneCount: document.querySelectorAll('.office-tabpaneel:not([hidden])').length };
  }
  function add(phase, meta) {
    if (rows.length >= cap) { dropped++; return false; }
    try { rows.push({ phase, ...meta, state: snapshot() }); return true; }
    catch (e) { error(e); return false; }
  }
  function event(e) {
    try {
      // Ignore unrelated typing before the ordinary dialog first appears.
      if (!rememberedDialog && ![...document.querySelectorAll('[role=dialog]')].some(d =>
        d.querySelector('h2')?.textContent === 'Format Cells › Number')) return;
      const meta = { type: e.type, trusted: e.isTrusted, key: text(e.key, 32), code: text(e.code, 32),
        ctrl: !!e.ctrlKey, meta: !!e.metaKey, alt: !!e.altKey, shift: !!e.shiftKey,
        inputType: text(e.inputType, 48), target: describe(e.target), defaultPrevented: e.defaultPrevented,
        eventPhase: e.eventPhase, dispatchEnded: e.eventPhase === 0 };
      if (add('capture', meta) && pending < cap) {
        pending++;
        queueMicrotask(() => {
          pending--;
          try { add('after-capture-microtask', { ...meta, eventPhase: e.eventPhase, dispatchEnded: e.eventPhase === 0,
            defaultPrevented: e.defaultPrevented, target: describe(e.target) }); } catch (e) { error(e); }
        });
      }
    } catch (e) { error(e); }
  }
  try {
    for (const type of ['keydown', 'keyup', 'change', 'input', 'submit', 'focusin', 'focusout', 'focus', 'blur'])
      window.addEventListener(type, event, { capture: true, passive: true });
    new MutationObserver(() => {
      try {
        if (rows.length >= cap) { dropped++; return; }
        const state = snapshot();
        if (state.dialogConnected !== lastConnected && state.dialogConnected !== null) {
          lastConnected = state.dialogConnected;
          add(state.dialogConnected ? 'dialog-observed' : 'dialog-removal', { type: 'mutation', trusted: null });
        }
      } catch (e) { error(e); }
    }).observe(document, { childList: true, subtree: true });
  } catch (e) { error(e); }
  window.__qa448Diagnostic = { read(includeDOM) {
    let current, dom;
    try {
      current = snapshot();
      if (includeDOM) dom = {
        dialogs: [...document.querySelectorAll('[role=dialog]')].slice(0, 2).map(d => text(d.outerHTML, 16384)),
        rememberedSelect: text(rememberedField?.outerHTML, 4096),
        activeElement: text(document.activeElement?.outerHTML, 2048),
        bodyTail: text(document.body?.outerHTML?.slice(-8192), 8192),
      };
    } catch (e) { error(e); }
    return { schema: 1, cap, dropped, pending, rows: rows.slice(), errors: errors.slice(), current, dom,
      q4: includeDOM ? { events: window.__pasteQA?.events?.slice(-96), calls: window.__pasteQA?.calls?.slice(0, 8) } : undefined };
  } };
}

/** Optional diagnostics have their own small cap inside the OLD work clock; never mask the main error. */
export async function retainLocaleDiagnostic(page, row, phase, budget, journal) {
  row.localeDiagnostics ??= [];
  if (row.localeDiagnostics.length >= 4) return;
  const receipt = { phase, status: 'UNAVAILABLE' };
  row.localeDiagnostics.push(receipt);
  const deadline = Math.min(budget.workDeadlineMs, Date.now() + 750);
  const check = () => {
    budget.check(); assert.ok(!budget.signal?.aborted && Date.now() < budget.workDeadlineMs);
  };
  try {
    receipt.observation = await bounded(() => page.evaluate(includeDOM =>
      window.__qa448Diagnostic?.read(includeDOM) ?? null, phase === 'failure'),
    deadline, check);
    receipt.status = receipt.observation && receipt.observation.errors.length === 0 ? 'RECORDED' : 'UNAVAILABLE';
  } catch (e) { receipt.error = String(e).slice(0, 512); }
  try { await bounded(journal, deadline, check); }
  catch (e) { receipt.status = 'UNAVAILABLE'; receipt.journalError = String(e).slice(0, 512); }
}

// The same read-only committed mirror contract used by Q4 navigate; never the name-box draft.
function committedSelection(addresses) {
  const panes = [...document.querySelectorAll('.office-tabpaneel:not([hidden])')];
  const grids = panes.length === 1 ? panes[0].querySelectorAll('[data-testid=xlsx-scroll]') : [];
  const g = grids[0], a = document.activeElement;
  const selected = g ? [...g.querySelectorAll('[data-oos-rastercel][aria-selected=true]')].map(e =>
    e.getAttribute('aria-colindextext') + e.getAttribute('aria-rowindextext')).sort() : [];
  return grids.length === 1 && (a === g || g.contains(a)) && document.hasFocus() &&
    window.__pasteQA.guardIntact() && JSON.stringify(selected) === JSON.stringify([...addresses].sort());
}

export async function runSpreadsheet448({ browser, url, fixture, output, budget, allocation }) {
  const location = qualify({ url, output, budget, allocation });
  await mkdir(output, { recursive: false });
  const report = { status: 'FAIL_OR_NOT_COMPLETED', source: allocation.source, tree: allocation.tree,
    route: location.pathname, productPin: '49c2b35559e1ea9d21d1bfa2cb0d54dfad34cc7d',
    contexts: [], outputs: [], egress: [], webSockets: [], cases: [],
    limits: ['Production browser only', 'No OS clipboard', 'No native platform claim'] };
  const journal = () => writeFile(join(output, 'report.json'), JSON.stringify(report, null, 2));
  await journal();
  const contexts = [];
  const pendingContexts = [];
  function check() {
    budget.check(); assert.ok(!budget.signal?.aborted && Date.now() < budget.workDeadlineMs);
    assert.deepEqual(report.egress, []); assert.deepEqual(report.webSockets, []);
    assert.equal(report.pageError, undefined);
  }
  const call = action => bounded(action, budget.workDeadlineMs, check);
  let failure, active;
  try {
    const manifestBytes = await readFile(join(HERE, 'files.json'));
    assert.equal(hash(manifestBytes), allocation.qaManifestSha256);
    for (const [file, digest] of Object.entries(JSON.parse(manifestBytes)))
      assert.equal(hash(await readFile(join(HERE, file))), digest, file);
    const pins = JSON.parse(await readFile(join(HERE, 'source-pins.json'), 'utf8'));
    const { driver, verifyBuildReceipt } = await call(() => loadQualifiedQ4(allocation.q4Root, pins));
    const keys = commands448(driver, process.platform); report.commands = keys;
    const buildOptions = { cwd: allocation.appRoot, outDir: allocation.dist,
      receiptPath: allocation.receipt, route: location.pathname };
    const build = await call(() => verifyBuildReceipt(buildOptions));
    assert.equal(build.source, allocation.source); assert.equal(build.tree, allocation.tree);
    assert.equal(hash(await readFile(resolve(allocation.appRoot, allocation.receipt))), allocation.buildReceiptSha256);
    report.productHashes = {};
    for (const [file, digest] of Object.entries(pins.product)) {
      const actual = await call(() => productGitHash(allocation.source, file, allocation.appRoot, budget.workDeadlineMs));
      report.productHashes[file] = actual;
      assert.equal(actual.sha256, digest, file);
    }
    const fixtures = JSON.parse(await readFile(join(HERE, 'fixture.json'), 'utf8'));
    const fixtureBytes = {};
    for (const region of ['en-US', 'nl-NL']) {
      fixtureBytes[region] = await readFile(join(fixture, fixtures[region].file));
      assert.equal(hash(fixtureBytes[region]), fixtures[region].sha256);
    }
    async function open(bytes, name) {
      check();
      const ctx = await call(() => {
        const creating = Promise.resolve(browser.newContext({ locale: 'en-US', serviceWorkers: 'block',
          acceptDownloads: true, viewport: { width: 1440, height: 1000 } }));
        pendingContexts.push(creating); return creating;
      });
      const row = { name, fresh: true, closed: false, inputSha256: hash(bytes), inputBytes: bytes.length,
        ordinal: contexts.length + 1 }; contexts.push({ ctx, row }); report.contexts.push(row);
      ctx.setDefaultTimeout(Math.max(1, Math.min(8000, budget.workDeadlineMs - Date.now())));
      await call(() => driver.blockWebSockets(ctx, report.webSockets));
      await call(() => ctx.addInitScript(driver.abortClipboard));
      await call(() => ctx.addInitScript(observe448));
      if (process.platform === 'darwin' && name === 'QA448-locale-only.xlsx')
        await call(() => ctx.addInitScript(observeLocaleDiagnostics));
      await call(() => ctx.route('**/*', route => {
        const target = route.request().url();
        if (target.startsWith(location.origin + '/')) return route.continue();
        report.egress.push(target); return route.abort('blockedbyclient');
      }));
      const page = await call(() => ctx.newPage());
      page.on('pageerror', e => { report.pageError = String(e); });
      await call(() => page.goto(url));
      row.actualPlatform = await call(() => page.evaluate(() => navigator.platform));
      assert.equal(/Mac|iPod|iPhone|iPad/.test(row.actualPlatform), process.platform === 'darwin');
      const opener = page.locator('.office-snelknop[aria-label="Open"]');
      await call(() => opener.waitFor({ state: 'visible' }));
      assert.equal(await call(() => opener.isEnabled()), true);
      const chooser = page.waitForEvent('filechooser'); chooser.catch(() => {});
      await call(() => driver.clickOnce(page, opener, true));
      await call(async () => (await chooser).setFiles({ name,
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: bytes }));
      await call(() => page.locator('.rekenblad-naamvak').waitFor({ state: 'visible' }));
      assert.equal(await call(() => page.locator('.office-tab[aria-selected=true]').textContent().then(t => t.includes(name))), true);
      active = { page, ctx, row }; await journal(); return active;
    }
    async function closeCurrent() {
      active.row.trace = await call(() => active.page.evaluate(() => ({
        events: window.__pasteQA.events, calls: window.__pasteQA.calls,
        guardIntact: window.__pasteQA.guardIntact(), enters: window.__qa448.enters,
        localeChanges: window.__qa448.localeChanges,
      })));
      assert.equal(active.row.trace.guardIntact, true); assert.deepEqual(active.row.trace.calls, []);
      await call(() => active.ctx.close()); active.row.closed = true; await journal();
    }
    const navigate = (address, cells) => call(() => driver.navigate(active.page, address, cells, check, keys));
    async function typeField(text, command) {
      const { page } = active;
      await call(() => driver.clickOnce(page, page.locator('[data-testid=xlsx-formula-input]')));
      await call(() => driver.pressCommand(page, 'selectAll', keys));
      await call(() => page.keyboard.type(text));
      assert.equal(await call(() => page.locator('[data-testid=xlsx-formula-input]').inputValue()), text);
      await call(() => page.keyboard.press(command));
    }
    let index = 0;
    async function save(region, stage, label = stage) {
      const { download, saveRoute } = await call(() => driver.downloadForSave(active.page, keys, check));
      const file = join(output, `${region}-${++index}-${label}.xlsx`);
      const row = await call(() => retainDownload(download, file, report, journal, async () => {
        const result = execFileSync(allocation.python, [join(HERE, 'oracle.py'),
          join(allocation.q4Root, 'qa/paste-special-20261210/oracle.py'), file,
          join(fixture, fixtures[region].file), region, stage],
          { encoding: 'utf8', timeout: Math.max(1, Math.min(5000, budget.workDeadlineMs - Date.now())) });
        return JSON.parse(result);
      }));
      row.saveRoute = saveRoute; await journal(); return row;
    }
    // Q4's existing focus/type/save/fresh-context preflight, using the same fixed sentinel/oracle.
    await open(fixtureBytes['en-US'], 'QA448-preflight.xlsx');
    await navigate('N1', ['N1']); await typeField('PASTE_PREFLIGHT', 'Enter');
    await navigate('N1', ['N1']);
    assert.equal(await call(() => active.page.locator('[data-testid=xlsx-formula-input]').inputValue()), 'PASTE_PREFLIGHT');
    const pre = await save('en-US', 'preflight'); await closeCurrent();
    await open(await readFile(pre.file), 'QA448-preflight.xlsx');
    await navigate('N1', ['N1']);
    assert.equal(await call(() => active.page.locator('[data-testid=xlsx-formula-input]').inputValue()), 'PASTE_PREFLIGHT');
    await save('en-US', 'preflight'); await closeCurrent(); report.preflight = true; await journal();
    async function fillAndHistory(region, row) {
      await navigate('A1:A2', ['A1', 'A2']); await typeField('1.234', keys.fill);
      row.enters = await call(() => active.page.evaluate(() => window.__qa448.enters));
      assert.deepEqual(row.enters, [{ trusted: true, ctrl: process.platform !== 'darwin',
        meta: process.platform === 'darwin', alt: false, shift: false, formula: true, focused: true, input: '1.234' }]);
      await call(() => active.page.waitForFunction(committedSelection, ['A1', 'A2']));
      await save(region, 'final');
      for (const [command, stage] of [['undo', 'baseline'], ['redo', 'final']]) {
        await navigate('A1:A2', ['A1', 'A2']);
        await call(() => driver.pressCommand(active.page, command, keys));
        row[command] = await save(region, stage);
      }
      await closeCurrent(); await open(await readFile(row.redo.file), `QA448-${region}.xlsx`);
      await navigate('C1', ['C1']);
      assert.equal(await call(() => active.page.locator('[data-testid=xlsx-formula-input]').inputValue()), '=$A$1+B1');
      await save(region, 'final'); await closeCurrent(); row.pass = true; await journal();
    }
    for (const region of ['en-US', 'nl-NL']) {
      const row = { kind: 'original-locale', region, pass: false }; report.cases.push(row);
      await open(fixtureBytes[region], `QA448-${region}.xlsx`);
      await fillAndHistory(region, row);
    }
    // Close the locale-only file before any further cell input; reopen its actual saved bytes.
    const continuation = { kind: 'locale-only-save-fresh-reopen-input', from: 'en-US', region: 'nl-NL', pass: false };
    report.cases.push(continuation);
    await open(fixtureBytes['en-US'], 'QA448-locale-only.xlsx');
    await navigate('A1:A2', ['A1', 'A2']);
    continuation.changes = await changeWorkbookLocale(active.page, driver, keys, call,
      process.platform === 'darwin' ? phase => retainLocaleDiagnostic(active.page, active.row, phase, budget, journal) : undefined);
    continuation.localeOnly = await save('nl-NL', 'baseline', 'locale-only');
    continuation.reopen = await reopenLocaleOnly(active, continuation.localeOnly, closeCurrent,
      bytes => open(bytes, 'QA448-locale-only.xlsx'));
    await journal();
    await fillAndHistory('nl-NL', continuation);
    assert.deepEqual(await call(() => verifyBuildReceipt(buildOptions)), build);
    for (const [file, digest] of Object.entries(JSON.parse(manifestBytes)))
      assert.equal(hash(await readFile(join(HERE, file))), digest, 'QA input changed: ' + file);
    for (const [file, pin] of Object.entries(pins.q4))
      assert.equal(hash(await readFile(join(allocation.q4Root, file))), pin.sha256, 'Q4 input changed: ' + file);
    for (const region of ['en-US', 'nl-NL'])
      assert.equal(hash(await readFile(join(fixture, fixtures[region].file))), fixtures[region].sha256);
    report.status = 'PASS_BOUNDED_BROWSER_448';
  } catch (error) {
    failure = error; report.error = String(error.stack || error);
    if (process.platform === 'darwin' && active?.row.name === 'QA448-locale-only.xlsx' && !active.row.closed)
      await retainLocaleDiagnostic(active.page, active.row, 'failure', budget, journal).catch(e => {
        report.diagnosticRetentionError = String(e).slice(0, 512);
      });
  } finally {
    const errors = [];
    // A timed-out newContext may still resolve. Account for it before claiming cleanup.
    for (const creating of pendingContexts) {
      try {
        const ctx = await bounded(() => creating, budget.cleanupDeadlineMs, () => {});
        if (!contexts.some(entry => entry.ctx === ctx)) {
          const row = { name: 'late-context-after-timeout', closed: false };
          contexts.push({ ctx, row }); report.contexts.push(row);
        }
      } catch (error) { errors.push('context creation unresolved/rejected: ' + String(error)); }
    }
    for (const { ctx, row } of contexts) if (!row.closed) {
      try { await bounded(() => ctx.close(), budget.cleanupDeadlineMs, () => {}); row.closed = true; }
      catch (error) { errors.push(String(error)); }
    }
    report.resourcesClosed = errors.length === 0 && contexts.every(({ row }) => row.closed);
    report.cleanupErrors = errors;
    if (!report.resourcesClosed) report.status = 'FAIL_CLEANUP';
    report.finishedAtUTC = new Date().toISOString(); await journal();
  }
  if (failure) throw failure;
  assert.equal(report.resourcesClosed, true);
  return report;
}
