import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import path from 'node:path';
export const SOURCE='fe4796f778524115e3769fcb88059b0588684d52',TREE='51d9867740b7cafc461dd9729d336f4c52001d9b';
export const QA_ROOT='qa/bookmarks401-production/';
export const RUNTIME_FILES=['contracts.mjs','pins.json','cases.mjs','runner.mjs','supervisor.mjs','verify-archive.py'].map(p=>QA_ROOT+p).concat(['scripts/windows-bookmarks-oracle-20261130.mjs','scripts/windows-saveas-budget-20261130.mjs']);
const pins=JSON.parse(readFileSync(new URL('./pins.json',import.meta.url)));
export const hash=b=>createHash('sha256').update(b).digest('hex');
const digest=v=>assert.match(v??'',/^[a-f0-9]{64}$/);
export function validateRequest(r,now=Date.now()){
  assert.equal(r.schema,'bookmarks401-c2-production-v1');
  assert.equal(r.executionApproved,true,'Disabled: actual output/review/allocation required');assert.equal(r.reviewApproved,true);
  assert.equal(r.source,SOURCE);assert.equal(r.tree,TREE);assert.equal(r.version,'2026.48.2');assert.equal(r.route,'/office/');
  assert(['linux','win32'].includes(r.hostPlatform),'Only explicitly allocated Linux/Windows headless hosts');
  assert(typeof r.pythonExecutable==='string'&&path.isAbsolute(r.pythonExecutable),'Explicit qualified Python executable; no PATH/Store alias');digest(r.pythonSha256);
  assert.match(r.nonce??'',/^[a-f0-9]{32}$/);assert(r.reference);
  assert(typeof r.output==='string'&&r.output.length);
  assert.match(r.qaSource??'',/^[a-f0-9]{40}$/);assert.match(r.qaTree??'',/^[a-f0-9]{40}$/);
  for(const file of RUNTIME_FILES)digest(r.qaFileSha256?.[file]);
  assert(Number.isSafeInteger(r.startedAtMs)&&Number.isSafeInteger(r.deadlineMs));
  assert(r.startedAtMs<=now&&r.deadlineMs>now+30000&&r.deadlineMs-r.startedAtMs<=600000,'One absolute ten-minute allocation including cleanup');
  for(const k of ['runId','jobId','attempt','artifactId','archiveBytes'])assert(Number.isSafeInteger(r.origin[k])&&r.origin[k]>0,k);
  assert.equal(r.origin.attempt,1);assert.match(r.origin.workflowHead??'',/^[a-f0-9]{40}$/);
  assert(r.origin.workflowPath&&r.origin.jobName&&r.origin.artifactName);digest(r.origin.archiveSha256);
  assert(r.bundle.archivePath&&r.bundle.directory&&r.bundle.receiptPath&&r.bundle.envelopePath);
  for(const k of ['receiptMember','envelopeMember','outputMember'])safeMember(r.bundle[k]);
  for(const k of ['receiptSha256','envelopeSha256','builderSha256','lockSha256'])digest(r.bundle[k]);
  const e=r.expectedEnvelope;assert(e,'No hypothetical/missing producer envelope acceptance');
  assert.equal(e.schema,'chord380-optimized-office-build-v2');assert.equal(e.variant,'office');assert.equal(e.route,'/office/');
  assert.equal(e.source,SOURCE);assert.equal(e.tree,TREE);assert.equal(e.receiptSha256,r.bundle.receiptSha256);assert.equal(e.builderSha256,r.bundle.builderSha256);
  assert.match(e.producer?.source??'',/^[a-f0-9]{40}$/);assert.match(e.producer?.tree??'',/^[a-f0-9]{40}$/);
  assert.equal(e.execution.runId,String(r.origin.runId));assert.equal(e.execution.attempt,String(r.origin.attempt));assert.equal(e.execution.workflowHead,r.origin.workflowHead);
  assert.equal(e.execution.jobName,r.origin.jobName);assert(e.execution.workflowRef);
  for(const k of ['allocationSha256','budgetSha256','wrapperSha256'])digest(e[k]);
  assert.equal(e.scope,'Separate reviewed QA producer; exact C2 Suite frontend only');
  digest(r.reviewReceiptSha256);return r;
}
export async function verifyQa(r){
  assert.match(r.qaSource??'',/^[a-f0-9]{40}$/);assert.match(r.qaTree??'',/^[a-f0-9]{40}$/);
  const root=new URL('../../',import.meta.url);
  for(const file of RUNTIME_FILES){digest(r.qaFileSha256?.[file]);assert.equal(hash(await fs.readFile(new URL(file,root))),r.qaFileSha256[file],`Executed reviewed QA bytes: ${file}`);}
}
export function safeMember(name){
  assert(typeof name==='string'&&name.length&&!name.includes('\\')&&!name.includes(':')&&!name.includes('\0'));
  assert(!name.startsWith('/')&&name.split('/').every(p=>p&&p!=='.'&&p!=='..'),'Safe relative archive member');return name;
}
export async function regularPath(file){
  const full=path.resolve(file);let at=path.parse(full).root;
  for(const part of full.slice(at.length).split(path.sep).filter(Boolean)){at=path.join(at,part);assert(!(await fs.lstat(at)).isSymbolicLink(),'No symlink ancestor or file');}
  return full;
}
export async function inventory(root,check=()=>{}){
  root=await regularPath(root);assert((await fs.lstat(root)).isDirectory());const files={},seen=new Set();
  async function walk(dir,prefix=''){
    for(const entry of await fs.readdir(dir,{withFileTypes:true})){
      check();assert(!entry.isSymbolicLink());const file=path.join(dir,entry.name),name=prefix+entry.name;
      safeMember(name);assert(!seen.has(name.toLowerCase()),'Case-colliding member');seen.add(name.toLowerCase());
      if(entry.isDirectory())await walk(file,name+'/');else{assert(entry.isFile());files[name]=hash(await fs.readFile(file));}
    }
  }await walk(root);assert(files['index.html']);return files;
}
export async function verifyBundle(r,check=()=>{}){
  const receiptPath=await regularPath(r.bundle.receiptPath),envelopePath=await regularPath(r.bundle.envelopePath);
  const rawReceipt=await fs.readFile(receiptPath),rawEnvelope=await fs.readFile(envelopePath);
  assert.equal(hash(rawReceipt),r.bundle.receiptSha256);assert.equal(hash(rawEnvelope),r.bundle.envelopeSha256);
  const receipt=JSON.parse(rawReceipt),envelope=JSON.parse(rawEnvelope);
  assert.deepEqual(envelope,r.expectedEnvelope,'Entire actual office envelope must match the reviewed frozen binding');
  assert.equal(receipt.schemaVersion,1);assert.equal(receipt.source,SOURCE);assert.equal(receipt.tree,TREE);
  assert.equal(receipt.route,'/office/');assert.equal(receipt.base,'./');assert.equal(receipt.outDir,'.local/chord380-optimized-office');
  assert.equal(receipt.builder,r.bundle.builderSha256);assert.equal(receipt.lockSha256,r.bundle.lockSha256);assert(Number.isFinite(Date.parse(receipt.createdAt)));
  assert.equal(receipt.builder,pins.builderSha256);assert.equal(receipt.lockSha256,pins.lockSha256);
  assert.deepEqual(envelope.producer,pins.producer);assert.equal(envelope.wrapperSha256,pins.wrapperSha256);
  for(const [name,sha] of Object.entries(receipt.files)){safeMember(name);digest(sha);}
  assert.deepEqual(await inventory(r.bundle.directory,check),receipt.files,'Entire production byte inventory, no extras/missing/changed assets');
  const html=await fs.readFile(path.join(r.bundle.directory,'index.html'),'utf8');
  assert(html.includes('<title>Open Office Studio · OpenAEC</title>'),'Actual Suite HTML identity');
  assert(!html.includes('/@vite/client')&&!html.includes('/src/'),'No Vite development/source route');
  return {receipt,envelope,receiptSha256:hash(rawReceipt),envelopeSha256:hash(rawEnvelope),files:receipt.files};
}
export async function verifyOrigin(r,signal){
  const get=async suffix=>{
    const token=process.env.GH_TOKEN??process.env.GITHUB_TOKEN;
    const response=await fetch(`https://api.github.com/repos/OpenAEC-Foundation/open-office-studio/${suffix}`,{signal,headers:{Accept:'application/vnd.github+json',...(token?{Authorization:`Bearer ${token}`}:{})}});
    assert.equal(response.status,200);return response.json();
  };
  const [run,job,artifact]=await Promise.all([get(`actions/runs/${r.origin.runId}/attempts/${r.origin.attempt}`),get(`actions/jobs/${r.origin.jobId}`),get(`actions/artifacts/${r.origin.artifactId}`)]);
  return qualifyOrigin(r,{run,job,artifact});
}
export function qualifyOrigin(r,{run,job,artifact}){
  assert.equal(run.id,r.origin.runId);assert.equal(run.run_attempt,r.origin.attempt);assert.equal(run.head_sha,r.origin.workflowHead);assert.equal(run.path,r.origin.workflowPath);
  assert.equal(job.run_id,run.id);assert.equal(job.run_attempt,r.origin.attempt);assert.equal(job.head_sha,run.head_sha);assert.equal(job.name,r.origin.jobName);
  assert.equal(job.status,'completed');assert.equal(job.conclusion,'success','Failed joint jobs require separate actual-input qualification; no silent borrowing');
  assert.equal(r.expectedEnvelope.execution.workflowRef,`OpenAEC-Foundation/open-office-studio/${run.path}@refs/heads/${run.head_branch}`);
  assert.equal(artifact.id,r.origin.artifactId);assert.equal(artifact.name,r.origin.artifactName);assert.equal(artifact.expired,false);
  assert.equal(artifact.workflow_run.id,run.id);assert.equal(artifact.workflow_run.head_sha,run.head_sha);assert.equal(artifact.workflow_run.repository_id,1427673882);
  assert.equal(artifact.size_in_bytes,r.origin.archiveBytes);assert.equal(artifact.digest,`sha256:${r.origin.archiveSha256}`);
  assert(Date.parse(artifact.created_at)>=Date.parse(job.started_at)&&Date.parse(artifact.created_at)<=Date.parse(job.completed_at));
  return {run,job,artifact};
}
