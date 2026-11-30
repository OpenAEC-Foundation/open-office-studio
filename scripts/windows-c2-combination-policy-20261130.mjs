import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
export const CANDIDATE='fe4796f778524115e3769fcb88059b0588684d52';
export const TREE='51d9867740b7cafc461dd9729d336f4c52001d9b';
export function validateCombinationRequest(r,{runtime=false,manifestFile}={}){
  assert.equal(r.executionApproved,true);assert.equal(r.executeNative,true);assert.equal(r.focusedCase,'c2-combination-398-399-397-20261130');assert.equal(r.scopeMode,'PENDING_SCOPES_ONLY');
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
    assert.equal(manifestFile,'.github/windows-c2-combination-20261130.json');const git=(...a)=>execFileSync('git',a);
    assert.equal(git('rev-parse','HEAD^').toString().trim(),r.frozenHarnessCommit,'Executing push must only add the reviewed request');
    assert.equal(git('diff','--name-only','HEAD^','HEAD').toString().trim(),manifestFile);
    assert(Array.isArray(r.files)&&r.files.length>=10);const seen=new Set();
    for(const f of r.files){assert(!seen.has(f.path));seen.add(f.path);assert(!f.path.includes('..'));let bytes=git('show',r.frozenHarnessCommit+':'+f.path);assert.equal(createHash('sha256').update(bytes).digest('hex'),f.sha256);const local=readFileSync(f.path);assertFrozenWitnessBytes(f.path,local,bytes);}
    for(const p of ['scripts/windows-c2-combination-native-20261130.mjs','scripts/windows-c2-combination-case-20261130.mjs','scripts/windows-c2-combination-policy-20261130.mjs','scripts/windows-c2-combination-budget-20261130.mjs','scripts/windows-c2-combination-feedback-guard-20261130.mjs','scripts/windows-c2-combination-zip-member-20261130.py','scripts/windows-c2-combination-webview2-20261130.ps1','docs/tests/windows-c2-combination-20261130/plan.json','scripts/windows-c2-save-observer-20261130.mjs','scripts/windows-c2-save-ui-20261130.mjs','scripts/windows-c2-extensions-20261130.mjs','scripts/windows-c2-extension-oracles-20261130.mjs','scripts/windows-c2-template-inspect-20261130.mjs','scripts/windows-c2-new-save-dialog-20261130.ps1','docs/tests/windows-c2-combination-20261130/template-fixtures.json','qa/sxc-chord-render/fixtures/calcshapes-converted.xlsx','scripts/windows-c2-pending-scopes-20261130.mjs','scripts/windows-c2-pending-scopes-20261130.test.mjs','qa/windows-c2-combination-20261130/fixtures/pending-presentation.pptx','docs/tests/windows-c2-combination-20261130/pending-scopes-plan.json','docs/tests/windows-c2-combination-20261130/attempt-46412813660/artifact.zip','docs/tests/windows-c2-combination-20261130/attempt-46412813660/retained/.local/windows-c2-combination/report.json','docs/tests/windows-c2-combination-20261130/attempt-46412813660/outcome.json',...['docx','xlsx','pptx'].flatMap(k=>['A','B'].map(v=>'qa/windows-c2-combination-20261130/fixtures/template-'+k+'-'+v+'.'+k))])assert(seen.has(p));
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
  const knownPlanText=/^docs\/tests\/windows-c2-combination-20261130\/(plan|request-template|extension-plan|template-fixtures|oracle-repair|ui-save-qualification|title-wait-correction|case-isolation-plan|readiness|pending-scopes-plan)\.json$/.test(path);
  const knownWorkflow=path==='.github/workflows/windows-c2-combination-20261130.yml'||path==='qa/windows-c2-combination-20261130/workflow.yml.disabled';
  assert(knownProgramText||knownPlanText||knownWorkflow,'Binary, unknown and retained raw proof inputs require exact bytes: '+path);
  const utf8=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
  assert.equal(utf8.decode(local).replaceAll('\r\n','\n'),utf8.decode(bytes).replaceAll('\r\n','\n'),'Known UTF8 program/plan/workflow may differ only by CRLF: '+path);
}
