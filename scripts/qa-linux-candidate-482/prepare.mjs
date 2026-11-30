/** Offline preparation inspection only. No install, download, driver or dispatch. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
const plan = JSON.parse(await readFile(new URL('./plan.json', import.meta.url)));
if(plan.candidateLabel==='C3-pending'){
 assert.equal(plan.ready,false);assert.equal(plan.application,null);assert.equal(plan.producer,null);assert.equal(plan.allocation,null);assert.equal(plan.tableCaretProbe.enabled,false);
 assert.equal(process.argv.slice(2).join(' '),'--inspect','BLOCKED: C3 source/package/allocation not available');
 console.log(JSON.stringify({status:'prepared-disabled-pending-C3',source:null,package:null,allocation:null,tableAdapter:'review-required',nativeResult:'NOTRUN; historical C2 not borrowed'},null,2));process.exit(0);
}
assert.equal(plan.candidateLabel,'C3');
assert.equal(plan.application.commit, '9a9bdbab5692ea444030a2e8e5ba7a9be7e58280');
assert.equal(plan.application.tree, '10d9689f84d53f30118a1a5f06a8dd086a5d9854');
assert.equal(plan.application.version, '2026.48.2');
assert.equal(plan.producer.run,46420878522);assert.equal(plan.producer.job,141855423259);assert.equal(plan.producer.attempt,1);
assert.equal(plan.ready, false);
assert.equal(typeof plan.executionImplemented, 'boolean');
assert(plan.allocation===null||plan.allocation.approved===false,'No active allocation in disabled inspection');
assert.equal(execFileSync('git', ['rev-parse', `${plan.application.commit}^{tree}`], {encoding:'utf8'}).trim(), plan.application.tree);
for (const input of plan.sourceInputs) {
  const bytes = execFileSync('git', ['show', `${plan.application.commit}:${input.path}`]);
  assert.equal(bytes.length, input.bytes);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), input.sha256);
  assert.equal(createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex'), input.gitBlob);
}
assert.equal(plan.sourceInputs.length,14);
for(const pin of [...plan.runtimePolicy.sources,...plan.tableCaretProbe.uiSourceInputs])assert(plan.sourceInputs.some(v=>v.path===pin.path&&v.sha256===pin.sha256),'All actual candidate helper/UI pins independently checked');
if (process.argv.slice(2).join(' ') !== '--inspect') {
  throw new Error('BLOCKED: preparation-only harness; no reviewed activation, exact package binding or root host allocation. No native action performed.');
}
console.log(JSON.stringify({status:'prepared-disabled', source:plan.application, verifiedGitInputs:plan.sourceInputs.length, executionImplemented:plan.executionImplemented, ready:false, packageBindingPresent:Boolean(plan.producer.artifactId && plan.producer.packageSha256 && plan.producer.canonicalReportSha256), allocationPresent:Boolean(plan.allocation?.approved), nativeResult:'NOT RUN BY THIS INSPECTION'}, null, 2));
