import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { APP, TREE, CASE_IDS, validateSource, requireFutureBinding } from './contract.mjs';
import { parseCLI, validateRunRequest } from './entry.mjs';
import { expectedNext } from './browser-cases.mjs';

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
