/** Fixed APP C and a separate QA-only child of original main. */
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {sha256,APP_SOURCE,APP_TREE} from './authority.mjs';
export const QA_BASE='75cf4eaf6612afc769c03cad7110a9a363c304ca';
export const BASE='f7681531b1921820d84f06d5c2f50e32cb772f3f';
export const allowed=p=>p==='.github/workflows/office-tab-focus.yml'||['qa/mac-select-control-20261218/','qa/feature-round-20261218/','qa/navigator447-20261215/','qa/spreadsheet448-20261215/','qa/q4-448-runtime-20261215/'].some(d=>p.startsWith(d));
function runGit(cwd,args,{deadlineEpochMs=Date.now()+5000,input,maxBuffer=16*1024*1024}={}){const left=deadlineEpochMs-Date.now();assert(left>0,'Original source qualification clock');return execFileSync('git',args,{cwd,input,maxBuffer,timeout:Math.max(1,Math.min(5000,left)),killSignal:'SIGKILL',windowsHide:true});}
export const git=(cwd,...args)=>runGit(cwd,args).toString('utf8').trim();
export function tree(root,source,deadlineEpochMs){const result=new Map();for(const row of runGit(root,['ls-tree','-r','-z',source],{deadlineEpochMs}).toString().split('\0').filter(Boolean)){const at=row.indexOf('\t');assert(at>0);const file=row.slice(at+1);assert(!result.has(file));result.set(file,row.slice(0,at));}return result;}
export function decodeBlobs(raw,files){let at=0;const result=new Map();for(const file of files){const end=raw.indexOf(10,at);assert(end>=at,'Missing Git batch header');const header=raw.subarray(at,end).toString('ascii'),m=/^([a-f0-9]{40}) blob ([0-9]+)$/.exec(header);assert(m,'Expected complete Git blob');const size=Number(m[2]);assert(Number.isSafeInteger(size)&&size>=0&&size<=16*1024*1024);at=end+1;assert(at+size<raw.length&&raw[at+size]===10,'Truncated Git blob');assert(!result.has(file),'Duplicate batch input');result.set(file,raw.subarray(at,at+size));at+=size+1;}assert.equal(at,raw.length,'Unexpected Git batch bytes');return result;}
export function blobs(root,source,files,deadlineEpochMs){assert(/^[a-f0-9]{40}$/.test(source));assert(files.length>0&&files.length<=1000);for(const file of files)assert(file&&!/[\n\r\0]/.test(file));return decodeBlobs(runGit(root,['cat-file','--batch'],{deadlineEpochMs,input:files.map(p=>source+':'+p+'\n').join('')}),files);}
export function qualifyTrees(base,application,control,expectedAppChanges,qaBase=base){
 assert(base.size>0&&base.size<=30000&&application.size<=30000&&control.size<=30000);
 const expected=new Map(expectedAppChanges.map(x=>[x.path,x.object]));assert.equal(expected.size,7);
 const appChanges=[],qaChanges=[];let unchanged=0;
 for(const p of new Set([...base.keys(),...application.keys(),...control.keys(),...qaBase.keys()])){
  if(base.get(p)!==application.get(p)){assert(expected.has(p),`Unreviewed APP input: ${p}`);assert.equal(application.get(p),expected.get(p));appChanges.push(p);}
  if(qaBase.get(p)!==control.get(p)){assert(allowed(p)&&control.has(p),`QA changed/removed product input: ${p}`);assert(/^100(?:644|755) blob /.test(control.get(p)));qaChanges.push(p);}else unchanged++;
 }
 assert.deepEqual(appChanges.sort(),[...expected.keys()].sort());return{unchanged,qaChanges,appChanges,productChangedByQA:false};
}
export function assertTextCheckout(actual,canonical){assert(actual.equals(canonical)||actual.equals(Buffer.from(canonical.toString('utf8').replace(/\r?\n/g,'\r\n'))),'Checkout differs from canonical Git bytes/exact CRLF representation');}
export function assertConsumerBindings(bindings,r,canonical){
 const c=bindings.control;assert.equal(c?.ready,true,'Synthetic control source intake not closed');assert.equal(c.sha256,r.controlSha256);assert.equal(c.reviewSha256,r.controlReviewSha256);assert.equal(sha256(canonical(c.module)),c.sha256);assert.equal(sha256(canonical(c.retainedReview)),c.reviewSha256);assert.equal(sha256(canonical(c.module.replace(/control\.mjs$/,'files.json'))),c.manifestSha256);assert.equal(sha256(canonical(c.legacyReview.retainedReview)),c.legacyReview.sha256,'Preserved rejected87 review differs');
 for(const[kind,n]of[['navigator447','447'],['spreadsheet448','448']]){const b=bindings.consumers[kind];assert.equal(b.sha256,r['consumer'+n+'Sha256']);assert.equal(b.reviewSha256,r['consumer'+n+'ReviewSha256']);assert.equal(sha256(canonical(b.module)),b.sha256);assert.equal(sha256(canonical(b.retainedReview)),b.reviewSha256,'Exact independent review bytes required');if(b.baseReview)assert.equal(sha256(canonical(b.baseReview.retainedReview)),b.baseReview.sha256,'Preserved independent base review bytes required');}
}
export function qualifySources(appRoot,qaRoot,r,{deadlineEpochMs}={}){
 assert(Number.isFinite(deadlineEpochMs)&&Date.now()<deadlineEpochMs);
 const cmd=(root,...args)=>runGit(root,args,{deadlineEpochMs}).toString('utf8').trim();
 assert.equal(r.appSource,APP_SOURCE);assert.equal(r.appTree,APP_TREE);
 for(const[root,commit,expectedTree]of[[appRoot,r.appSource,r.appTree],[qaRoot,r.qaSource,r.qaTree]]){assert.equal(cmd(root,'rev-parse','HEAD'),commit);assert.equal(cmd(root,'rev-parse','HEAD^{tree}'),expectedTree);assert.equal(cmd(root,'status','--porcelain'),'','Source checkout must be clean');}
 const canonical=p=>runGit(qaRoot,['show',r.qaSource+':'+p],{deadlineEpochMs});
 const consumerAdmission=JSON.parse(canonical('qa/feature-round-20261218/bindings.json'));assert.equal(consumerAdmission.allocationDay,'2026-12-18');assert.equal(consumerAdmission.purpose,'feature448-select-control');assert.equal(consumerAdmission.runtimeReady,true,'Current-day consumer review/intake is not closed');assertConsumerBindings(consumerAdmission,r,canonical);
 const pins=JSON.parse(canonical('qa/feature-round-20261218/app-inputs.json'));assert.equal(pins.base,BASE);assert.equal(pins.source,APP_SOURCE);assert.equal(pins.tree,APP_TREE);
 const app=tree(appRoot,r.appSource,deadlineEpochMs),qa=tree(qaRoot,r.qaSource,deadlineEpochMs),result=qualifyTrees(tree(qaRoot,BASE,deadlineEpochMs),app,qa,pins.changes,tree(qaRoot,QA_BASE,deadlineEpochMs));
 const appBlobs=blobs(appRoot,r.appSource,pins.changes.map(e=>e.path),deadlineEpochMs);
 for(const e of pins.changes){const b=appBlobs.get(e.path);assert.equal(sha256(b),e.sha256);assert.equal(b.length,e.bytes);assertTextCheckout(readFileSync(path.join(appRoot,e.path)),b);}
 const appPackage=JSON.parse(blobs(appRoot,APP_SOURCE,['package.json'],deadlineEpochMs).get('package.json')),qaPackage=JSON.parse(canonical('package.json'));delete appPackage.version;delete qaPackage.version;assert.deepEqual(appPackage,qaPackage,'Only bound release version may differ; dependency/scripts must match');
 for(const p of['pnpm-lock.yaml','scripts/writer-proefbuild.mjs']){assert.equal(app.get(p),qa.get(p));assert.deepEqual(readFileSync(path.join(appRoot,p)),readFileSync(path.join(qaRoot,p)));}
 const q4Builder=readFileSync(path.join(qaRoot,'qa/q4-448-runtime-20261215/scripts/writer-proefbuild.mjs'));
 assert.equal(sha256(q4Builder),'473a26b8d77df82ad547cbe52fae355abb6ef2f5fb6e0498922b0af40914afe4');
 assert.deepEqual(readFileSync(path.join(appRoot,'scripts/writer-proefbuild.mjs')),q4Builder,'Private APP checkout must use canonical LF builder bytes before install/build/input');
 assert.equal(sha256(canonical('qa/navigator447-20261215/consumer.mjs')),r.consumer447Sha256);
 assert.equal(sha256(canonical('qa/spreadsheet448-20261215/consumer.mjs')),r.consumer448Sha256);
 const raw=canonical('qa/feature-round-20261218/manifest.json');assert.equal(sha256(raw),r.manifestSha256);
 const entries=JSON.parse(raw).inputs,qaBlobs=blobs(qaRoot,r.qaSource,entries.map(e=>e.path),deadlineEpochMs);
 for(const e of entries){const b=qaBlobs.get(e.path);assert.equal(sha256(b),e.sha256);assert.equal(b.length,e.bytes);if(e.text)assertTextCheckout(readFileSync(path.join(qaRoot,e.path)),b);else assert.deepEqual(readFileSync(path.join(qaRoot,e.path)),b);}
 return{...result,appSource:r.appSource,appTree:r.appTree,qaSource:r.qaSource,qaTree:r.qaTree,manifestSha256:r.manifestSha256,fullAppInputs:[...app].map(([file,object])=>({file,object}))};
}
