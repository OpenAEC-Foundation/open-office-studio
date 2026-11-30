// Read-only Git/evidence audit. This script never starts an app or browser.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

const current = '55f303a170221ff518917cf0129149d9de842b42';
const idleSource = '794ac2fc803d5e537331e16e843cfca544e3c527';
const p5 = 'b696ab86bd1c128729a079b68c0082e6df3d36a5';
const git = (...args) => execFileSync('git', args, { maxBuffer: 40 * 1024 * 1024 });
const blob = (commit, path) => git('show', `${commit}:${path}`);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const text = (commit, path) => blob(commit, path).toString('utf8');
const relevant = [
  'src/lint/tekst-opdrachten.tsx', 'src/editors.tsx', 'src/status/statusinfo.ts',
  'src/status/Statusbalk.tsx', 'src/lettertypen/document.ts', 'src/lettertypen/catalogus.ts',
  'src/lint/tekst.tsx', 'src/host.ts', 'package.json', 'pnpm-lock.yaml',
  'vendor/tekstengine/docx_edit_bg.wasm', 'vendor/tekstengine/docx_layout_bg.wasm',
  'scripts/app-performance.config.ts', 'public/templates/nieuw.docx',
];
const comparison = relevant.map(path => {
  const hashes = Object.fromEntries([p5, idleSource, current].map(pin => [pin, sha(blob(pin, path))]));
  return { path, hashes, p5EqualsIdle: hashes[p5] === hashes[idleSource], idleEqualsCurrent: hashes[idleSource] === hashes[current] };
});
const slice = (pin, path, begin, end) => {
  const source = text(pin, path);
  const first = source.indexOf(begin); assert(first >= 0, begin);
  const last = end === null ? source.length : source.indexOf(end, first); assert(last >= first, end);
  return source.slice(first, last);
};
const segments = [
  { name: 'Entire TekstStatus component', path: 'src/lint/tekst-opdrachten.tsx', begin: 'export function TekstStatus(', end: null },
  { name: 'Writer status-bar branch', path: 'src/status/Statusbalk.tsx', begin: '  if (info.soort === "tekst"', end: '\n  // Taal en spelfouten' },
];
const component = slice(idleSource, segments[0].path, segments[0].begin, segments[0].end);
assert(component.includes('const ref = api();') && component.includes('}, 500);'));
const currentWriter = slice(current, segments[1].path, segments[1].begin, segments[1].end);
// The preceding version ends directly with spreadsheet handling instead of the new comment.
const oldStatus = text(idleSource, segments[1].path);
const oldWriter = oldStatus.slice(oldStatus.indexOf(segments[1].begin), oldStatus.indexOf('  if (info.soort === "rekenblad"'));
assert.equal(oldWriter.trimEnd(), currentWriter.trimEnd());
const counterPath = [
  { name: segments[0].name, path: segments[0].path, idleSha256: sha(component), currentSha256: sha(slice(current, segments[0].path, segments[0].begin, null)) },
  { name: segments[1].name, path: segments[1].path, idleSha256: sha(oldWriter.trimEnd()), currentSha256: sha(currentWriter.trimEnd()) },
];
for (const item of counterPath) { item.equal = item.idleSha256 === item.currentSha256; assert(item.equal); }
for (const pin of [idleSource, current]) assert(text(pin, 'src/editors.tsx').includes('tekst: () => docx.current'));
const oldPackage = JSON.parse(text(idleSource, 'package.json'));
const currentPackage = JSON.parse(text(current, 'package.json'));
assert.deepEqual(currentPackage.dependencies, oldPackage.dependencies);
assert.deepEqual(currentPackage.devDependencies, oldPackage.devDependencies);
for (const path of ['pnpm-lock.yaml', 'vendor/tekstengine/docx_edit_bg.wasm', 'vendor/tekstengine/docx_layout_bg.wasm', 'src/status/statusinfo.ts']) {
  assert(comparison.find(row => row.path === path).idleEqualsCurrent, path);
}
const proofs = [
  { commit: '37ec6d04bbf9c21442a5c555605f5c132c3954cb', folder: 'docs/tests/issue366-20261124' },
  { commit: '46e2bc066012a0988c734cdcf4d3381a1a4452a7', folder: 'docs/tests/issue366-idle-20261124' },
];
const retainedEvidence = proofs.map(({ commit, folder }) => {
  const proofBytes = blob(commit, `${folder}/proof.json`);
  const proof = JSON.parse(proofBytes);
  const files = Array.isArray(proof.retained) ? proof.retained : Object.entries(proof.retained).map(([name, info]) => ({ name, ...info }));
  const checked = files.map(info => {
    const data = blob(commit, `${folder}/retained/${info.name}`);
    assert.equal(data.length, info.bytes, info.name); assert.equal(sha(data), info.sha256, info.name);
    let uncompressedSha256;
    if (info.name.endsWith('.gz')) {
      const raw = gunzipSync(data); JSON.parse(raw);
      uncompressedSha256 = sha(raw);
      if (info.uncompressedSha256) assert.equal(uncompressedSha256, info.uncompressedSha256);
      if (info.uncompressedBytes) assert.equal(raw.length, info.uncompressedBytes);
      if (info.name === 'report.json.gz' && proof.rawReport) {
        assert.equal(uncompressedSha256, proof.rawReport.sha256);
        assert.equal(raw.length, proof.rawReport.bytes);
      }
    }
    return { name: info.name, bytes: data.length, sha256: sha(data), ...(uncompressedSha256 ? { uncompressedSha256 } : {}) };
  });
  if (proof.sourceAnalysisSha256) assert.equal(sha(blob(commit, `${folder}/source-analysis.json`)), proof.sourceAnalysisSha256);
  return { commit, folder, proofSha256: sha(proofBytes), retainedCount: checked.length, checked, result: 'Original Git bytes match proof hashes; historical NOT REPRODUCED only' };
});
const report = {
  issue: 366, scope: 'Read-only source comparison and immutable evidence verification; no functional rerun or product fix',
  currentSource: current, currentTree: git('rev-parse', `${current}^{tree}`).toString().trim(), version: currentPackage.version,
  idleSource, p5, comparison, counterPath, dependencyVersionsAndLockUnchanged: true, retainedEvidence,
  status: 'OPEN_USER_REPRO_INPUT_MISSING', currentRuntimeAcceptance: false,
  decision: 'Do not repeat the unchanged synthetic six-minute case or add speculative polling. Obtain the original fixture and sequence first.',
  relevantSurroundingChanges: [
    'Font discovery has a 5s wait limit and CSS font load a 10s limit (#370); no historical font/pagination result transfers to arbitrary current native documents.',
    'Optional host co-editing adds waiting/replica/read-only paths. No-host useSamen starts alone; no collaboration failure is established.',
    'Writer uses its own Navigator and disables engine outline; viewport/panel geometry is a possible environment difference, not a demonstrated cause.',
    'Statusbalk refactors spreadsheet/presentation branches; exact Writer branch and complete TekstStatus remain unchanged.',
  ],
  requiredUserInput: [
    'Original starting document or an accessible absolute local path; a sanitized copy must retain sections, page settings, fonts, styles and layout-bearing objects. If no file survives: exact creation steps and formatting.',
    'Starting page count and exact number of doubling rounds. Confirm selection/copy scope, end-of-document navigation, Enter/paragraph separator before paste, paste mode, and whether each round copies the newly doubled document.',
    'How the expected 15 pages was determined (actual visible last page, print preview or another independent source), plus when 10 of 10 was recorded and any Undo/Redo/reopen effect.',
    'To match native-only conditions: installed executable/version, Writer/Suite, zoom/view/Navigator state and relevant font availability. These are secondary to file and sequence.',
  ],
  nextReproCriteria: [
    'Freeze source/package/fixture hashes and independent expected content before any mutation; first prove actual focus, clipboard, save and normal close/new-process reopen on the selected platform.',
    'Run the exact sequence beyond ten pages. Observe counter, passive engine/layout/partial state and ref identity separately for at least120s after each paste, without input/forced layout during idle.',
    'Record an independent final page-layout witness; getTotalPages is documented as possibly provisional and its own page array is not a second pagination engine.',
    'Keep user-reported, observed, source-inferred and independently reproduced results separate. Verify exact content/Undo/Redo/save/normal-exit/new-process reopen independently of status text.',
    'Only after a causal fix, coordinate Windows/Linux/macOS and actual supported browser route on one exact pin; unavailable controls stay explicitly open.',
  ],
  cleanup: 'Only finite Git, hash, gzip/JSON and source reads performed. No app/browser/server/CI/native host or capture/Computer Use session started; no shared process touched.',
};
const out = 'docs/tests/issue366-followup-20261130'; mkdirSync(out, { recursive: true });
writeFileSync(`${out}/source-reuse-audit.json`, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ current, counterPathEqual: true, retainedFilesVerified: retainedEvidence.reduce((n, p) => n + p.retainedCount, 0), status: report.status }));
