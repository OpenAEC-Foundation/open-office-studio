import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
export const CANDIDATE='9a9bdbab5692ea444030a2e8e5ba7a9be7e58280';
export const TREE='10d9689f84d53f30118a1a5f06a8dd086a5d9854';
export function validateCombinationRequest(r,{runtime=false,manifestFile}={}){
  assert.equal(r.executionApproved,true);assert.equal(r.executeNative,true);assert.equal(r.focusedCase,'writer-whole-document-copy-practice-20261130');assert.equal(r.scopeMode,'WRITER_COPY_PRACTICE_ONLY');
  assert.equal(r.applicationCommit,CANDIDATE);assert.equal(r.applicationTree,TREE);assert.equal(r.version,'2026.48.2');
  for(const k of ['runId','producerRunAttempt','producerJobId'])assert(Number.isSafeInteger(r[k])&&r[k]>0,'Actual selected C2 producer binding required: '+k);
  assert.equal(r.developmentBuild,true);assert.equal(r.requireSigned,false);assert.equal(r.expectedSignatureStatus,'NotSigned');
  assert.equal(r.allowFeedbackSend,false);assert.equal(r.allowBuild,false);assert.equal(r.allowMain,false);assert.equal(r.allowPublish,false);assert.equal(r.allowRetry,false);
  for(const k of ['archiveSha256','packageSha256','reportArchiveSha256','reportSha256'])assert.match(r[k],/^[a-f0-9]{64}$/);
  for(const k of ['archiveBytes','artifactId','packageBytes','reportArtifactId','reportArchiveBytes'])assert(Number.isSafeInteger(r[k])&&r[k]>0);
  assert(r.archiveBytes<500*1024*1024);assert(!r.packageMember.includes('..')&&!r.packageMember.includes('\\')&&r.packageMember.endsWith('-setup.exe'));
  assert.match(r.nonce,/^[a-f0-9]{32}$/);assert.match(r.frozenHarnessCommit,/^[a-f0-9]{40}$/);
  const issued=Date.parse(r.issuedAt),expiry=Date.parse(r.expiresAt);assert(Number.isFinite(issued)&&Number.isFinite(expiry)&&expiry>issued&&expiry-issued<=7200000);assert(Date.now()>=issued&&Date.now()<expiry);
  if(runtime){
    assert.equal(manifestFile,'.github/windows-c3-writer-copy-practice-20261130.json');const git=(...a)=>execFileSync('git',a);
    assert.equal(git('rev-parse','HEAD^').toString().trim(),r.frozenHarnessCommit,'Executing push must only add the reviewed request');
    assert.equal(git('diff','--name-only','HEAD^','HEAD').toString().trim(),manifestFile);
    assert(Array.isArray(r.files)&&r.files.length>=10);const seen=new Set();
    for(const f of r.files){assert(!seen.has(f.path));seen.add(f.path);assert(!f.path.includes('..'));let bytes=git('show',r.frozenHarnessCommit+':'+f.path);assert.equal(createHash('sha256').update(bytes).digest('hex'),f.sha256);const local=readFileSync(f.path);assertFrozenWitnessBytes(f.path,local,bytes);}
    for(const p of ["scripts/windows-c3-writer-copy-native-20261130.mjs","scripts/windows-c3-writer-copy-policy-20261130.mjs","scripts/windows-c3-writer-copy-policy-20261130.test.mjs","scripts/windows-c2-combination-budget-20261130.mjs","scripts/windows-c2-combination-feedback-guard-20261130.mjs","scripts/windows-c2-combination-zip-member-20261130.py","scripts/windows-c2-combination-webview2-20261130.ps1","scripts/windows-c2-save-observer-20261130.mjs","scripts/windows-c2-save-ui-20261130.mjs","scripts/windows-c2-extension-oracles-20261130.mjs","qa/windows-writer-copy-practice-20261130/case.mjs","qa/windows-writer-copy-practice-20261130/oracle.mjs","qa/windows-writer-copy-practice-20261130/oracle.test.mjs","qa/windows-writer-copy-practice-20261130/consumer-case.mjs","qa/windows-writer-copy-practice-20261130/source.docx","qa/windows-writer-copy-practice-20261130/plan.disabled.json","qa/windows-writer-copy-practice-20261130/workflow.yml.disabled",".github/workflows/windows-c3-writer-copy-practice-20261130.yml"])assert(seen.has(p));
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

export function assertFrozenWitnessBytes(path,local,bytes){
  if(local.equals(bytes))return; // Every exact file, including raw CRLF JSON and binary ZIP, is accepted unchanged.
  const knownProgramText=/^scripts\/windows-c2-[a-z0-9-]+(?:(?:\.test)?\.mjs|\.(?:ps1|py))$/.test(path);
  const knownPlanText=/^docs\/tests\/windows-c2-combination-20261130\/(plan|request-template|extension-plan|template-fixtures|oracle-repair|ui-save-qualification|title-wait-correction|case-isolation-plan|readiness|pending-scopes-plan|c3-pending-27-380-plan)\.json$/.test(path);
  const knownCopyText=/^scripts\/windows-c3-writer-copy-(native|policy)-20261130(?:\.test)?\.mjs$/.test(path)||/^qa\/windows-writer-copy-practice-20261130\/(case|oracle|consumer-case)(?:\.test)?\.mjs$/.test(path)||path==='qa/windows-writer-copy-practice-20261130/plan.disabled.json';
  const knownWorkflow=path==='qa/windows-writer-copy-practice-20261130/workflow.yml.disabled'||path==='.github/workflows/windows-c3-writer-copy-practice-20261130.yml'||path==='.github/workflows/windows-c2-combination-20261130.yml'||path==='qa/windows-c2-combination-20261130/workflow.yml.disabled';
  assert(knownProgramText||knownPlanText||knownWorkflow||knownCopyText,'Binary, unknown and retained raw proof inputs require exact bytes: '+path);
  const utf8=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
  assert.equal(utf8.decode(local).replaceAll('\r\n','\n'),utf8.decode(bytes).replaceAll('\r\n','\n'),'Known UTF8 program/plan/workflow may differ only by CRLF: '+path);
}
