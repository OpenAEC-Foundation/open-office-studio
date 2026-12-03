const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'docs/tests/integration-intake-20261130/source-intake.json'), 'utf8'));
function git(args) {
  const p = cp.spawnSync('git', ['-C', root, ...args], {maxBuffer: 8*1024*1024});
  assert.equal(p.status, 0, p.stderr.toString()); return p.stdout.toString();
}
const index = new Set(git(['ls-files','-s','-z']).split('\0'));
for (const f of manifest.files) assert(index.has(`${f.mode} ${f.blobId} 0\t${f.path}`), `Changed retained source: ${f.path}`);
const imported = new Set(manifest.files.map(f=>f.path));
const originalAttributes = git(['show',`${manifest.applicationPin}:.gitattributes`]).replace(/\r\n/g,'\n');
const currentAttributes = git(['show',':.gitattributes']).replace(/\r\n/g,'\n');
assert.equal(currentAttributes,originalAttributes+'# Historische, letterlijk behouden upstream-patches: contextwitruimte is bewijs.\n'+'docs/tests/issue381-20261124/retained/*.patch* -whitespace\n');
const allowedNew = p => p.startsWith('docs/tests/integration-intake-20261130/') || p.startsWith('qa/integration-intake-20261130/');
const changes = git(['diff','--cached','--name-status',manifest.applicationPin]).trim().split('\n').filter(Boolean);
for (const line of changes) {
  const [status,p] = line.split('\t');
  if(p === '.gitattributes') { assert.equal(status, 'M'); continue; }
  assert.equal(status, 'A', `Unexpected application change: ${line}`);
  assert(imported.has(p) || allowedNew(p), `Outside intake: ${p}`);
}
assert.equal(manifest.files.length,848);
assert.equal(manifest.sources.length,43);
console.log(JSON.stringify({passed:true, importedFiles:848, sources:43, applicationPin:manifest.applicationPin, applicationChanged:false, changedPaths:changes.length}));
