import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {sha256} from './contract.mjs';
import {validateLocalRequest,validateLocalClock,assertLocalOwnership,qualifyRootOutput,loadReference,QUALIFICATION,REFERENCE} from './local-contract.mjs';
const dir='qa/default-template27/optimized/',closedRaw=await readFile(dir+'local-request.disabled.json'),closed=JSON.parse(closedRaw),now=Date.parse('2026-11-30T14:00:00Z');
function request(){
  const r=structuredClone(closed);r.allocation={executionApproved:true,reviewApproved:true,reference:'SYNTHETIC-ONLY-NO-BROWSER',nonce:'1'.repeat(32),issuedAtEpochMs:now-1000,authorityStopAtMs:now+20*60000,reviewReceiptPath:resolve('.local/fake-review.json'),reviewReceiptSha256:'a'.repeat(64)};
  r.qa.source='a'.repeat(40);r.qa.tree='b'.repeat(40);r.qa.filesSha256='c'.repeat(64);
  r.build.appRoot=resolve('.local/fake-app');r.build.outputRoot=resolve('.local/fake-suite');r.build.receiptPath=resolve('.local/fake-receipt');r.build.envelopePath=resolve('.local/fake-envelope');r.output.root=resolve('.local/fake-local-out');
  r.local.executionId='local-win32-'+r.allocation.nonce;r.local.clockPath=resolve('.local/fake-clock');r.local.clockSha256='d'.repeat(64);r.local.qualificationPath=resolve('.local/fake-qualification');r.local.archivePath=resolve('.local/fake-existing.zip');
  r.deadlines={jobStartEpochMs:now-1,workDeadlineEpochMs:now-1+17*60000,cleanupDeadlineEpochMs:now-1+19*60000,uploadDeadlineEpochMs:now-1+20*60000};return r;
}
const options={now,platform:'win32',env:{}};
test('local committed template refuses before clock/dependencies/owned child/browser',()=>{
  assert.throws(()=>validateLocalRequest(closed,options),/disabled/);
  const result=spawnSync(process.execPath,[dir+'local-supervisor.mjs',dir+'local-request.disabled.json',sha256(closedRaw)],{encoding:'utf8'});assert.equal(result.status,3);assert.match(result.stderr,/Local consumer disabled/);
});
test('explicit synthetic Windows-local request is structurally valid only',()=>assert.equal(validateLocalRequest(request(),options).local.kind,'windows-headless-local'));
for(const [name,change]of [
  ['disabled',r=>r.allocation.executionApproved=false],['review missing',r=>r.allocation.reviewApproved=false],['qualification absent',r=>r.local.qualificationSha256=null],['qualification wrong',r=>r.local.qualificationSha256='0'.repeat(64)],
  ['deadline work uplift',r=>r.deadlines.workDeadlineEpochMs++],['deadline cleanup uplift',r=>r.deadlines.cleanupDeadlineEpochMs++],['future start',r=>{for(const k in r.deadlines)r.deadlines[k]+=10000;}],['expired parent clock',r=>{for(const k in r.deadlines)r.deadlines[k]-=30*60000;}],
  ['unknown host',r=>r.local.hostPlatform='linux'],['old producer rewritten',r=>r.build.expectedEnvelope.execution.runId='new-local-run'],['execution id mismatch',r=>r.local.executionId='old'],['review receipt absent',r=>r.allocation.reviewReceiptSha256=null],['network widened',r=>r.network.liveFeedbackAllowed=true],['source retarget',r=>r.c2.source='0'.repeat(40)],
])test('local rejects '+name,()=>{const r=request();change(r);assert.throws(()=>validateLocalRequest(r,options));});
test('local cannot run on Linux or inside a pretended GitHub Actions environment',()=>{
  assert.throws(()=>validateLocalRequest(request(),{...options,platform:'linux'}),/Windows/);assert.throws(()=>validateLocalRequest(request(),{...options,env:{GITHUB_ACTIONS:'true'}}),/impersonate/);
});
test('immutable root parent clock binds identity/source/QA and all original deadlines',()=>{
  const r=request(),clock={schema:'default27-local-parent-clock-v1',kind:'windows-headless-local',executionId:r.local.executionId,nonce:r.allocation.nonce,source:r.c2.source,tree:r.c2.tree,qaSource:r.qa.source,qaTree:r.qa.tree,deadlines:r.deadlines};let raw=Buffer.from(JSON.stringify(clock));r.local.clockSha256=sha256(raw);assert.doesNotThrow(()=>validateLocalClock(r,raw,now));
  assert.throws(()=>validateLocalClock(r,Buffer.from(JSON.stringify({...clock,nonce:'0'.repeat(32)})),now),/changed/);
  for(const change of [c=>c.executionId='other',c=>c.source='0'.repeat(40),c=>c.deadlines.workDeadlineEpochMs++]){const c=structuredClone(clock);change(c);raw=Buffer.from(JSON.stringify(c));r.local.clockSha256=sha256(raw);assert.throws(()=>validateLocalClock(r,raw,now));}
});
test('ownership comes from actual parent relation and exact local clock, never a request PID',()=>{
  const r=request(),env={D27_LOCAL_SUPERVISED:'1',D27_LOCAL_PARENT_PID:'73',D27_LOCAL_EXECUTION_ID:r.local.executionId,D27_LOCAL_CLOCK_SHA:r.local.clockSha256,D27_LOCAL_DEADLINE:String(r.deadlines.cleanupDeadlineEpochMs)};assert.doesNotThrow(()=>assertLocalOwnership(r,env,73));
  for(const key of Object.keys(env)){const wrong={...env,[key]:'wrong'};assert.throws(()=>assertLocalOwnership(r,wrong,73));}
  assert.throws(()=>assertLocalOwnership(r,{...env,GITHUB_ACTIONS:'true'},73));
});
test('reference supervisor and its two dependencies are exact canonical80 bytes; import spawns nothing',async()=>{
  const ref=await loadReference(process.cwd());assert.equal(typeof ref.superviseOwnCommand,'function');for(const [name,hash]of Object.entries(REFERENCE))assert.equal(sha256(await readFile(dir+'reference401/'+name)),hash);
});
test('root qualification never upgrades the old functional or overall failure',()=>{
  const q={state:'QUALIFIED_BUILD_OUTPUT_ONLY_FROM_LATER_CONSUMER_FAILED_JOB',source:closed.c2.source,tree:closed.c2.tree,producerRun:46416788828,job:141841428600,attempt:1,adminHead:'0902f08758357f532cf4f7aa164b2f167e84cfca',overallConclusion:'failure',failedConsumer:'counter27-consumer',artifact:15378030808,archiveBytes:115046597,archiveSha256:'f58d73f6ee009a946d4f21c57bbcde888ad2a5ce879af6b0e68b420fe2507989',receipt:{sha256:closed.build.receiptSha256},envelope:{sha256:closed.build.envelopeSha256},outputFiles:792,members:Array(794).fill(null),fullInventoryCrcAndHashPass:true,originalOutputAndEnvelopeUnchanged:true,buildStagesPass:['frontend','print-build','browser-print'],functionalAcceptance:false,newConsumerExecutionApproved:false};assert.doesNotThrow(()=>qualifyRootOutput(q));
  for(const change of [v=>v.overallConclusion='success',v=>v.functionalAcceptance=true,v=>v.newConsumerExecutionApproved=true,v=>v.members.pop(),v=>v.outputFiles=791,v=>v.receipt.sha256='0'.repeat(64)]){const wrong=structuredClone(q);change(wrong);assert.throws(()=>qualifyRootOutput(wrong));}
  assert.equal(closed.local.qualificationSha256,QUALIFICATION);
});
