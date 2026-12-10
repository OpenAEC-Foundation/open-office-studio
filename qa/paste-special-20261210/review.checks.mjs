import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import { cli, gate, within, platformCommands, pressCommand, blockWebSockets, abortClipboard, point as actualProbe, requirePoint, requireSelection, clickOnce, navigate } from './browser.mjs';

const at = Date.parse('2026-12-10T10:00:00Z');
const options = { run: true, appRoot: '/repo', request: '/repo/.local/request.json', output: '/repo/.local/output',
  route: '/office/', stopAtUTC: '2026-12-10T14:35:00Z' };
const request = { authorized: true, scope: 'browser-internal-copy-paste-special-only', source: 'a'.repeat(40),
  tree: 'b'.repeat(40), buildReceiptSha256: 'c'.repeat(64), output: options.output, route: options.route,
  stopAtUTC: options.stopAtUTC, maxDurationMs: 600000 };
test('default CLI is disabled and explicit complete interface required', () => {
  assert.throws(() => cli([]), /DISABLED/);
  assert.throws(() => cli(['--run']));
  assert.throws(() => cli(['--run', '--route', '/', '--route', '/']));
  assert.throws(() => gate({ ...options, run: false }, request, at));
  assert.throws(() => gate(options, { ...request, authorized: false }, at));
});
test('normal and hosted gates pass only pinned source/route/output and bounded clock', () => {
  gate(options, request, at);
  gate({ ...options, route: '/' }, { ...request, route: '/' }, at);
  for (const mutate of [r => r.source = 'short', r => r.route = '/', r => r.tree = null,
    r => r.maxDurationMs = 999999, r => r.output = '/elsewhere', r => r.stopAtUTC = 'bad',
    r => r.buildReceiptSha256 = '']) {
    const r = structuredClone(request); mutate(r); assert.throws(() => gate(options, r, at));
  }
  assert.throws(() => gate({ ...options, output: '/outside' }, { ...request, output: '/outside' }, at));
  assert.throws(() => gate(options, request, Date.parse('2026-12-10T14:26:00Z')));
  assert.throws(() => gate(options, { ...request, stopAtUTC: '2026-12-10T10:01:00Z' }, at));
});
test('actual abort-only guard never invokes original clipboard or supplies content', async () => {
  let original = 0; const listeners = {};
  const c = { DOMException, navigator: { clipboard: { read: () => { original++; }, write: () => { original++; } } },
    document: { execCommand: () => { original++; return true; }, addEventListener(k, fn) { (listeners[k] ??= []).push(fn); } }, window: {},
    localStorage: { setItem() {} }, Object, Promise };
  vm.runInNewContext('(' + abortClipboard.toString() + ')()', c);
  for (const key of ['read', 'readText', 'write', 'writeText'])
    await assert.rejects(c.navigator.clipboard[key](), /system clipboard/);
  for (const key of ['copy', 'cut', 'paste']) assert.throws(() => c.document.execCommand(key), /system clipboard/);
  assert.equal(original, 0); assert.equal(c.window.__pasteQA.guardIntact(), true);
  assert.equal(c.window.__pasteQA.calls.length, 7);
  for (const type of ['copy', 'cut', 'paste']) {
    let prevented = false; for (const fn of listeners[type]) fn({ preventDefault() { prevented = true; } });
    assert.equal(prevented, true);
  }
  assert.throws(() => Object.defineProperty(c.navigator, 'clipboard', { value: {} }));
});
const point = { unique: true, connected: true, visible: true, enabled: true, writable: true,
  topmost: true, ownPane: true, rect: [1, 2, 30, 20], x: 16, y: 12 };
test('actual point qualifier rejects every missing focus/pointer precondition', () => {
  requirePoint(point);
  for (const key of ['unique', 'connected', 'visible', 'enabled', 'writable', 'topmost', 'ownPane'])
    assert.throws(() => requirePoint({ ...point, [key]: false }));
  assert.throws(() => requirePoint({ ...point, rect: [1, 2, 0, 20] }));
});
test('actual passive DOM probe rejects hidden, disabled, wrong-pane and occluded elements', () => {
  for (const bad of [null, 'hidden', 'disabled', 'pane', 'overlay']) {
    const el = { getBoundingClientRect: () => ({ x: 5, y: 5, width: 20, height: 20 }),
      isConnected: true, disabled: bad === 'disabled', readOnly: false, contains: x => x === el };
    const c = { el, document: { querySelectorAll: () => bad === 'pane' ? [] : [{ querySelector: () => ({}) }],
      elementFromPoint: () => bad === 'overlay' ? {} : el }, innerWidth: 100, innerHeight: 100,
      getComputedStyle: () => ({ visibility: bad === 'hidden' ? 'hidden' : 'visible', display: 'block', opacity: '1' }) };
    const result = vm.runInNewContext('(' + actualProbe.toString() + ')(el,false)', c);
    if (bad) assert.throws(() => requirePoint(result)); else requirePoint(result);
  }
});
test('committed mirror selection cannot be replaced by a correct name-box draft', () => {
  const s = { ownGrid: true, focusedGrid: true, documentFocus: true, guardIntact: true, selected: ['E5'] };
  requireSelection(s, ['E5']);
  assert.throws(() => requireSelection({ ...s, selected: ['A1'], nameBoxDraft: 'E5' }, ['E5']));
  assert.throws(() => requireSelection({ ...s, selected: ['E5', 'F5'] }, ['E5']));
  for (const key of ['ownGrid', 'focusedGrid', 'documentFocus', 'guardIntact'])
    assert.throws(() => requireSelection({ ...s, [key]: false }, ['E5']));
});
function transport({ obstructed = false, delivered = true, moving = false } = {}) {
  const events = []; let probes = 0, reads = 0;
  const locator = { count: async () => 1, evaluate: async () => {
    if (++probes === 1) return { ...point, topmost: !obstructed };
    if (probes === 2) return { ...point, rect: moving ? [2, 2, 30, 20] : point.rect };
    return undefined;
  } };
  const page = { locator: () => locator, waitForTimeout: async () => {},
    mouse: { click: async () => events.push('pointer') },
    keyboard: { press: async k => events.push(k), type: async t => events.push(t) },
    evaluate: async (_, arg) => {
      if (arg?.n !== undefined) return delivered;
      if (++reads === 1) return 0;
      return { ownGrid: true, focusedGrid: true, documentFocus: true, guardIntact: true,
        selected: reads < 3 ? ['A1'] : ['E5'] };
    } };
  return { page, locator, events };
}
test('occlusion or unstable bounds stops before physical input', async () => {
  for (const args of [{ obstructed: true }, { moving: true }]) {
    const x = transport(args); await assert.rejects(clickOnce(x.page, x.locator));
    assert.deepEqual(x.events, []);
  }
});
test('lost/untrusted/wrong-target pointer receipt stops navigation without keys or retry', async () => {
  const x = transport({ delivered: false });
  await assert.rejects(navigate(x.page, 'E5', ['E5'], () => {}));
  assert.deepEqual(x.events, ['pointer']);
});
test('one explicit navigation followed by passive polling never repeats keys/clicks', async () => {
  for (const [platform, expected] of [['linux', 'Control+a'], ['win32', 'Control+a'], ['darwin', 'Meta+a']]) {
    const x = transport(); await navigate(x.page, 'E5', ['E5'], () => {}, platformCommands(platform));
    assert.deepEqual(x.events, ['pointer', expected, 'E5', 'Enter']);
  }
});
test('aborted work is refused before input', async () => {
  const x = transport();
  await assert.rejects(navigate(x.page, 'E5', ['E5'], () => { throw Error('aborted'); }));
  assert.deepEqual(x.events, []);
});
test('cleanup uses its original absolute reserve, never a reset work timeout', async () => {
  assert.equal(await within(Promise.resolve('closed'), Date.now() + 1000), 'closed');
  await assert.rejects(within(Promise.resolve('too late'), Date.now() - 1), /Original cleanup/);
  await assert.rejects(within(new Promise(() => {}), Date.now() + 10), /Original cleanup/);
});
test('actual command dispatch sends the source-qualified modifier with unchanged AltV and Redo keys', async () => {
  for (const [platform, mod] of [['linux', 'Control'], ['win32', 'Control'], ['darwin', 'Meta']]) {
    const sent = [], keys = platformCommands(platform);
    const page = { keyboard: { press: async s => sent.push(s) } };
    for (const command of ['selectAll', 'copy', 'save', 'undo', 'redo', 'pasteSpecial'])
      await pressCommand(page, command, keys);
    assert.deepEqual(sent, ['a', 'c', 's', 'z', 'y', 'Alt+v'].map(k => mod + '+' + k));
    await assert.rejects(pressCommand(page, 'unqualified', keys)); assert.equal(sent.length, 6);
    assert.equal(Object.isFrozen(keys), true);
  }
  assert.throws(() => platformCommands('unknown'));
});
test('actual WS guard closes every socket without connecting, before any page load', async () => {
  const attempts = [], order = []; let handler, connected = 0;
  const context = { routeWebSocket: async (pattern, h) => {
    assert.ok(pattern.test('ws://127.0.0.1/socket') && pattern.test('wss://remote.invalid/socket'));
    order.push('installed'); handler = h;
  } };
  await blockWebSockets(context, attempts); order.push('ready-for-page');
  for (const url of ['ws://127.0.0.1/socket', 'wss://remote.invalid/socket']) {
    await handler({ url: () => url, connectToServer: () => { connected++; },
      close: async options => { assert.equal(options.code, 1008); order.push('closed'); } });
  }
  assert.deepEqual(order, ['installed', 'ready-for-page', 'closed', 'closed']);
  assert.equal(connected, 0); assert.deepEqual(attempts.map(x => x.closed), [true, true]);
});
test('missing WS API or registration failure stops, while close failure stays in the attempt ledger', async () => {
  await assert.rejects(blockWebSockets({}, []), /interception required/);
  await assert.rejects(blockWebSockets({ routeWebSocket: async () => { throw Error('registration failed'); } }, []), /registration failed/);
  const attempts = []; let handler;
  await blockWebSockets({ routeWebSocket: async (_, h) => { handler = h; } }, attempts);
  await handler({ url: () => 'wss://blocked.invalid', close: async () => { throw Error('close failed'); },
    connectToServer: () => assert.fail('Must never connect') });
  assert.equal(attempts.length, 1); assert.equal(attempts[0].closed, false);
  assert.match(attempts[0].error, /close failed/);
});
