import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createRoundDirectories } from './run-browser-round.mjs';

test('fresh dual checkout with no control .local creates both output parents, refusing reuse', async () => {
  const parent = await fs.mkdtemp(path.join(os.tmpdir(), 'oos-dual-output-'));
  const app = path.join(parent, 'app'), control = path.join(parent, 'control');
  await fs.mkdir(app); await fs.mkdir(control);
  const dirs = await createRoundDirectories(app, control);
  assert.equal(dirs.presentationBase, path.join(control, '.local/fix-round-browser'));
  assert((await fs.stat(dirs.presentationBase)).isDirectory());
  assert((await fs.stat(path.join(dirs.base, 'requests'))).isDirectory());
  const proof = path.join(dirs.base, 'retained.json'); await fs.writeFile(proof, 'original');
  await assert.rejects(createRoundDirectories(app, control), { code: 'EEXIST' });
  assert.equal(await fs.readFile(proof, 'utf8'), 'original');
  // Only this test's resolved mkdtemp tree is removed, with its exact prefix checked.
  assert.equal(path.dirname(parent), path.resolve(os.tmpdir())); assert(path.basename(parent).startsWith('oos-dual-output-'));
  await fs.rm(parent, { recursive: true });
});

test('one checkout retains one fresh output directory and refuses relative roots', async () => {
  const parent = await fs.mkdtemp(path.join(os.tmpdir(), 'oos-single-output-'));
  const dirs = await createRoundDirectories(parent, parent);
  assert.equal(dirs.base, dirs.presentationBase);
  await assert.rejects(createRoundDirectories('.', parent));
  assert.equal(path.dirname(parent), path.resolve(os.tmpdir())); assert(path.basename(parent).startsWith('oos-single-output-'));
  await fs.rm(parent, { recursive: true });
});
