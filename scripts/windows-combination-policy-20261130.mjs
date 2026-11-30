import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
export const CANDIDATE='7d34e682694dd5c9f4afaf525abd1627863e9883';
export const TREE='5a2a8a1008183a8c88ad7f7fcdbfba9fd211f064';
export function validateCombinationRequest(r,{runtime=false,manifestFile}={}){
  assert.equal(r.executionApproved,true);assert.equal(r.executeNative,true);assert.equal(r.focusedCase,'combination-398-399-397-20261130');
  assert.equal(r.applicationCommit,CANDIDATE);assert.equal(r.applicationTree,TREE);assert.equal(r.version,'2026.48.2');
  assert.equal(r.runId,46390319892);assert.equal(r.producerRunAttempt,1);assert.equal(r.producerJobId,141750862617);
  assert.equal(r.developmentBuild,true);assert.equal(r.requireSigned,false);assert.equal(r.expectedSignatureStatus,'NotSigned');
  assert.equal(r.allowFeedbackSend,false);assert.equal(r.allowBuild,false);assert.equal(r.allowMain,false);assert.equal(r.allowPublish,false);assert.equal(r.allowRetry,false);
  for(const k of ['archiveSha256','packageSha256','reportArchiveSha256','reportSha256'])assert.match(r[k],/^[a-f0-9]{64}$/);
  for(const k of ['archiveBytes','artifactId','packageBytes','reportArtifactId','reportArchiveBytes'])assert(Number.isSafeInteger(r[k])&&r[k]>0);
  assert(r.archiveBytes<500*1024*1024);assert(!r.packageMember.includes('..')&&!r.packageMember.includes('\\')&&r.packageMember.endsWith('-setup.exe'));
  assert.match(r.nonce,/^[a-f0-9]{32}$/);assert.match(r.frozenHarnessCommit,/^[a-f0-9]{40}$/);
  const issued=Date.parse(r.issuedAt),expiry=Date.parse(r.expiresAt);assert(Number.isFinite(issued)&&Number.isFinite(expiry)&&expiry>issued&&expiry-issued<=7200000);assert(Date.now()>=issued&&Date.now()<expiry);
  if(runtime){
    assert.equal(manifestFile,'.github/windows-combination-20261130.json');const git=(...a)=>execFileSync('git',a);
    assert.equal(git('rev-parse','HEAD^').toString().trim(),r.frozenHarnessCommit,'Executing push must only add the reviewed request');
    assert.equal(git('diff','--name-only','HEAD^','HEAD').toString().trim(),manifestFile);
    assert(Array.isArray(r.files)&&r.files.length>=10);const seen=new Set();
    for(const f of r.files){assert(!seen.has(f.path));seen.add(f.path);assert(!f.path.includes('..'));let bytes=git('show',r.frozenHarnessCommit+':'+f.path);assert.equal(createHash('sha256').update(bytes).digest('hex'),f.sha256);const local=readFileSync(f.path);if(/\.(docx|pptx)$/.test(f.path))assert(local.equals(bytes));else assert.equal(local.toString().replaceAll('\r\n','\n'),bytes.toString());}
    for(const p of ['scripts/windows-combination-native-20261130.mjs','scripts/windows-combination-case-20261130.mjs','scripts/windows-combination-policy-20261130.mjs','scripts/windows-combination-budget-20261130.mjs','scripts/windows-combination-feedback-guard-20261130.mjs','scripts/windows-combination-zip-member-20261130.py','scripts/windows-combination-webview2-20261130.ps1','docs/tests/windows-combination-20261130/plan.json'])assert(seen.has(p));
  }
  return r;
}
export function validateSelectedWindowsJob(job,r){
  assert(job);assert.equal(job.id,r.producerJobId);assert.equal(job.name,'desktop (windows-latest)');
  assert.equal(job.run_id,r.runId);assert.equal(job.run_attempt,r.producerRunAttempt);assert.equal(job.head_sha,r.applicationCommit);
  assert.equal(job.status,'completed');assert.equal(job.conclusion,'success');
  // No overall matrix-success requirement: unrelated OS jobs may still run.
  return job;
}
