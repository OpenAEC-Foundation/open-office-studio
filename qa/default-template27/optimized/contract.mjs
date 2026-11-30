import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFile,lstat,readdir,realpath} from 'node:fs/promises';
import {resolve,relative,isAbsolute,sep,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {validateGlobalDeadlines} from './budget.mjs';

export const SCHEMA = 'default-template27-optimized-consumer-v1';
export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const fail = message => { throw new Error(message); };
export function below(root,target){const rel=relative(root,target);return !!rel&&rel!=='..'&&!rel.startsWith('..'+sep)&&!isAbsolute(rel);}
const sha = value => typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const commit = value => typeof value==='string'&&/^[a-f0-9]{40}$/.test(value);
const git = (root,...args) => execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim();

export async function assertOutputParents(qaRoot,target){
  assert(below(resolve(qaRoot,'.local'),target),'Output must be inside own QA .local');
  let current=qaRoot;
  for(const part of relative(qaRoot,target).split(sep)){
    current=join(current,part);
    let stat;
    try{stat=await lstat(current);}catch(error){if(error.code==='ENOENT')return;throw error;}
    assert(!stat.isSymbolicLink(),'Output ancestor must not be a symlink/junction');
    assert(stat.isDirectory(),'Output ancestor must be a directory');
  }
}

/** Runs before importing a verifier, starting HTTP, or importing Playwright. */
export function validateRequest(r,now=Date.now()){
  assert.equal(r?.schema,SCHEMA,'Unknown request schema');
  assert.equal(r.allocation?.executionApproved,true,'Consumer disabled: no execution allocation');
  assert.equal(r.allocation?.reviewApproved,true,'Consumer disabled: review pending');
  assert.equal(r.supervision?.required,true,'External D410 supervisor is mandatory');
  assert.equal(r.supervision?.contractReviewed,true,'External supervisor contract is still pending');
  assert.equal(r.supervision?.wrapperPath,'qa/sxc-chord-render/optimized/supervisor.py');
  assert.equal(r.supervision?.budgetModulePath,'qa/sxc-chord-render/optimized/budget.mjs');
  for(const value of [r.supervision?.runId,r.supervision?.attempt])assert(typeof value==='string'&&/^[1-9][0-9]*$/.test(value),'Supervisor execution identity missing');
  assert.equal(r.build?.envelopeContractReviewed,true,'Producer envelope contract not frozen/reviewed');
  assert.equal(r.build?.route,'/office/','Only the actual hosted /office/ production route is supported');
  assert.equal(r.build?.outDir,'.local/chord380-optimized-office','Unknown producer output');
  assert.equal(r.build?.verifierPath,'scripts/writer-proefbuild.mjs','Unknown verifier');
  for(const value of [r.c2?.source,r.c2?.tree,r.qa?.source,r.qa?.tree,r.producer?.source,r.producer?.tree])assert(commit(value),'Missing exact commit/tree');
  for(const value of [r.qa?.filesSha256,r.producer?.wrapperSha256,r.producer?.reviewSha256,r.build?.receiptSha256,r.build?.envelopeSha256,r.build?.verifierSha256,r.supervision?.wrapperSha256,r.supervision?.budgetModuleSha256,r.supervision?.budgetSha256])assert(sha(value),'Missing SHA256 binding');
  assert.equal(r.qa?.filesPath,'qa/default-template27/optimized/consumer-files.json');
  for(const value of [r.build?.appRoot,r.producer?.root,r.output?.root])assert(typeof value==='string'&&isAbsolute(value),'Roots must be explicit absolute paths');
  for(const value of [r.producer?.wrapperPath,r.producer?.reviewPath,r.supervision?.wrapperPath])assert(typeof value==='string'&&value&&!isAbsolute(value)&&!value.split(/[\\/]/).includes('..'),'Unsafe producer/supervisor path');
  assert(r.build?.expectedEnvelope&&typeof r.build.expectedEnvelope==='object','Exact reviewed envelope missing');
  assert.equal(r.build.expectedEnvelope.schema,'chord380-optimized-office-build-v2','Unknown producer envelope schema');
  assert.equal(r.build.expectedEnvelope.variant,'office','Not a Suite output');
  assert(typeof r.allocation.nonce==='string'&&/^[a-f0-9]{32}$/.test(r.allocation.nonce),'Fresh nonce missing');
  assert(typeof r.allocation.reference==='string'&&r.allocation.reference.trim(),'Allocation reference missing');
  const expires=Date.parse(r.allocation.expiresAt);
  validateGlobalDeadlines(r.deadlines,now);
  assert.equal(expires,r.deadlines.uploadDeadlineEpochMs,'Expiry must equal shared job +20 minute upload cutoff');
  assert.equal(r.network?.liveFeedbackAllowed,false);assert.equal(r.network?.tauriAllowed,false);assert.equal(r.network?.serviceWorkersAllowed,false);
  assert.deepEqual(r.fixtures?.map(f=>f.module),['docx','xlsx','pptx']);
  for(const f of r.fixtures){assert.equal(f.path,`docs/tests/default-template27-20261130/retained/browser-7/source.${f.module}`);assert(sha(f.sha256)&&Number.isSafeInteger(f.size)&&f.size>0);}
  return r;
}

export async function inspectOutput(directory){
  const files={},entries=[];
  async function visit(dir,prefix=''){
    const info=await lstat(dir);assert(info.isDirectory()&&!info.isSymbolicLink(),'Output directory must not be a symlink');
    for(const item of (await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){
      const name=prefix+item.name,target=join(dir,item.name),stat=await lstat(target);
      assert(!stat.isSymbolicLink(),'Output symlink forbidden');
      if(stat.isDirectory()){entries.push({path:name,type:'directory'});await visit(target,name+'/');}
      else {assert(stat.isFile(),'Output must contain only regular files/directories');const bytes=await readFile(target);const hash=sha256(bytes);files[name]=hash;entries.push({path:name,type:'file',size:bytes.length,sha256:hash});}
    }
  }
  await visit(directory);assert(files['index.html'],'Missing production index.html');return {files,entries};
}

/** One authoritative verifier, imported only after its exact bytes are pinned. */
export async function verifyInputs(r,qaRoot){
  validateRequest(r);
  qaRoot=await realpath(qaRoot);const appRoot=await realpath(r.build.appRoot),producerRoot=await realpath(r.producer.root);
  assert(process.env.CHORD380_APP_ROOT,'Supervisor application root required');
  assert.equal(await realpath(process.env.CHORD380_APP_ROOT),appRoot,'Consumer AppRoot differs from shared supervisor AppRoot');
  assert(appRoot!==qaRoot&&!below(appRoot,qaRoot)&&!below(qaRoot,appRoot),'AppRoot and QAroot must be separate trees');
  const output=resolve(r.output.root);assert(below(resolve(qaRoot,'.local'),output),'Output must be inside own QA .local');
  await lstat(output).then(()=>fail('Output already exists; no overwrite/reuse'),e=>{if(e.code!=='ENOENT')throw e;});
  for(const [root,pin] of [[qaRoot,r.qa],[appRoot,r.c2],[producerRoot,r.producer]]){
    assert.equal(git(root,'status','--porcelain'),'','Pinned source is dirty');assert.equal(git(root,'rev-parse','HEAD'),pin.source,'HEAD pin mismatch');assert.equal(git(root,'rev-parse','HEAD^{tree}'),pin.tree,'Tree pin mismatch');
  }
  const manifestBytes=await readFile(join(qaRoot,r.qa.filesPath));assert.equal(sha256(manifestBytes),r.qa.filesSha256,'QA manifest changed');
  const manifest=JSON.parse(manifestBytes);assert.equal(manifest.schema,'default-template27-optimized-files-v1');
  assert.deepEqual(Object.keys(manifest.files).sort(),['budget.mjs','budget.test.mjs','cases.mjs','contract.mjs','contract.test.mjs','dependencies.mjs','dependencies.test.mjs','oracles.mjs','oracles.test.mjs','request.disabled.json','run.mjs','supervision.mjs','supervision.test.mjs'].map(name=>'qa/default-template27/optimized/'+name).sort(),'Incomplete QA manifest');
  for(const [file,hash] of Object.entries(manifest.files)){assert(file.startsWith('qa/default-template27/optimized/')&&!file.split('/').includes('..')&&sha(hash));assert.equal(sha256(await readFile(join(qaRoot,file))),hash,'QA helper changed: '+file);}
  const wrapper=await readFile(join(producerRoot,r.producer.wrapperPath)),review=await readFile(join(producerRoot,r.producer.reviewPath));
  assert.equal(sha256(wrapper),r.producer.wrapperSha256,'Producer wrapper changed');assert.equal(sha256(review),r.producer.reviewSha256,'Producer review changed');
  assert.equal(sha256(await readFile(join(producerRoot,r.supervision.wrapperPath))),r.supervision.wrapperSha256,'External supervisor source changed');
  const budgetModulePath=join(producerRoot,r.supervision.budgetModulePath);
  assert.equal(sha256(await readFile(budgetModulePath)),r.supervision.budgetModuleSha256,'Shared producer budget module changed');
  const sharedBudget=await import(pathToFileURL(budgetModulePath).href);
  assert.equal(typeof sharedBudget.loadClock,'function');assert.equal(typeof sharedBudget.markCleanup,'function');
  const supervisorBudget=await sharedBudget.loadClock({source:r.c2.source,tree:r.c2.tree,harnessSource:r.producer.source,harnessTree:r.producer.tree,runId:r.supervision.runId,attempt:r.supervision.attempt,budgetSha256:r.supervision.budgetSha256},sha256);
  assert.equal(supervisorBudget.clock.profile,'joint20');
  const outDir=join(appRoot,r.build.outDir),receiptPath=outDir+'.build.json',envelopePath=outDir+'.office-envelope.json';
  const receiptBytes=await readFile(receiptPath),envelopeBytes=await readFile(envelopePath),verifierPath=join(appRoot,r.build.verifierPath);
  assert.equal(sha256(receiptBytes),r.build.receiptSha256);assert.equal(sha256(envelopeBytes),r.build.envelopeSha256);assert.equal(sha256(await readFile(verifierPath)),r.build.verifierSha256);
  const envelope=JSON.parse(envelopeBytes);assert.deepEqual(envelope,r.build.expectedEnvelope,'Unreviewed producer envelope fields');
  assert.equal(envelope.schema,'chord380-optimized-office-build-v2');assert.equal(envelope.variant,'office');assert.equal(envelope.route,r.build.route);assert.equal(envelope.source,r.c2.source);assert.equal(envelope.tree,r.c2.tree);assert.deepEqual(envelope.producer,{source:r.producer.source,tree:r.producer.tree});assert.equal(envelope.receiptSha256,r.build.receiptSha256);assert.equal(envelope.wrapperSha256,r.producer.wrapperSha256);assert.equal(envelope.builderSha256,r.build.verifierSha256);
  // Import cannot enter the CLI build branch: argv[1] is this consumer, not the verifier.
  const verifier=await import(pathToFileURL(verifierPath).href);
  const receipt=await verifier.verifyBuildReceipt({outDir,route:r.build.route,receiptPath,cwd:appRoot});
  const before=await inspectOutput(outDir);assert.deepEqual(before.files,receipt.files,'Own inventory disagrees with authoritative verifier');
  const fixtures=[];for(const f of r.fixtures){const file=join(qaRoot,f.path),bytes=await readFile(file);assert.equal(bytes.length,f.size);assert.equal(sha256(bytes),f.sha256);fixtures.push({...f,file,bytes});}
  return {qaRoot,appRoot,producerRoot,outDir,output,receiptPath,receipt,envelope,before,fixtures,verifier,supervisorBudget,markSupervisorCleanup:sharedBudget.markCleanup};
}
