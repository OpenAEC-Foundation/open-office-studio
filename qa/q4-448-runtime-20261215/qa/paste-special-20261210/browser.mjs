/** Disabled production-browser QA. No imports/builds/GUI until an approved plan passes. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve, relative, isAbsolute, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { verifyBuildReceipt } from '../../scripts/writer-proefbuild.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
export const sha = b => createHash('sha256').update(b).digest('hex');
export async function within(promise, deadline) {
  let timer;
  try {
    const remaining = deadline - Date.now(); assert.ok(remaining > 0, 'Original cleanup deadline');
    return await Promise.race([promise, new Promise((_, reject) => {
      timer = setTimeout(() => reject(Error('Original cleanup deadline')), remaining);
    })]);
  } finally { clearTimeout(timer); }
}
const modes = ['values', 'formulas', 'formats', 'transpose'];
const labels = { values: 'Values', formulas: 'Formulas', formats: 'Formats', transpose: 'All' };
export function platformCommands(platform = process.platform) {
  assert.ok(['darwin', 'linux', 'win32'].includes(platform), 'Unqualified keyboard platform');
  const mod = platform === 'darwin' ? 'Meta' : 'Control';
  return Object.freeze({ selectAll: `${mod}+a`, copy: `${mod}+c`, save: `${mod}+s`,
    undo: `${mod}+z`, redo: `${mod}+y`, pasteSpecial: `${mod}+Alt+v` });
}
export async function pressCommand(page, command, keys) {
  assert.ok(Object.hasOwn(keys, command), 'Unknown keyboard command');
  await page.keyboard.press(keys[command]);
}
export async function downloadForSave(page, keys, check, submit = clickOnce) {
  check();
  // Both observations must be armed before the one actual save command.
  const pending = page.waitForEvent('download', { timeout: 8000 });
  pending.catch(() => {});
  const dialog = page.getByRole('dialog', { name: 'Save as', exact: true });
  const action = Promise.race([
    pending.then(() => 'direct-download'),
    dialog.waitFor({ timeout: 8000 }).then(() => 'save-as'),
  ]);
  action.catch(() => {});
  await pressCommand(page, 'save', keys);
  const saveRoute = await action;
  check();
  if (saveRoute === 'save-as')
    await submit(page, dialog.getByRole('button', { name: 'Save', exact: true }));
  const download = await pending;
  check();
  assert.match(download.suggestedFilename(), /\.xlsx$/i);
  return { download, saveRoute };
}
export async function blockWebSockets(context, attempts) {
  assert.equal(typeof context.routeWebSocket, 'function', 'WebSocket interception required before page creation');
  await context.routeWebSocket(/.*/, async socket => {
    const row = { url: socket.url(), closed: false }; attempts.push(row);
    // Deliberately never call connectToServer, including for loopback sockets.
    try { await socket.close({ code: 1008, reason: 'QA: WebSocket transport denied' }); row.closed = true; }
    catch (error) { row.error = String(error); }
  });
}
export function gate(options, request, now = Date.now()) {
  assert.equal(options.run, true, 'DISABLED: explicit --run and integration request required');
  assert.equal(request.authorized, true);
  assert.equal(request.scope, 'browser-internal-copy-paste-special-only');
  assert.match(request.source ?? '', /^[a-f0-9]{40}$/);
  assert.match(request.tree ?? '', /^[a-f0-9]{40}$/);
  assert.match(request.buildReceiptSha256 ?? '', /^[a-f0-9]{64}$/);
  assert.equal(request.route, options.route);
  assert.ok(['/', '/office/'].includes(options.route));
  assert.equal(request.stopAtUTC, options.stopAtUTC);
  assert.equal(resolve(request.output), resolve(options.output));
  assert.equal(request.maxDurationMs, 600000);
  assert.ok(now < Date.parse('2026-12-10T14:25:00Z'));
  assert.ok(now + request.maxDurationMs <= Math.min(Date.parse(options.stopAtUTC), Date.parse('2026-12-10T14:35:00Z')));
  for (const key of ['output', 'request']) {
    const r = relative(resolve(options.appRoot), resolve(options[key]));
    assert.ok(r.startsWith('.local' + sep) && !isAbsolute(r) && !r.split(sep).includes('..'), key);
  }
}

/** Abort-only transport: never reads/writes an OS clipboard or supplies substitute content. */
export function abortClipboard() {
  const record = { version: 'paste-qa-abort-only-v1', calls: [], events: [] };
  const blocked = method => function () {
    record.calls.push(method);
    throw new DOMException('QA: system clipboard transport is prohibited', 'NotAllowedError');
  };
  const clipboard = Object.freeze(Object.fromEntries(
    ['read', 'readText', 'write', 'writeText'].map(k => [k, async function () {
      return blocked('clipboard.' + k)();
    }])));
  Object.defineProperty(navigator, 'clipboard', { configurable: false, get: () => clipboard });
  const original = document.execCommand.bind(document);
  const exec = function (command, ...args) {
    if (/^(copy|cut|paste)$/i.test(command)) return blocked('execCommand.' + command)();
    return original(command, ...args);
  };
  Object.defineProperty(document, 'execCommand', { configurable: false, writable: false, value: exec });
  Object.defineProperty(window, '__pasteQA', { value: record, configurable: false });
  record.guardIntact = () => navigator.clipboard === clipboard && document.execCommand === exec;
  for (const type of ['copy', 'cut', 'paste']) document.addEventListener(type, e => {
    record.calls.push('event.' + type); e.preventDefault();
  }, true);
  for (const type of ['pointerdown', 'click', 'keydown', 'keyup', 'input'])
    document.addEventListener(type, e => { if (type === 'pointerdown') record.pointer = {
      target: e.target, x: e.clientX, y: e.clientY, trusted: e.isTrusted };
      record.events.push({ type, trusted: e.isTrusted, x: e.clientX, y: e.clientY,
      tag: e.target?.tagName, key: e.key, ctrl: e.ctrlKey, meta: e.metaKey, shift: e.shiftKey, alt: e.altKey,
      field: e.target?.matches?.('.rekenblad-naamvak') ? 'name' :
        e.target?.matches?.('[data-testid=xlsx-formula-input]') ? 'formula' : null }); }, true);
  localStorage.setItem('openaec-office-instellingen', JSON.stringify({ taal: 'en', thema: 'light',
    updates: { automatisch: false }, spelling: { controleren: false, autocorrectie: false } }));
}

/** Pure qualification is shared by actual browser calls and negative controls. */
export function requirePoint(p) {
  assert.ok(p.unique && p.connected && p.visible && p.enabled && p.writable && p.topmost && p.ownPane);
  assert.ok(p.rect.every(Number.isFinite) && p.rect[2] > 0 && p.rect[3] > 0);
  return p;
}
export function requireSelection(s, addresses) {
  assert.ok(s.ownGrid && s.focusedGrid && s.documentFocus && s.guardIntact);
  assert.deepEqual([...s.selected].sort(), [...addresses].sort(), 'Committed mirror selection, never name-box draft');
}
export function point(el, start) {
  const r = el.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
  const style = getComputedStyle(el), pane = document.querySelectorAll('.office-tabpaneel:not([hidden])');
  const top = document.elementFromPoint(x, y);
  return { unique: true, connected: el.isConnected, enabled: !el.disabled,
    writable: !el.readOnly, visible: r.width > 0 && r.height > 0 && style.visibility !== 'hidden' &&
      style.display !== 'none' && Number(style.opacity) > 0 && x > 0 && y > 0 && x < innerWidth && y < innerHeight,
    topmost: top === el || el.contains(top), ownPane: start
      ? el.matches('.office-snelknop[aria-label="Open"]') && !document.querySelector('.office-rekenblad-host')
      : pane.length === 1 && !!pane[0].querySelector('.office-rekenblad-host'),
    rect: [r.x, r.y, r.width, r.height], x, y };
}
export async function clickOnce(page, locator, start = false) {
  assert.equal(await locator.count(), 1, 'No ambiguous target/fallback');
  const a = requirePoint(await locator.evaluate(point, start));
  await page.waitForTimeout(100);
  const b = requirePoint(await locator.evaluate(point, start));
  assert.deepEqual(b.rect, a.rect, 'Stable bounds before one physical pointer action');
  const previous = await page.evaluate(() => window.__pasteQA.events.length);
  await locator.evaluate(el => { window.__pasteQA.expectedPointerTarget = el; });
  await page.mouse.click(b.x, b.y);
  assert.equal(await page.evaluate(({ n, x, y }) => {
    const q = window.__pasteQA, el = q.expectedPointerTarget;
    const field = el.matches('input:not([type=button]):not([type=submit]),textarea');
    return (!field || document.activeElement === el) &&
      q.events.slice(n).some(e => e.type === 'pointerdown' && e.trusted) &&
      q.pointer.trusted && (q.pointer.target === el || el.contains(q.pointer.target)) &&
      Math.abs(q.pointer.x - x) <= 1 && Math.abs(q.pointer.y - y) <= 1;
  }, { n: previous, x: b.x, y: b.y }), true,
    'Trusted pointer and actual target focus required; no retry');
}
async function selection(page) {
  return page.evaluate(() => {
    const panes = [...document.querySelectorAll('.office-tabpaneel:not([hidden])')];
    const grids = panes.length === 1 ? panes[0].querySelectorAll('[data-testid=xlsx-scroll]') : [];
    const g = grids[0], a = document.activeElement;
    return { ownGrid: grids.length === 1, focusedGrid: !!g && (a === g || g.contains(a)),
      documentFocus: document.hasFocus(), guardIntact: window.__pasteQA.guardIntact(),
      selected: g ? [...g.querySelectorAll('[data-oos-rastercel][aria-selected=true]')].map(e =>
        e.getAttribute('aria-colindextext') + e.getAttribute('aria-rowindextext')) : [] };
  });
}
async function poll(check, read, accept) {
  const deadline = Date.now() + 10000;
  while (true) {
    check(); assert.ok(Date.now() < deadline, 'Passive verification deadline'); const value = await read();
    if (accept(value)) return value;
    await new Promise(r => setTimeout(r, 80));
  }
}
export async function navigate(page, address, selected, check, keys = platformCommands()) {
  check(); const name = page.locator('.rekenblad-naamvak');
  await clickOnce(page, name);
  await pressCommand(page, 'selectAll', keys); await page.keyboard.type(address);
  await page.keyboard.press('Enter');
  await poll(check, () => selection(page), s => {
    if (!s.ownGrid || !s.guardIntact) throw Error('Context/guard changed');
    return s.focusedGrid && JSON.stringify([...s.selected].sort()) === JSON.stringify([...selected].sort());
  });
  requireSelection(await selection(page), selected);
}

export async function run(options, request) {
  const started = Date.now(); gate(options, request, started);
  const keys = platformCommands();
  const buildOptions = { cwd: options.appRoot, outDir: options.dist, receiptPath: options.receipt, route: options.route };
  const build = await verifyBuildReceipt(buildOptions);
  assert.equal(build.source, request.source); assert.equal(build.tree, request.tree);
  assert.equal(sha(await readFile(resolve(options.appRoot, options.receipt))), request.buildReceiptSha256);
  for (const pin of JSON.parse(await readFile(join(HERE, 'source-pins.json'), 'utf8')))
    assert.equal(sha(execFileSync('git', ['show', `${build.source}:${pin.path}`], { cwd: options.appRoot })), pin.sha256, pin.path);
  const assets = new Map();
  for (const [path, hash] of Object.entries(build.files)) {
    const b = await readFile(resolve(options.appRoot, options.dist, path));
    assert.equal(sha(b), hash); assets.set('/' + path, b);
  }
  assert.ok(assets.has('/index.html'));
  const out = resolve(options.output); await mkdir(out, { recursive: false });
  const python = (...args) => JSON.parse(execFileSync(options.python, [join(HERE, 'oracle.py'), ...args], { encoding: 'utf8', timeout: 10000 }));
  const fixture = join(out, 'source.xlsx');
  const original = await readFile(join(HERE, 'source.xlsx')); await writeFile(fixture, original);
  const fixturePin = JSON.parse(await readFile(join(HERE, 'fixture.json'), 'utf8'));
  assert.equal(sha(original), fixturePin.sha256);
  const report = { status: 'FAIL_OR_NOT_COMPLETED', source: build.source, tree: build.tree, route: options.route,
    buildReceiptSha256: request.buildReceiptSha256, fixtureSha256: sha(original), preflight: null,
    keyboardPlatform: process.platform, commands: keys,
    cases: [], contexts: [], egress: [], webSockets: [], limits: ['Browser only', 'Abort-only OS clipboard; internal fallback', 'Not all #20 AC'] };
  let browser, server, stop;
  const workEnd = Math.min(started + request.maxDurationMs, Date.parse(options.stopAtUTC)) - 60000;
  function check() {
    assert.ok(Date.now() < workEnd, 'Original global work deadline');
    assert.deepEqual(report.webSockets, [], 'Unexpected WebSocket attempt');
  }
  try {
    check();
    const mime = { '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.json': 'application/json' };
    server = createServer((req, res) => {
      const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      const local = options.route === '/' ? path : path.startsWith('/office/') ? path.slice(7) : null;
      const bytes = assets.get(local === '/' ? '/index.html' : local);
      if (!bytes) { res.writeHead(404); res.end(); return; }
      const ext = /\.[^.]+$/.exec(local)?.[0];
      res.writeHead(200, { 'Content-Type': local === '/' ? 'text/html' : mime[ext] ?? 'application/octet-stream' }); res.end(bytes);
    });
    await new Promise((r, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', r); });
    const origin = `http://127.0.0.1:${server.address().port}`;
    const require = createRequire(resolve(options.appRoot, 'package.json'));
    const pw = await import(pathToFileURL(require.resolve('playwright')).href);
    const chromium = pw.chromium ?? pw.default.chromium;
    const executable = chromium.executablePath();
    report.browserExecutableSha256 = sha(await readFile(executable));
    check(); browser = await chromium.launch({ headless: true }); report.browserVersion = browser.version();
    stop = setTimeout(() => browser.close().catch(() => {}), Math.max(1, workEnd - Date.now()));
    async function open(bytes, name) {
      check(); const ctx = await browser.newContext({ locale: 'en-US', serviceWorkers: 'block', acceptDownloads: true, viewport: { width: 1440, height: 1000 } });
      await blockWebSockets(ctx, report.webSockets);
      await ctx.addInitScript(abortClipboard);
      await ctx.route('**/*', route => {
        const u = route.request().url();
        if (u.startsWith(origin + '/')) return route.continue();
        report.egress.push(u); return route.abort('blockedbyclient');
      });
      const page = await ctx.newPage(); page.setDefaultTimeout(8000);
      page.on('pageerror', e => { report.error = String(e); });
      await page.goto(origin + options.route);
      const actualPlatform = await page.evaluate(() => navigator.platform);
      assert.equal(/Mac|iPod|iPhone|iPad/.test(actualPlatform), process.platform === 'darwin', 'Browser Mod policy must match chosen keyboard modifier');
      const opener = page.locator('.office-snelknop[aria-label="Open"]');
      await opener.waitFor({ state: 'visible' });
      await poll(check, () => opener.isEnabled(), Boolean);
      const chooser = page.waitForEvent('filechooser');
      await clickOnce(page, opener, true);
      await (await chooser).setFiles({ name, mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: bytes });
      await page.locator('.rekenblad-naamvak').waitFor({ state: 'visible' });
      assert.equal(await page.locator('.office-tab[aria-selected=true]').textContent().then(t => t.includes(name)), true);
      report.contexts.push({ name, fresh: true, actualPlatform });
      return { ctx, page };
    }
    let saveIndex = 0;
    async function save(page, mode, stage) {
      const { download, saveRoute } = await downloadForSave(page, keys, check);
      const file = join(out, `${mode}-${++saveIndex}-${stage}.xlsx`);
      await download.saveAs(file); check();
      const oracle = python('check', file, mode, stage === 'reimport' ? 'final' : stage);
      return { file, saveRoute, ...oracle };
    }
    async function close(ctx, page) {
      const r = await page.evaluate(() => ({ calls: window.__pasteQA.calls, guardIntact: window.__pasteQA.guardIntact(), events: window.__pasteQA.events }));
      assert.equal(r.guardIntact, true); report.contexts.at(-1).receipt = r;
      await ctx.close(); report.contexts.at(-1).closed = true;
    }
    let active = await open(original, 'Preflight.xlsx');
    await navigate(active.page, 'N1', ['N1'], check, keys);
    await clickOnce(active.page, active.page.locator('[data-testid=xlsx-formula-input]'));
    await pressCommand(active.page, 'selectAll', keys); await active.page.keyboard.type('PASTE_PREFLIGHT');
    await active.page.keyboard.press('Enter');
    await navigate(active.page, 'N1', ['N1'], check, keys);
    assert.equal(await active.page.locator('[data-testid=xlsx-formula-input]').inputValue(), 'PASTE_PREFLIGHT');
    const pre = await save(active.page, 'preflight', 'final'); await close(active.ctx, active.page);
    active = await open(await readFile(pre.file), 'Preflight.xlsx');
    await navigate(active.page, 'N1', ['N1'], check, keys);
    assert.equal(await active.page.locator('[data-testid=xlsx-formula-input]').inputValue(), 'PASTE_PREFLIGHT');
    await close(active.ctx, active.page); report.preflight = pre;
    for (const mode of modes) {
      check(); active = await open(original, `Paste-${mode}.xlsx`);
      const { page, ctx } = active, r = { mode, outputs: [] }; report.cases.push(r);
      await navigate(page, 'A1:C2', ['A1', 'B1', 'C1', 'A2', 'B2', 'C2'], check, keys);
      await pressCommand(page, 'copy', keys);
      await poll(check, () => page.evaluate(() => window.__pasteQA.calls.includes('execCommand.copy')), Boolean);
      await navigate(page, 'E5', ['E5'], check, keys); await pressCommand(page, 'pasteSpecial', keys);
      const dialog = page.getByRole('dialog', { name: 'Paste Special', exact: true });
      await dialog.waitFor();
      assert.ok(await dialog.getByText('From this program: with formulas and formatting.', { exact: true }).isVisible());
      await clickOnce(page, dialog.getByRole('radio', { name: labels[mode], exact: true }));
      if (mode === 'transpose') await clickOnce(page, dialog.getByRole('checkbox', { name: 'Transpose', exact: true }));
      assert.equal(await dialog.getByRole('radio', { name: 'None', exact: true }).isChecked(), true);
      await clickOnce(page, dialog.getByRole('button', { name: 'OK', exact: true }));
      await dialog.waitFor({ state: 'hidden' });
      r.outputs.push(await save(page, mode, 'final'));
      const history = mode === 'transpose' ? [ ['undo', 'styles-only'], ['undo', 'baseline'],
        ['redo', 'styles-only'], ['redo', 'final'] ] : [['undo', 'baseline'], ['redo', 'final']];
      for (let i = 0; i < history.length; i++) {
        const [command, stage] = history[i]; await navigate(page, 'E5', ['E5'], check, keys);
        await pressCommand(page, command, keys); const saved = await save(page, mode, stage);
        await writeFile(join(out, `${mode}-history-${i}.xlsx`), await readFile(saved.file));
        r.outputs.push({ command, key: keys[command], ...saved });
      }
      const final = r.outputs.at(-1).file, bytes = await readFile(final); await close(ctx, page);
      active = await open(bytes, `Paste-${mode}.xlsx`);
      const address = mode === 'transpose' ? 'E7' : 'G5';
      await navigate(active.page, address, [address], check, keys);
      const expectedInput = mode === 'values' ? '5' : mode === 'formulas' ? '=$A$1+F5' : mode === 'formats' ? '=E5+F5' : '=$A$1+D7';
      assert.equal(await active.page.locator('[data-testid=xlsx-formula-input]').inputValue(), expectedInput);
      r.outputs.push(await save(active.page, mode, 'reimport')); await close(active.ctx, active.page); r.pass = true;
    }
    assert.deepEqual(report.egress, []); assert.deepEqual(report.webSockets, []); assert.equal(report.error, undefined);
    assert.equal(sha(await readFile(fixture)), sha(original));
    assert.deepEqual(await verifyBuildReceipt(buildOptions), build);
    report.status = 'PASS_BOUNDED_BROWSER_INTERNAL_FALLBACK';
  } catch (e) { report.error = String(e.stack || e); throw e;
  } finally {
    clearTimeout(stop);
    const cleanup = [];
    const cleanupEnd = Math.min(started + request.maxDurationMs, Date.parse(options.stopAtUTC));
    try { if (browser) await within(browser.close(), cleanupEnd); } catch (e) { cleanup.push('browser: ' + e); }
    try { if (server) { server.closeAllConnections(); await within(new Promise((r, reject) => server.close(e => e ? reject(e) : r())), cleanupEnd); } }
    catch (e) { cleanup.push('server: ' + e); }
    report.finishedAt = new Date().toISOString();
    report.resourcesClosed = cleanup.length === 0 && !browser?.isConnected() && !server?.listening;
    report.cleanupErrors = cleanup;
    if (!report.resourcesClosed) report.status = 'FAIL_CLEANUP';
    await writeFile(join(out, 'report.json'), JSON.stringify(report, null, 2));
    assert.equal(report.resourcesClosed, true, 'Own resources did not close');
  }
  return report;
}

export function cli(args) {
  const o = { run: false };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--run') { o.run = true; continue; }
    assert.ok(/^--(?:appRoot|dist|receipt|route|output|stopAtUTC|request|python)$/.test(args[i]));
    const key = args[i].slice(2); assert.equal(o[key], undefined, 'Duplicate option');
    o[key] = args[++i]; assert.ok(o[key] && !o[key].startsWith('--'));
  }
  assert.equal(o.run, true, 'DISABLED: no run without explicit --run');
  for (const key of ['appRoot', 'dist', 'receipt', 'route', 'output', 'stopAtUTC', 'request', 'python']) assert.ok(o[key], key);
  return o;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const options = cli(process.argv.slice(2));
  await run(options, JSON.parse(await readFile(options.request, 'utf8')));
}
