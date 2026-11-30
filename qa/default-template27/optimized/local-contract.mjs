/** Explicit Windows-local lane: no invented GitHub context or producer rewrite. */
import assert from 'node:assert/strict';
import {readFile,realpath,lstat,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {resolve,join,isAbsolute} from 'node:path';
import {pathToFileURL} from 'node:url';
import {sha256,inspectOutput,below,assertOutputParents} from './contract.mjs';
import {validateGlobalDeadlines} from './budget.mjs';
export const SOURCE='fe4796f778524115e3769fcb88059b0588684d52',TREE='51d9867740b7cafc461dd9729d336f4c52001d9b';
export const QUALIFICATION='34f2d67d3e9a27d0d8aca54cc8ed3a0c61d82f0bb458ebc504f3dd3e0e8e52dc';
export const REFERENCE={'supervisor.mjs':'3f66edd831483927e037859b551d5b07f1b6e90861e34a9b18b814b1d456b584','contracts.mjs':'88a09ab6585ef2fcea258ea1fa0b5ed5327d896c49516de8aed767d006029568','pins.json':'8f2f25314101f5695634fd774b32bc7cce56ab4ca5be417a7ed264b5b78e5de6'};
const commit=v=>assert.match(v??'',/^[a-f0-9]{40}$/),digest=v=>assert.match(v??'',/^[a-f0-9]{64}$/);
const git=(root,...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim();
export function validateLocalRequest(r,{now=Date.now(),platform=process.platform,env=process.env}={}){
  assert.equal(r?.schema,'default-template27-windows-local-v1');
  assert.equal(r.allocation?.executionApproved,true,'Local consumer disabled');assert.equal(r.allocation?.reviewApproved,true,'Local code review pending');
  assert.equal(platform,'win32','Explicit Windows-headless-local host only');assert.notEqual(env.GITHUB_ACTIONS,'true','Local lane must not impersonate GitHub CI');
  assert.equal(r.local?.kind,'windows-headless-local');assert.equal(r.local.hostPlatform,'win32');
  assert.match(r.allocation.nonce??'',/^[a-f0-9]{32}$/);assert(r.allocation.reference);assert.equal(r.local.executionId,'local-win32-'+r.allocation.nonce);
  validateGlobalDeadlines(r.deadlines,now);
  assert(Number.isSafeInteger(r.allocation.issuedAtEpochMs)&&r.allocation.issuedAtEpochMs<=r.deadlines.jobStartEpochMs);
  assert(Number.isSafeInteger(r.allocation.authorityStopAtMs)&&r.allocation.authorityStopAtMs>=r.deadlines.uploadDeadlineEpochMs);
  assert.equal(r.c2?.source,SOURCE);assert.equal(r.c2?.tree,TREE);
  for(const pin of [r.qa,r.producer]){commit(pin?.source);commit(pin?.tree);}
  for(const key of ['filesSha256'])digest(r.qa[key]);assert.equal(r.qa.filesPath,'qa/default-template27/optimized/local-files.json');
  for(const value of [r.build?.appRoot,r.build?.outputRoot,r.build?.receiptPath,r.build?.envelopePath,r.output?.root,r.local.clockPath,r.local.qualificationPath,r.local.archivePath,r.allocation.reviewReceiptPath])assert(typeof value==='string'&&isAbsolute(value),'Explicit absolute local paths required');
  for(const value of [r.local.clockSha256,r.allocation.reviewReceiptSha256,r.build.receiptSha256,r.build.envelopeSha256,r.build.verifierSha256,r.build.lockSha256])digest(value);
  assert.equal(r.local.qualificationSha256,QUALIFICATION,'Exact root build-output qualification required');
  assert.equal(r.build.route,'/office/');assert.equal(r.build.receiptSha256,'453e0703ba0b7d0b259bad2299fb25214582bb04c9b0f553fbc6f4be334ca684');assert.equal(r.build.envelopeSha256,'65bc7351cd9d6149d898ef4312b5313f9a238fa8f227f7d4bf2aabe8d2556a4a');
  assert(r.build.expectedEnvelope,'Entire old producer envelope required');assert.equal(r.build.expectedEnvelope.execution.runId,'46416788828');
  assert.equal(r.network?.liveFeedbackAllowed,false);assert.equal(r.network?.tauriAllowed,false);assert.equal(r.network?.serviceWorkersAllowed,false);
  assert.deepEqual(r.fixtures?.map(f=>f.module),['docx','xlsx','pptx']);
  for(const f of r.fixtures){assert.equal(f.path,`docs/tests/default-template27-20261130/retained/browser-7/source.${f.module}`);digest(f.sha256);assert(Number.isSafeInteger(f.size)&&f.size>0);}
  assert.equal(r.supervision?.kind,'reference401-owned-child');assert.equal(r.supervision.source,'80e94507446109eca2320cae9b48430ea7956850');
  return r;
}
export function validateLocalClock(r,raw,now=Date.now()){
  assert.equal(sha256(raw),r.local.clockSha256,'Original local parent clock changed/reset');const c=JSON.parse(raw);
  assert.equal(c.schema,'default27-local-parent-clock-v1');assert.equal(c.kind,'windows-headless-local');assert.equal(c.executionId,r.local.executionId);assert.equal(c.nonce,r.allocation.nonce);
  for(const [key,want]of Object.entries({source:r.c2.source,tree:r.c2.tree,qaSource:r.qa.source,qaTree:r.qa.tree}))assert.equal(c[key],want);
  assert.deepEqual(c.deadlines,r.deadlines,'No fresh child/browser clock');validateGlobalDeadlines(c.deadlines,now);return c;
}
export function assertLocalOwnership(r,env=process.env,parentPid=process.ppid){
  assert.equal(env.D27_LOCAL_SUPERVISED,'1','Local child must be supervised');assert.equal(env.D27_LOCAL_PARENT_PID,String(parentPid),'Unexpected parent, never accept an input PID');
  assert.equal(env.D27_LOCAL_EXECUTION_ID,r.local.executionId);assert.equal(env.D27_LOCAL_CLOCK_SHA,r.local.clockSha256);assert.equal(env.D27_LOCAL_DEADLINE,String(r.deadlines.cleanupDeadlineEpochMs));
  assert.notEqual(env.GITHUB_ACTIONS,'true','No local-to-CI spoof');
}
export async function verifyLocalQa(r,qaRoot){
  qaRoot=await realpath(qaRoot);assert.equal(git(qaRoot,'status','--porcelain'),'','QA checkout dirty');assert.equal(git(qaRoot,'rev-parse','HEAD'),r.qa.source);assert.equal(git(qaRoot,'rev-parse','HEAD^{tree}'),r.qa.tree);
  const raw=await readFile(join(qaRoot,r.qa.filesPath));assert.equal(sha256(raw),r.qa.filesSha256);const m=JSON.parse(raw);assert.equal(m.schema,'default27-local-files-v1');
  const expected=['budget.mjs','budget.test.mjs','cases.mjs','contract.mjs','contract.test.mjs','dependencies.mjs','dependencies.test.mjs','oracles.mjs','oracles.test.mjs','request.disabled.json','run.mjs','supervision.mjs','supervision.test.mjs','consumer-files.json','local-contract.mjs','local-contract.test.mjs','local-supervisor.mjs','local-runner.mjs','local-request.disabled.json','reference401/supervisor.mjs','reference401/contracts.mjs','reference401/pins.json'].map(n=>'qa/default-template27/optimized/'+n).sort();
  assert.deepEqual(Object.keys(m.files).sort(),expected,'Complete local/runtime reference manifest required');
  for(const [path,hash]of Object.entries(m.files))assert.equal(sha256(await readFile(join(qaRoot,path))),hash,path);
  assert.equal(sha256(await readFile(r.allocation.reviewReceiptPath)),r.allocation.reviewReceiptSha256,'Actual code-review receipt missing/changed');
}
export async function loadReference(qaRoot){
  const root=join(qaRoot,'qa/default-template27/optimized/reference401');for(const [name,hash]of Object.entries(REFERENCE))assert.equal(sha256(await readFile(join(root,name))),hash,'Unchanged canonical80 supervisor dependency: '+name);
  const supervisor=await import(pathToFileURL(join(root,'supervisor.mjs')));const contracts=await import(pathToFileURL(join(root,'contracts.mjs')));
  assert.equal(typeof supervisor.superviseOwnCommand,'function');return{superviseOwnCommand:supervisor.superviseOwnCommand,contracts};
}
export function qualifyRootOutput(q){
  assert.equal(q.state,'QUALIFIED_BUILD_OUTPUT_ONLY_FROM_LATER_CONSUMER_FAILED_JOB');assert.equal(q.source,SOURCE);assert.equal(q.tree,TREE);
  for(const [key,want]of Object.entries({producerRun:46416788828,job:141841428600,attempt:1,adminHead:'0902f08758357f532cf4f7aa164b2f167e84cfca',overallConclusion:'failure',failedConsumer:'counter27-consumer',artifact:15378030808,archiveBytes:115046597,archiveSha256:'f58d73f6ee009a946d4f21c57bbcde888ad2a5ce879af6b0e68b420fe2507989',outputFiles:792}))assert.equal(q[key],want,key);
  assert.equal(q.members.length,794);assert.equal(q.fullInventoryCrcAndHashPass,true);assert.equal(q.originalOutputAndEnvelopeUnchanged,true);assert.deepEqual(q.buildStagesPass,['frontend','print-build','browser-print']);assert.equal(q.functionalAcceptance,false);assert.equal(q.newConsumerExecutionApproved,false);
  assert.equal(q.receipt?.sha256,'453e0703ba0b7d0b259bad2299fb25214582bb04c9b0f553fbc6f4be334ca684');assert.equal(q.envelope?.sha256,'65bc7351cd9d6149d898ef4312b5313f9a238fa8f227f7d4bf2aabe8d2556a4a');
}
export async function verifyLocalInputs(r,qaRoot,contracts){
  const appRoot=await realpath(r.build.appRoot);assert(appRoot!==qaRoot&&!below(appRoot,qaRoot)&&!below(qaRoot,appRoot));
  assert.equal(git(appRoot,'status','--porcelain'),'');assert.equal(git(appRoot,'rev-parse','HEAD'),SOURCE);assert.equal(git(appRoot,'rev-parse','HEAD^{tree}'),TREE);
  assert.equal(sha256(await readFile(join(appRoot,'scripts/writer-proefbuild.mjs'))),r.build.verifierSha256);assert.equal(sha256(await readFile(join(appRoot,'pnpm-lock.yaml'))),r.build.lockSha256);
  const rootRaw=await readFile(await contracts.regularPath(r.local.qualificationPath));assert.equal(sha256(rootRaw),QUALIFICATION);const qualification=JSON.parse(rootRaw);qualifyRootOutput(qualification);
  assert.equal(sha256(await readFile(await contracts.regularPath(r.local.archivePath))),qualification.archiveSha256,'Existing archive differs from root-qualified bytes');
  const output=resolve(r.output.root,'consumer');await assertOutputParents(qaRoot,output);await lstat(output).then(()=>assert.fail('Never overwrite local consumer output'),e=>assert.equal(e.code,'ENOENT'));
  const config={bundle:{directory:r.build.outputRoot,receiptPath:r.build.receiptPath,envelopePath:r.build.envelopePath,receiptSha256:r.build.receiptSha256,envelopeSha256:r.build.envelopeSha256,builderSha256:r.build.verifierSha256,lockSha256:r.build.lockSha256},expectedEnvelope:r.build.expectedEnvelope};
  const verify=()=>contracts.verifyBundle(config),pkg=await verify();assert.equal(Object.keys(pkg.files).length,792);const outDir=await realpath(r.build.outputRoot),before=await inspectOutput(outDir);assert.deepEqual(before.files,pkg.files);
  assert.deepEqual(pkg.envelope.producer,{source:r.producer.source,tree:r.producer.tree},'Display producer identity must remain the actual old producer');
  assert.equal(sha256(await readFile(r.build.receiptPath)),qualification.receipt.sha256);assert.equal(sha256(await readFile(r.build.envelopePath)),qualification.envelope.sha256);
  const fixtures=[];for(const f of r.fixtures){const file=join(qaRoot,f.path),bytes=await readFile(file);assert.equal(bytes.length,f.size);assert.equal(sha256(bytes),f.sha256);fixtures.push({...f,file,bytes});}
  const localExecution={kind:'windows-headless-local',executionId:r.local.executionId,platform:process.platform,parentPid:process.ppid,clockSha256:r.local.clockSha256,rootQualificationSha256:QUALIFICATION,originalProducerRun:'46416788828',originalOverallConclusion:'failure',githubExecution:false};
  return{qaRoot,appRoot,outDir,output,receiptPath:r.build.receiptPath,receipt:pkg.receipt,envelope:pkg.envelope,before,fixtures,recheckOutput:verify,localExecution,supervisorBudget:{local:true},markSupervisorCleanup:async(_,failed)=>writeFile(join(output,'local-cleanup.json'),JSON.stringify({kind:'local-cleanup-start',executionId:r.local.executionId,atMs:Date.now(),failed,clockSha256:r.local.clockSha256}),{flag:'wx'})};
}
