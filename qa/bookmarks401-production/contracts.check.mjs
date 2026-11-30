import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {zipSync,strToU8,unzipSync,strFromU8} from 'fflate';
import {assertSourceShape} from './cases.mjs';
import {hash,validateRequest,verifyBundle,qualifyOrigin,SOURCE,TREE,RUNTIME_FILES} from './contracts.mjs';
const pins=JSON.parse(readFileSync(new URL('./pins.json',import.meta.url)));
const sourceFixture=readFileSync(new URL('../../docs/tests/bookmarks-401-20261130/source.docx',import.meta.url));
test('retained fixture table/rows/cells/bold profile qualifies without app input',()=>assertSourceShape(sourceFixture));
test('lost bold control is rejected',()=>{const parts=unzipSync(sourceFixture);parts['word/document.xml']=strToU8(strFromU8(parts['word/document.xml']).replace('<w:b/>',''));assert.throws(()=>assertSourceShape(zipSync(parts)),/bold control/);});
function baseRequest(){
  const now=Date.now();return {schema:'bookmarks401-c2-production-v1',executionApproved:true,reviewApproved:true,source:SOURCE,tree:TREE,version:'2026.48.2',route:'/office/',hostPlatform:'linux',reference:'synthetic-contract-only',nonce:'0'.repeat(32),startedAtMs:now-1,deadlineMs:now+599000,reviewReceiptSha256:'1'.repeat(64),qaSource:'a'.repeat(40),qaTree:'b'.repeat(40),qaFileSha256:Object.fromEntries(RUNTIME_FILES.map(p=>[p,'c'.repeat(64)])),output:'.local/synthetic-only',origin:{runId:1,jobId:2,attempt:1,workflowHead:'2'.repeat(40),workflowPath:'.github/workflows/joint.yml',jobName:'joint',artifactId:3,artifactName:'synthetic-output',archiveBytes:100,archiveSha256:'3'.repeat(64)},bundle:{archivePath:'synthetic.zip',directory:'synthetic-output',receiptPath:'receipt.json',envelopePath:'envelope.json',receiptMember:'office.build.json',envelopeMember:'office.envelope.json',outputMember:'office',receiptSha256:'4'.repeat(64),envelopeSha256:'5'.repeat(64),builderSha256:pins.builderSha256,lockSha256:pins.lockSha256},expectedEnvelope:{schema:'chord380-optimized-office-build-v2',variant:'office',route:'/office/',source:SOURCE,tree:TREE,producer:pins.producer,execution:{runId:'1',attempt:'1',workflowHead:'2'.repeat(40),workflowRef:'OpenAEC-Foundation/open-office-studio/.github/workflows/joint.yml@refs/heads/synthetic',jobName:'joint'},allocationSha256:'6'.repeat(64),budgetSha256:'7'.repeat(64),receiptSha256:'4'.repeat(64),wrapperSha256:pins.wrapperSha256,builderSha256:pins.builderSha256,scope:'Separate reviewed QA producer; exact C2 Suite frontend only'}};
}
function request(){return {...baseRequest(),pythonExecutable:path.resolve('synthetic-python-executable'),pythonSha256:'f'.repeat(64)};}
test('complete synthetic request passes only the pure shape gate',()=>assert.equal(validateRequest(request()).source,SOURCE));
test('explicit Windows headless allocation is admitted by the same contract',()=>{const r=request();r.hostPlatform='win32';assert.equal(validateRequest(r).hostPlatform,'win32');});
for(const [name,change] of [
  ['disabled',r=>{r.executionApproved=false;}],['stale source',r=>{r.source='0'.repeat(40);}],
  ['hypothetical envelope',r=>{r.expectedEnvelope=null;}],['another variant',r=>{r.expectedEnvelope.variant='writer';}],
  ['deadline uplift',r=>{r.deadlineMs=r.startedAtMs+600001;}],['wrong envelope attempt',r=>{r.expectedEnvelope.execution.attempt='2';}],
  ['unallocated host',r=>{r.hostPlatform='darwin';}],['Python PATH alias',r=>{r.pythonExecutable='python3';}],['unqualified Python bytes',r=>{r.pythonSha256=null;}],
])test(`reject ${name}`,()=>{const r=request();change(r);assert.throws(()=>validateRequest(r));});
test('pending CLI stops before creating any browser/server/output',()=>{
  const file=fileURLToPath(new URL('./request.pending.json',import.meta.url)),raw=readFileSync(file);
  const result=spawnSync(process.execPath,[fileURLToPath(new URL('./supervisor.mjs',import.meta.url)),file,hash(raw)],{encoding:'utf8'});
  assert.notEqual(result.status,0);assert.match(result.stderr,/Disabled: actual output/);
});
async function fixture(action){
  const temp=await fs.mkdtemp(path.join(os.tmpdir(),'bookmarks401-production-'));assert(path.resolve(temp).startsWith(path.resolve(os.tmpdir())+path.sep+'bookmarks401-production-'));
  try{
    const r=request(),dir=path.join(temp,'output');await fs.mkdir(dir);const html='<title>Open Office Studio · OpenAEC</title>',js='/* synthetic guard fixture, no app */';
    await fs.writeFile(path.join(dir,'index.html'),html);await fs.writeFile(path.join(dir,'app.js'),js);
    const receipt={schemaVersion:1,source:SOURCE,tree:TREE,route:'/office/',base:'./',outDir:'.local/chord380-optimized-office',builder:pins.builderSha256,lockSha256:pins.lockSha256,createdAt:'2026-11-30T12:00:30Z',files:{'index.html':hash(html),'app.js':hash(js)}};
    const raw=JSON.stringify(receipt);r.bundle.directory=dir;r.bundle.receiptPath=path.join(temp,'receipt.json');r.bundle.envelopePath=path.join(temp,'envelope.json');r.bundle.receiptSha256=hash(raw);r.expectedEnvelope.receiptSha256=hash(raw);
    const envelope=JSON.stringify(r.expectedEnvelope);r.bundle.envelopeSha256=hash(envelope);await fs.writeFile(r.bundle.receiptPath,raw);await fs.writeFile(r.bundle.envelopePath,envelope);
    await action(r,dir);
  }finally{assert(path.resolve(temp).startsWith(path.resolve(os.tmpdir())+path.sep+'bookmarks401-production-'));await fs.rm(temp,{recursive:true,force:true});}
}
test('entire synthetic inventory/receipt/envelope qualifies',()=>fixture(async r=>assert.equal((await verifyBundle(r)).receipt.source,SOURCE)));
for(const [name,change] of [
  ['changed asset',(r,d)=>fs.writeFile(path.join(d,'app.js'),'changed')],
  ['extra asset',(r,d)=>fs.writeFile(path.join(d,'extra.js'),'extra')],
  ['missing asset',(r,d)=>fs.unlink(path.join(d,'app.js'))],
  ['borrowed receipt',r=>fs.appendFile(r.bundle.receiptPath,' ')],
  ['changed envelope',r=>fs.appendFile(r.bundle.envelopePath,' ')],
])test(`reject ${name}`,()=>fixture(async(r,d)=>{await change(r,d);await assert.rejects(()=>verifyBundle(r));}));
function origin(r){return {run:{id:1,run_attempt:1,head_sha:r.origin.workflowHead,path:r.origin.workflowPath,head_branch:'synthetic'},job:{id:2,run_id:1,run_attempt:1,head_sha:r.origin.workflowHead,name:'joint',status:'completed',conclusion:'success',started_at:'2026-11-30T12:00:00Z',completed_at:'2026-11-30T12:02:00Z'},artifact:{id:3,name:r.origin.artifactName,expired:false,workflow_run:{id:1,head_sha:r.origin.workflowHead,repository_id:1427673882},size_in_bytes:100,digest:`sha256:${r.origin.archiveSha256}`,created_at:'2026-11-30T12:01:59Z'}};}
test('selected successful producer origin qualifies',()=>{const r=request();assert.equal(qualifyOrigin(r,origin(r)).artifact.id,3);});
for(const [name,change] of [
  ['another attempt',o=>{o.job.run_attempt=2;}],['stale artifact',o=>{o.artifact.created_at='2026-11-29T12:00:00Z';}],
  ['wrong workflow source',o=>{o.artifact.workflow_run.head_sha='0'.repeat(40);}],['failed joint job',o=>{o.job.conclusion='failure';}],
])test(`reject ${name}`,()=>{const r=request(),o=origin(r);change(o);assert.throws(()=>qualifyOrigin(r,o));});
for(const badName of [null,'office/APP.js','../escape.js'])test(`read-only whole ZIP audit ${badName??'valid control'}`,()=>fixture(async r=>{
  const entries={};for(const name of ['index.html','app.js'])entries['office/'+name]=new Uint8Array(await fs.readFile(path.join(r.bundle.directory,name)));
  entries[r.bundle.receiptMember]=new Uint8Array(await fs.readFile(r.bundle.receiptPath));entries[r.bundle.envelopeMember]=new Uint8Array(await fs.readFile(r.bundle.envelopePath));
  if(badName)entries[badName]=strToU8('synthetic bad member');
  const archive=zipSync(entries);r.bundle.archivePath=path.join(path.dirname(r.bundle.receiptPath),'bundle.zip');await fs.writeFile(r.bundle.archivePath,archive);r.origin.archiveBytes=archive.length;r.origin.archiveSha256=hash(archive);
  const file=path.join(path.dirname(r.bundle.receiptPath),'request.json');await fs.writeFile(file,JSON.stringify(r));
  const result=spawnSync(process.env.B401_TEST_PYTHON??'python3',['-B',fileURLToPath(new URL('./verify-archive.py',import.meta.url)),file],{encoding:'utf8'});
  assert(!result.error,String(result.error));if(badName)assert.notEqual(result.status,0);else{assert.equal(result.status,0,result.stderr);assert.equal(JSON.parse(result.stdout).completeArchiveVerified,true);}
}));
