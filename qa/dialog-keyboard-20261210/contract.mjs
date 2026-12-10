import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const APP = 'ba7df995831e25f3cce9d7881062e13718dbddc3';
export const TREE = 'a7c901fc4462c70667e40012f157b606eccea3c0';
export const CASE_IDS = ['docx', 'xlsx', 'pptx'].flatMap(ext => [`${ext}-save-as`, `${ext}-help`]);
export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
export const errorEvidence = error => ({
  string: String(error), name: error instanceof Error ? error.name : null,
  message: error instanceof Error ? error.message : null,
  stack: error instanceof Error && typeof error.stack === 'string' ? error.stack : null,
});
export const git = (...args) => execFileSync('git', ['-c', `safe.directory=${ROOT}`, ...args], { cwd: ROOT });

export function validateSource(contract, readGit = path => git('show', `${APP}:${path}`)) {
  assert.equal(contract.appCommit, APP);
  assert.equal(contract.appTree, TREE);
  assert.equal(contract.version, '2026.50.1');
  assert.deepEqual(contract.cases, CASE_IDS);
  assert(contract.files.length >= 12);
  const names = new Set();
  for (const file of contract.files) {
    assert(!names.has(file.path), 'Duplicate source binding');
    names.add(file.path);
    assert(/^(src\/|public\/templates\/)/.test(file.path) && !file.path.includes('..'));
    const bytes = readGit(file.path);
    assert.equal(bytes.length, file.bytes, file.path);
    assert.equal(sha256(bytes), file.sha256, file.path);
  }
  return true;
}

export function requireFutureBinding(request) {
  assert.equal(request.enabled, false, 'This preparation entry has no execution authority');
  assert.equal(request.appCommit, APP);
  assert.equal(request.appTree, TREE);
  assert.equal(request.productionFrontend, null, 'Root must supply and review the combined production frontend separately');
  assert.equal(request.allowBrowser, false);
  assert.equal(request.allowBuild, false);
  assert.equal(request.allowNative, false);
  assert.equal(request.allowMain, false);
  assert.equal(request.allowPublish, false);
  return { status: 'DISABLED', browser: 'NOTRUN', native: 'NOTRUN' };
}

export function qualifyCurrentHead(contract, readGit = git) {
  const head = readGit('rev-parse', 'HEAD').toString().trim();
  const tree = readGit('rev-parse', `${head}^{tree}`).toString().trim();
  assert.match(head, /^[a-f0-9]{40}$/);
  assert.match(tree, /^[a-f0-9]{40}$/);
  validateSource(contract, path => readGit('show', `${head}:${path}`));
  // HEAD compatibility alone cannot hide staged/unstaged edits to a relevant file.
  assert.equal(readGit('diff', '--name-only', head, '--', ...contract.files.map(f => f.path)).toString().trim(), '', 'Relevant dialog/fixture working bytes changed');
  return { compatibleHead: head, compatibleTree: tree };
}

export async function inspectPreparation() {
  const contract = JSON.parse(await readFile(new URL('./source-contract.json', import.meta.url)));
  const request = JSON.parse(await readFile(new URL('./request.disabled.json', import.meta.url)));
  assert.equal(git('rev-parse', `${APP}^{tree}`).toString().trim(), TREE);
  validateSource(contract);
  const current = qualifyCurrentHead(contract);
  return { ...requireFutureBinding(request), appCommit: APP, appTree: TREE, ...current, sourceFiles: contract.files.length };
}
