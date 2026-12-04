const fs = require('node:fs');
const cp = require('node:child_process');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const path = require('node:path');
const repo = path.resolve('work/oos-integratie-2026-11-16-9635');
const out = path.resolve('.local/integration-resume-20261204');
const git = (...args) => cp.execFileSync('git', args, {cwd: repo});
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const refs = {
  integration: '8affd5aae2a19bcb4e584bc20c97ed8f28e5c331',
  main: '25ab02b9cd386c62b81e61abd2f25c44d403aefe',
  tested: '36fc502dd61045626b98f22cfc6bb30a0da55dec',
  released: '460c5dd9fb22db337cbfcb00f49d68a88cb253d1'
};
const trees = Object.fromEntries(Object.entries(refs).map(([k,v]) => [k, git('rev-parse', `${v}^{tree}`).toString().trim()]));
assert.equal(trees.integration, trees.main);
assert.equal(trees.integration, trees.tested);
const run = JSON.parse(fs.readFileSync(path.join(out, 'current-tree-ci-run.json'), 'utf8').replace(/^\uFEFF/, ''));
const jobs = JSON.parse(fs.readFileSync(path.join(out, 'current-tree-ci-jobs.json'), 'utf8').replace(/^\uFEFF/, ''));
assert.equal(run.id, 47273667615);
assert.equal(run.head_sha, refs.tested);
assert.equal(run.run_attempt, 1);
assert.equal(run.conclusion, 'success');
const platformJobs = jobs.jobs.filter(j => /^desktop \(/.test(j.name));
assert.equal(platformJobs.length, 3);
for (const j of platformJobs) assert.equal(j.conclusion, 'success');
const report = JSON.parse(fs.readFileSync(path.join(out, 'native-linux-current-tree/unpacked/native-linux-basis/report.json'), 'utf8'));
assert.equal(report.sourceCommit, refs.tested);
assert.equal(report.harnessCommit, refs.tested);
assert.equal(report.sourceTree, trees.tested);
assert.equal(report.harnessSha256, sha(git('show', `${refs.tested}:scripts/proef-native-linux-basis.mjs`)));
assert.equal(report.status, 'passed');
const batch = JSON.parse(fs.readFileSync(path.join(out, 'native-linux-current-tree/unpacked/native-editorbatch/resultaat.json'), 'utf8'));
assert.equal(batch.programmaSha256, report.executableSha256);
assert.equal(batch.geslaagd, true);
assert.equal(batch.pptx.length, 3);
assert(batch.pptx.every(s => s === '6995def2651cac0c2dfdfe0f61f96629605bb54339e13c45129dec5a80d572ae'));
const sourcePaths = ['src/OfficeStudio.tsx', 'src/opslag.ts', 'src/editors.tsx', 'src/werkbestand.ts', 'scripts/proef-native-linux-basis.mjs', 'scripts/proef-native-editorbatch.py', '.github/workflows/desktop.yml', 'src-tauri/tauri.conf.json'];
const files = sourcePaths.map(p => ({path:p, currentSha256:sha(git('show',`${refs.main}:${p}`)), releaseSha256:sha(git('show',`${refs.released}:${p}`))}));
const result = {
  schemaVersion: 1, recordedUTC: new Date().toISOString(), refs, trees,
  equivalentCurrentTrees: true, sourceFiles: files,
  currentCI: {run: run.id, attempt:1, jobs:platformJobs.map(j=>({id:j.id,name:j.name,conclusion:j.conclusion}))},
  linuxEvidence: {artifact:15815790006, zipSha256:'77796637cbd86e9cda248fced5b8bd95f56fa60d81749d4f5a6ece2edf43a0cb', writerSourceAndHarnessMatch:true, installedExecutable:report.executableSha256, basicWriter:report.checks, batchReported:batch},
  limits: ['No new native test was run by this audit.', 'Current CI used an unsigned CI package; release49.6 is a separate source/package baseline.', 'PPTX output bytes are not retained in the artifact; script assertions and reported hashes do not constitute a separate output-XML audit.', 'Three observed passing title cases and injected error recovery do not establish the intermittent #403 trigger or a fix.', 'Whole-tree identity permits source-test reuse; it does not turn build-only Windows/macOS results into native functional acceptance.']
};
fs.writeFileSync(path.join(out,'current-tree-qualification.json'),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({equivalentTrees:true,sourceBoundNativeWriter:true,batchReportedPass:true,platformJobs:platformJobs.length,sha256:sha(Buffer.from(JSON.stringify(result,null,2)+'\n'))}));
