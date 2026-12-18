/** Single owned execution leaf. No application build/server/consumer is imported or run. */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import {loadPlan} from './plan.mjs';
import {checkClock,sha256} from './authority.mjs';
import {qualifySources} from './source.mjs';
import {resolveControlChromium} from './runtime-tools.mjs';
import {guardContext} from './network.mjs';
const root=path.resolve(fileURLToPath(new URL('../..',import.meta.url)));
const detail=e=>({name:e?.name,message:e?.message??String(e),stack:e?.stack??null});
export function controlBudget(plan){assert.equal(plan.caseKind,'macSelectControl');const workDeadlineMs=plan.workEndMs-30000,cleanupDeadlineMs=plan.workEndMs-10000;assert(workDeadlineMs>plan.firstStepAtMs&&cleanupDeadlineMs<plan.workEndMs);return{workDeadlineMs,cleanupDeadlineMs,check(){checkClock(plan);assert(Date.now()<workDeadlineMs,'Original control work deadline');}};}
export function qualifyControl(binding,module,review,request){assert.equal(binding?.ready,true,'Synthetic control intake disabled');assert.match(binding.module??'',/^qa\/[a-z0-9-]+\/[a-z0-9.-]+\.mjs$/);assert.match(binding.sha256??'',/^[a-f0-9]{64}$/);assert.match(binding.reviewSha256??'',/^[a-f0-9]{64}$/);assert.equal(binding.sha256,request.controlSha256);assert.equal(binding.reviewSha256,request.controlReviewSha256);assert.equal(sha256(module),binding.sha256);assert.equal(sha256(review),binding.reviewSha256);assert(typeof binding.expectedStatus==='string'&&binding.expectedStatus.length>0,'Fixed result contract not bound');}
async function bounded(promise,end){let timer;try{return await Promise.race([promise,new Promise((_,no)=>{timer=setTimeout(()=>no(Error('Original control cleanup deadline')),Math.max(1,end-Date.now()));})]);}finally{clearTimeout(timer);}}
async function main(appRoot){
 const plan=loadPlan();assert.equal(process.platform,'darwin');assert.equal(plan.caseKind,'macSelectControl');assert.equal(process.env.FEATURE_ROUND_ENTRY_PID,String(process.ppid));checkClock(plan,{minimumMs:5*60000});
 const output=path.join(root,'.local/feature-round-parent/select-control');await fs.mkdir(output,{recursive:false});
 const report={status:'RUNNING',purpose:plan.request.purpose,source:plan.request.appSource,qaSource:plan.request.qaSource,requestSha256:plan.requestSha256,firstStepAtMs:plan.firstStepAtMs,workEndMs:plan.workEndMs,appTest:'NOT_RUN',viteBuild:'NOT_RUN',server:'NOT_STARTED',nativeAcceptance:'NOT_RUN',cleanup:{contexts:false,browser:false},denied:[]};
 const contexts=[],pending=[];let browser,timer,cleanupStarted=false;
 try{
  report.sourceBefore=qualifySources(appRoot,root,plan.request,{deadlineEpochMs:plan.workEndMs});
  const bindings=JSON.parse(await fs.readFile(path.join(root,'qa/feature-round-20261218/bindings.json'))),binding=bindings.control;
  assert.equal(binding?.ready,true,'Synthetic control intake disabled');
  const module=await fs.readFile(path.join(root,binding.module)),review=await fs.readFile(path.join(root,binding.retainedReview));qualifyControl(binding,module,review,plan.request);
  const imported=await import(pathToFileURL(path.join(root,binding.module)));assert.equal(typeof imported.runMacSelectControl,'function');
  const require=createRequire(path.join(root,'package.json')),entry=require.resolve('playwright'),tools=resolveControlChromium(await import(pathToFileURL(entry)));report.tooling={path:entry,sha256:sha256(await fs.readFile(entry)),exportPath:tools.exportPath};
  const budget=controlBudget(plan);budget.check();browser=await tools.chromium.launch({headless:true,timeout:Math.max(1,Math.min(20000,budget.workDeadlineMs-Date.now()))});
  const create=browser.newContext.bind(browser);browser.newContext=async options=>{budget.check();assert(!cleanupStarted);const waiting=create({...options,serviceWorkers:'block'});pending.push(waiting);const context=await waiting;contexts.push(context);if(cleanupStarted){await context.close();throw Error('Late control context after cleanup');}await guardContext(context,null,report.denied);return context;};browser.newPage=async options=>(await browser.newContext(options)).newPage();
  timer=setTimeout(()=>{void browser.close().catch(e=>{report.deadlineCloseError=detail(e);});},Math.max(1,budget.workDeadlineMs-Date.now()));
  report.result=await imported.runMacSelectControl({browser,output:path.join(output,'case'),budget,allocation:{authorized:true,scope:'feature448-select-control',platform:process.platform,nonce:plan.request.nonce}});
  assert.equal(report.result?.status,binding.expectedStatus);assert.deepEqual(report.denied,[]);budget.check();report.status='PASS_SYNTHETIC_SELECT_CONTROL';
 }catch(e){report.status='FAIL_OR_INCOMPLETE';report.error=detail(e);}
 finally{
  cleanupStarted=true;clearTimeout(timer);const end=plan.workEndMs-10000;
  try{const outcomes=await bounded(Promise.allSettled(pending),end);assert(outcomes.every(x=>x.status==='fulfilled'),'Unresolved context creation');await bounded(Promise.all(contexts.map(c=>c.close())),end);report.cleanup.contexts=true;}catch(e){report.cleanup.contextsError=detail(e);}
  if(browser)try{await bounded(browser.close(),end);report.cleanup.browser=true;}catch(e){report.cleanup.browserError=detail(e);}else report.cleanup.browser=true;
  try{report.sourceAfter=qualifySources(appRoot,root,plan.request,{deadlineEpochMs:plan.workEndMs});assert.deepEqual(report.denied,[]);}catch(e){report.finalVerificationError=detail(e);report.status='FAIL_OR_INCOMPLETE';}
  report.finishedAtMs=Date.now();if(report.cleanup.contexts!==true||report.cleanup.browser!==true||report.finishedAtMs>=end)report.status='FAIL_OR_INCOMPLETE';
  await fs.writeFile(path.join(output,'report.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
 }if(report.status!=='PASS_SYNTHETIC_SELECT_CONTROL')process.exitCode=1;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){assert.equal(process.argv[2],'--run','DISABLED: explicit root allocation required');assert.equal(process.argv.length,4);await main(path.resolve(process.argv[3]));}
