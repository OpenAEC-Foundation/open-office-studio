import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile, writeFile, mkdir, mkdtemp, rm, realpath } from 'node:fs/promises';
import { spawnSync, execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP, TREE, CASE_IDS, validateSource, requireFutureBinding, errorEvidence, qualifyCurrentHead, git } from './contract.mjs';
import { parseCLI, validateRunRequest } from './entry.mjs';
import { expectedNext, installNetworkBoundary } from './browser-cases.mjs';

const contract = JSON.parse(await readFile(new URL('./source-contract.json', import.meta.url)));
const disabled = JSON.parse(await readFile(new URL('./request.disabled.json', import.meta.url)));
test('canonical production source, focus logic, real openers, locale and three templates are pinned', () => {
  assert.equal(validateSource(contract), true);
  assert.deepEqual(contract.cases, CASE_IDS);
});
test('entry defaults to disabled and needs no browser/server/dependencies', () => {
  const child = spawnSync(process.execPath, [fileURLToPath(new URL('./entry.mjs', import.meta.url))], { encoding: 'utf8' });
  assert.equal(child.status, 0, child.stderr);
  assert.equal(JSON.parse(child.stdout).status, 'DISABLED');
  assert.deepEqual(parseCLI([]), { run: false });
});
test('changed canonical source bytes, duplicate path, app/tree/case drift are rejected', () => {
  assert.throws(() => validateSource(contract, () => Buffer.from('tampered')));
  for (const [field, value] of [['appCommit', '0'.repeat(40)], ['appTree', '0'.repeat(40)], ['cases', ['docx-help']]]) {
    assert.throws(() => validateSource({ ...contract, [field]: value }));
  }
  assert.throws(() => validateSource({ ...contract, files: [...contract.files, contract.files[0]] }));
});
test('held request never becomes execution authority through an enabled flag', () => {
  assert.equal(requireFutureBinding(disabled).status, 'DISABLED');
  for (const key of ['enabled', 'allowBrowser', 'allowBuild', 'allowNative', 'allowMain', 'allowPublish']) {
    assert.throws(() => requireFutureBinding({ ...disabled, [key]: true }));
  }
  assert.throws(() => requireFutureBinding({ ...disabled, productionFrontend: {} }));
});
const sample = { run: true, appRoot: '/qa/app', dist: '/qa/app/.local/dist', receipt: '/qa/app/.local/build.json', route: '/office/', output: '/qa/out', stopAtUTC: '2026-12-10T14:35:00Z', request: '/qa/live.json' };
const args = ['--run', ...Object.entries(sample).filter(([k]) => k !== 'run').flatMap(([k, v]) => [`--${k}`, v])];
test('explicit CLI supports both production routes and absolute paths', () => {
  assert.deepEqual(parseCLI(args), sample);
  assert.equal(parseCLI(args.map(x => x === '/office/' ? '/' : x)).route, '/');
});
test('CLI refuses implicit execution, unknown/duplicate/missing fields, unsupported route and non-UTC stop', () => {
  for (const changed of [args.slice(1), [...args, '--route', '/'], [...args, '--unknown', 'x'], args.slice(0, -2), args.map(x => x === '/office/' ? '/fake/' : x), args.map(x => x === sample.stopAtUTC ? '2026-12-10T15:35:00+01:00' : x)]) {
    assert.throws(() => parseCLI(changed));
  }
});
const approved = { ...sample, enabled: true, allowBrowser: true, allowBuild: false, allowNative: false, allowMain: false, allowPublish: false, appCommit: APP, appTree: TREE, qaCommit: 'b'.repeat(40), receiptSha256: 'a'.repeat(64), maxDurationMs: 480000 };
const now = Date.parse('2026-12-10T14:30:00Z');
test('runtime budget clips to absolute stop without resetting the clock', () => {
  assert.equal(validateRunRequest(approved, sample, now), 300000);
  assert.equal(validateRunRequest(approved, sample, now + 60000), 240000);
});
test('request denies stale/expired, disabled, oversized duration, inconsistent route/path/hash and elevated rights', () => {
  assert.throws(() => validateRunRequest(approved, sample, now + 300000));
  for (const [key, value] of [['enabled', false], ['allowBrowser', false], ['allowBuild', true], ['allowNative', true], ['allowMain', true], ['allowPublish', true], ['maxDurationMs', 480001], ['maxDurationMs', NaN], ['receiptSha256', 'bad'], ['appCommit', 'bad'], ['appTree', 'bad'], ['qaCommit', 'bad'], ['route', '/'], ['dist', '/elsewhere'], ['output', '/elsewhere']]) {
    assert.throws(() => validateRunRequest({ ...approved, [key]: value }, sample, now), key);
  }
});
test('full forward and reverse ring wrap at exact original control, invalid starting focus never passes', () => {
  assert.equal(expectedNext(3, 1, 3, false), 1);
  assert.equal(expectedNext(3, 1, 1, true), 0);
  assert.equal(expectedNext(3, 0, 1, true), 2);
  assert.equal(expectedNext(3, 1, 3, true), 1);
  assert.throws(() => expectedNext(3, -1, 1, false));
  assert.throws(() => expectedNext(0, 0, 1, false));
  assert.throws(() => expectedNext(121, 0, 1, false));
});
test('runtime validator enforces exact 15:45 CET hard stop, independently of CLI parsing', () => {
  const atLimit = { ...sample, stopAtUTC: '2026-12-10T14:45:00Z' };
  assert.equal(validateRunRequest({ ...approved, stopAtUTC: atLimit.stopAtUTC }, atLimit, now), 480000);
  for (const stopAtUTC of ['2026-12-10T14:45:00.001Z', '2026-12-10T15:00:00Z', '2026-12-11T09:00:00Z', '2026-12-10T15:35:00+01:00', 'invalid']) {
    assert.throws(() => validateRunRequest({ ...approved, stopAtUTC }, { ...sample, stopAtUTC }, now));
  }
});
test('network boundary registers WS first and closes every WS attempt without server connection', async () => {
  const ledger = { http: [], websocket: [] }, registered = [], handlers = {};
  const context = {
    async routeWebSocket(pattern, handler) { registered.push(['ws', pattern]); handlers.ws = handler; },
    async route(pattern, handler) { registered.push(['http', pattern]); handlers.http = handler; },
  };
  await installNetworkBoundary(context, 'http://127.0.0.1:1234', ledger);
  assert.deepEqual(registered, [['ws', '**/*'], ['http', '**/*']]);
  for (const url of ['ws://127.0.0.1:1234/socket', 'wss://remote.invalid/socket']) {
    let closed = 0;
    await handlers.ws({ url: () => url, close: async () => closed++, connectToServer: () => assert.fail('No upstream WS connection allowed') });
    assert.equal(closed, 1);
  }
  assert.equal(ledger.websocket.length, 2);
  assert(ledger.websocket.every(r => r.action === 'close-without-connectToServer' && Number.isFinite(Date.parse(r.atUTC))));
  for (const [url, expected] of [['http://127.0.0.1:1234/office/', 'continue'], ['https://remote.invalid/update', 'abort']]) {
    let actual;
    await handlers.http({ request: () => ({ url: () => url, method: () => 'GET' }), continue: () => { actual = 'continue'; }, abort: () => { actual = 'abort'; } });
    assert.equal(actual, expected);
    assert.equal(ledger.http.at(-1).action, expected);
    assert.equal(ledger.http.at(-1).url, url);
  }
});
test('missing WS routing support fails before registering HTTP or loading a page', async () => {
  await assert.rejects(installNetworkBoundary({ route: () => assert.fail('Must stop first') }, 'http://127.0.0.1:1234', { http: [], websocket: [] }));
});
test('original error identity, message and exact stack survive serializable evidence', () => {
  const original = new TypeError('Original driver boundary');
  const detail = JSON.parse(JSON.stringify(errorEvidence(original)));
  assert.equal(detail.string, String(original));
  assert.equal(detail.name, original.name);
  assert.equal(detail.message, original.message);
  assert.equal(detail.stack, original.stack);
  assert.deepEqual(errorEvidence('not-an-Error'), { string: 'not-an-Error', name: null, message: null, stack: null });
});
test('real Git history: unrelated combined delta stays DISABLED; all 18 relevant mutations fail', async () => {
  const temporary = await mkdtemp(join(tmpdir(), 'dialog-keyboard-history-'));
  const readGit = (...args) => execFileSync('git', ['-c', `safe.directory=${temporary}`, '-c', 'user.name=Dialog QA synthetic', '-c', 'user.email=synthetic@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'core.autocrlf=false', ...args], { cwd: temporary, stdio: ['ignore', 'pipe', 'pipe'] });
  try {
    readGit('init');
    for (const file of contract.files) {
      const path = join(temporary, file.path);
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, git('show', `${APP}:${file.path}`));
    }
    readGit('add', '.'); readGit('commit', '-m', 'Synthetic canonical dialog fixture history');
    const baseline = qualifyCurrentHead(contract, readGit);
    await writeFile(join(temporary, 'src/unrelated-combined-qa-fixture.ts'), '// Synthetic unrelated product delta, not real product code.\n');
    readGit('add', '.'); readGit('commit', '-m', 'Synthetic authorized unrelated combined change');
    const combined = qualifyCurrentHead(contract, readGit);
    assert.notEqual(combined.compatibleHead, baseline.compatibleHead);
    assert.notEqual(combined.compatibleTree, baseline.compatibleTree);
    assert.equal(requireFutureBinding(disabled).status, 'DISABLED');
    for (const file of contract.files) {
      const path = join(temporary, file.path), original = await readFile(path);
      await writeFile(path, Buffer.concat([original, Buffer.from('\nRELEVANT_SYNTHETIC_MUTATION\n')]));
      assert.throws(() => qualifyCurrentHead(contract, readGit), undefined, `Unstaged ${file.path}`);
      readGit('add', file.path);
      assert.throws(() => qualifyCurrentHead(contract, readGit), undefined, `Staged ${file.path}`);
      readGit('commit', '-m', `Synthetic relevant mutation ${file.path}`);
      assert.throws(() => qualifyCurrentHead(contract, readGit), undefined, `Committed ${file.path}`);
      await writeFile(path, original); readGit('add', file.path); readGit('commit', '-m', `Restore synthetic canonical ${file.path}`);
    }
    assert(qualifyCurrentHead(contract, readGit).compatibleHead);
  } finally {
    // Verify the exact owned mkdtemp directory before recursive removal on Windows.
    const resolved = await realpath(temporary), parent = await realpath(tmpdir());
    assert.equal(dirname(resolved), parent);
    assert(basename(resolved).startsWith('dialog-keyboard-history-'));
    await rm(resolved, { recursive: true, force: true });
  }
});
