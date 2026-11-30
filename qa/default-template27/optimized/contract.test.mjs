import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,mkdir,writeFile,symlink,rm} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {validateRequest,inspectOutput,below,assertOutputParents} from './contract.mjs';
import {assertNotesHistoryReady,assertNotesHistoryAfter} from './cases.mjs';
const closed=JSON.parse(await readFile(new URL('./request.disabled.json',import.meta.url)));
const now=Date.parse('2026-11-30T11:00:00Z');
function request(){
  const r=structuredClone(closed);
  r.allocation={executionApproved:true,reviewApproved:true,reference:'SYNTHETIC-CONTRACT-ONLY-NOT-AN-ALLOCATION',nonce:'1'.repeat(32),expiresAt:new Date(now+10*60000).toISOString()};
  for(const section of ['c2','qa','producer']){r[section].source='a'.repeat(40);r[section].tree='b'.repeat(40);}
  for(const [section,keys]of [['qa',['filesSha256']],['producer',['wrapperSha256','reviewSha256']],['build',['receiptSha256','envelopeSha256','verifierSha256']]])for(const key of keys)r[section][key]='c'.repeat(64);
  r.deadlines={jobStartEpochMs:now-10*60000,workDeadlineEpochMs:now+7*60000,cleanupDeadlineEpochMs:now+9*60000,uploadDeadlineEpochMs:now+10*60000};r.supervision={required:true,contractReviewed:true,wrapperPath:'qa/sxc-chord-render/optimized/supervisor.py',wrapperSha256:'d'.repeat(64),budgetModulePath:'qa/sxc-chord-render/optimized/budget.mjs',budgetModuleSha256:'e'.repeat(64),budgetSha256:'f'.repeat(64),runId:'1',attempt:'1'};
  r.producer.root=resolve('.local/fake-producer');r.producer.wrapperPath='qa/fake-wrapper.mjs';r.producer.reviewPath='qa/fake-review.json';
  r.build.appRoot=resolve('.local/fake-app');r.output.root=resolve('.local/fake-output');r.build.envelopeContractReviewed=true;r.build.expectedEnvelope={schema:'chord380-optimized-office-build-v2',variant:'office'};
  return r;
}
test('closed committed template refuses before verifier/server/browser/output',()=>{
  assert.throws(()=>validateRequest(closed,now),/disabled/);
  const result=spawnSync(process.execPath,['qa/default-template27/optimized/run.mjs','qa/default-template27/optimized/request.disabled.json'],{encoding:'utf8'});
  assert.equal(result.status,3);assert.match(result.stderr,/NOT_STARTED: Consumer disabled/);
});
test('synthetic complete request shape validates but never executes',()=>assert.equal(validateRequest(request(),now).schema,closed.schema));
for(const [name,change]of [
  ['no allocation',r=>r.allocation.executionApproved=false],['no review',r=>r.allocation.reviewApproved=false],
  ['supervisor pending',r=>r.supervision.contractReviewed=false],['supervisor optional',r=>r.supervision.required=false],['work time uplift',r=>r.deadlines.workDeadlineEpochMs++],['cleanup time uplift',r=>r.deadlines.cleanupDeadlineEpochMs++],
  ['envelope pending',r=>r.build.envelopeContractReviewed=false],['unknown envelope schema',r=>r.build.expectedEnvelope.schema='unknown'],
  ['not Suite',r=>r.build.expectedEnvelope.variant='writer'],['wrong route',r=>r.build.route='/'],
  ['missing C2 pin',r=>r.c2.source=null],['missing helper hash',r=>r.qa.filesSha256=null],
  ['expired',r=>r.allocation.expiresAt=new Date(now-1).toISOString()],['unbounded expiry',r=>r.allocation.expiresAt=new Date(now+21*60000).toISOString()],
  ['nonce missing',r=>r.allocation.nonce=null],['feedback allowed',r=>r.network.liveFeedbackAllowed=true],
  ['serviceworker allowed',r=>r.network.serviceWorkersAllowed=true],['Tauri allowed',r=>r.network.tauriAllowed=true],
  ['escaping producer path',r=>r.producer.wrapperPath='../outside.mjs'],['foreign fixture',r=>r.fixtures[0].path='source.docx'],
  ['wrong module order',r=>r.fixtures.reverse()],
])test('reject '+name,()=>{const r=request();change(r);assert.throws(()=>validateRequest(r,now));});
test('path containment does not accept sibling-prefix or root itself',()=>{const root=resolve('.local/qa');assert(below(root,join(root,'output')));assert(!below(root,root));assert(!below(root,root+'-other'));assert(!below(root,resolve(root,'../outside')));});
test('own inventory measures types/sizes/hashes and catches missing/extra/changed',async()=>{
  await mkdir('.local',{recursive:true});const root=await mkdtemp(resolve('.local/default27-contract-'));
  try{await writeFile(join(root,'index.html'),'<html>synthetic only</html>');await mkdir(join(root,'assets'));await writeFile(join(root,'assets/a.js'),'export const value=1;');
    const initial=await inspectOutput(root);assert.equal(initial.entries.find(e=>e.path==='assets/a.js').size,21);
    await writeFile(join(root,'assets/a.js'),'changed');assert.notDeepEqual((await inspectOutput(root)).files,initial.files);
    await writeFile(join(root,'extra.js'),'extra');assert(Object.hasOwn((await inspectOutput(root)).files,'extra.js'));
    await rm(join(root,'assets/a.js'));assert(!Object.hasOwn((await inspectOutput(root)).files,'assets/a.js'));
  }finally{assert(below(resolve('.local'),root),'Own temporary cleanup must remain inside QA .local');await rm(root,{recursive:true});}
});
test('own inventory rejects symlink/junction rather than following it',async t=>{
  await mkdir('.local',{recursive:true});const root=await mkdtemp(resolve('.local/default27-link-'));
  try{await writeFile(join(root,'index.html'),'synthetic');await mkdir(join(root,'target'));
    try{await symlink(join(root,'target'),join(root,'linked'),process.platform==='win32'?'junction':'dir');}catch(error){if(['EPERM','EACCES','ENOTSUP'].includes(error.code)){t.skip('Host did not permit own symlink/junction creation');return;}throw error;}
    await assert.rejects(inspectOutput(root),/symlink/);
  }finally{assert(below(resolve('.local'),root),'Own temporary cleanup must remain inside QA .local');await rm(root,{recursive:true});}
});
test('fresh QA output permits absent .local but rejects ancestor links',async t=>{
  await mkdir('.local',{recursive:true});const root=await mkdtemp(resolve('.local/default27-output-'));
  try{
    await assertOutputParents(root,join(root,'.local','fresh'));
    await mkdir(join(root,'other'));
    try{await symlink(join(root,'other'),join(root,'.local'),process.platform==='win32'?'junction':'dir');}catch(error){if(['EPERM','EACCES','ENOTSUP'].includes(error.code)){t.skip('Host did not permit own symlink/junction creation');return;}throw error;}
    await assert.rejects(assertOutputParents(root,join(root,'.local','fresh')),/symlink/);
  }finally{assert(below(resolve('.local'),root),'Own temporary cleanup must remain inside QA .local');await rm(root,{recursive:true});}
});
const notesReady=()=>({modalOpen:false,focused:true,editable:true,readOnly:false,historyEnabled:true,text:'C2DEFAULT27_EDIT'});
test('notes history precondition accepts exact observed focused editable notes route',()=>{
  assert.doesNotThrow(()=>assertNotesHistoryReady(notesReady(),'C2DEFAULT27_EDIT'));
  assert.doesNotThrow(()=>assertNotesHistoryAfter({...notesReady(),text:''},''));
});
for(const [key,value]of [['modalOpen',true],['focused',false],['editable',false],['readOnly',true],['historyEnabled',false],['text','stale or another target']]){
  test('notes history refuses pre-key state '+key,()=>assert.throws(()=>assertNotesHistoryReady({...notesReady(),[key]:value},'C2DEFAULT27_EDIT')));
}
test('notes history unchanged marker cannot pass Undo even with correct focus',()=>assert.throws(()=>assertNotesHistoryAfter(notesReady(),''),/exact DOM target/));
test('notes history wrong focus/read-only cannot pass a coincidentally matching target',()=>{
  for(const change of [{focused:false},{editable:false},{readOnly:true}])assert.throws(()=>assertNotesHistoryAfter({...notesReady(),text:'',...change},''));
});
