import {test} from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {FAILED_BUILD as p,SOURCE,TREE,validateSeparateLane,qualifySeparateReview,qualifyOrigin} from './contracts.mjs';

function fixture(){
  const r={origin:{...p.origin},bundle:{receiptSha256:p.receiptSha256,envelopeSha256:p.envelopeSha256},expectedEnvelope:{execution:p.execution},separatelyQualifiedBuild:{lane:p.lane,reviewApproved:true,proofArchivePath:path.resolve('original-proof.zip'),reviewReceiptPath:path.resolve('build-output-qualification.json'),reviewReceiptSha256:p.buildOutputQualificationSha256,originalOverallConclusion:'failure'}};
  const run={id:p.origin.runId,run_attempt:1,head_sha:p.origin.workflowHead,path:p.origin.workflowPath,head_branch:'codex/joint-c2-browser-admin-20261130',status:'completed',conclusion:'failure'};
  const job={id:p.origin.jobId,run_id:run.id,run_attempt:1,head_sha:run.head_sha,name:'joint',status:'completed',conclusion:'failure',started_at:'2026-11-30T12:15:05Z',completed_at:'2026-11-30T12:17:24Z'};
  const artifact={id:p.origin.artifactId,name:p.origin.artifactName,expired:false,size_in_bytes:p.origin.archiveBytes,digest:`sha256:${p.origin.archiveSha256}`,workflow_run:{id:run.id,head_sha:run.head_sha,repository_id:1427673882},created_at:'2026-11-30T12:17:20Z'};
  const proofArtifact={...artifact,id:p.proof.artifactId,name:p.proof.name,size_in_bytes:p.proof.bytes,digest:`sha256:${p.proof.sha256}`};
  const verified={verified:true,lane:p.lane,source:SOURCE,tree:TREE,receiptSha256:p.receiptSha256,envelopeSha256:p.envelopeSha256,runId:run.id,jobId:job.id,attempt:1,proofSha256:p.proof.sha256,allInventoriesAndReceiptEnvelopeUnchanged:true,originalOverallConclusion:'failure',originalCounterFailureMessage:p.counterFailureMessage};
  return {r,o:{run,job,artifact,proofArtifact},verified};
}
test('exact qualified lane pure contract retains overall FAIL',()=>{const {r,o,verified}=fixture();assert.equal(qualifyOrigin(r,o,verified).run.conclusion,'failure');});
for(const [name,change] of [
  ['missing proof qualification',f=>{f.verified=undefined;}],
  ['arbitrary review digest',f=>{f.r.separatelyQualifiedBuild.reviewReceiptSha256='0'.repeat(64);}],
  ['other failed producer',f=>{f.r.origin.runId++;}],
  ['wrong selected job',f=>{f.o.job.id++;}],
  ['other consumer failure',f=>{f.verified.originalCounterFailureMessage='Other error';}],
  ['missing official proof',f=>{delete f.o.proofArtifact;}],
  ['expired official proof',f=>{f.o.proofArtifact.expired=true;}],
  ['other proof digest',f=>{f.o.proofArtifact.digest='sha256:'+'0'.repeat(64);}],
  ['stale proof artifact',f=>{f.o.proofArtifact.created_at='2026-11-29T12:00:00Z';}],
  ['relabelled aggregate success',f=>{f.o.run.conclusion='success';}],
])test(`reject separately qualified lane ${name}`,()=>{const f=fixture();change(f);assert.throws(()=>qualifyOrigin(f.r,f.o,f.verified));});
test('actual lane does not allow missing root review',()=>{const {r}=fixture();r.separatelyQualifiedBuild.reviewApproved=false;assert.throws(()=>validateSeparateLane(r));});
function review(){return {state:'QUALIFIED_BUILD_OUTPUT_ONLY_FROM_LATER_CONSUMER_FAILED_JOB',source:SOURCE,tree:TREE,producerRun:p.origin.runId,job:p.origin.jobId,attempt:1,adminHead:p.origin.workflowHead,overallConclusion:'failure',failedConsumer:'counter27-consumer',artifact:p.origin.artifactId,archiveBytes:p.origin.archiveBytes,archiveSha256:p.origin.archiveSha256,outputFiles:792,receipt:{sha256:p.receiptSha256},envelope:{sha256:p.envelopeSha256},members:Array(794).fill(null),fullInventoryCrcAndHashPass:true,originalOutputAndEnvelopeUnchanged:true,buildStagesPass:['frontend','print-build','browser-print'],functionalAcceptance:false,newConsumerExecutionApproved:false};}
test('synthetic root receipt shape gate only; runtime additionally checks exact raw SHA',()=>assert.equal(qualifySeparateReview(review()).functionalAcceptance,false));
for(const [name,change] of [
  ['missing inventory',r=>{r.members=[];}],['changed output',r=>{r.originalOutputAndEnvelopeUnchanged=false;}],
  ['bad build stage',r=>{r.buildStagesPass.pop();}],['functional acceptance uplift',r=>{r.functionalAcceptance=true;}],
  ['implicit execution permission',r=>{r.newConsumerExecutionApproved=true;}],['different source',r=>{r.source='0'.repeat(40);}],
])test(`reject root receipt ${name}`,()=>{const r=review();change(r);assert.throws(()=>qualifySeparateReview(r));});
