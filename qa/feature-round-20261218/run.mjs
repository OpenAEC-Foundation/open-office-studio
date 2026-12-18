/** Explicit manual-only two-consumer, two-route browser parent. No import starts resources. */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {loadPlan} from './plan.mjs';
import {checkClock,sha256} from './authority.mjs';
import {qualifySources} from './source.mjs';
import {staticServer,guardContext} from './network.mjs';
import {resolveRuntimeTools,resourceLedger} from './runtime-tools.mjs';
import {superviseOwnCommand} from './own-command.mjs';
const qaRoot=path.resolve(fileURLToPath(new URL('../..',import.meta.url)));
const detail=e=>({name:e?.name,message:e?.message??String(e),stack:e?.stack??null});
const write=(p,x)=>fs.writeFile(p,JSON.stringify(x,null,2)+'\n',{flag:'wx'});
export const ROUND_PASS_STATUS='PASS_DIAGNOSTIC_SPREADSHEET448_MAC';
export function finishRoundProcess(report){if(report.status!==ROUND_PASS_STATUS)process.exitCode=1;}
export const ROUTE_MS=570000;
export function remainingRouteFloor(index){assert(index===0||index===1);return ROUTE_MS*(2-index)+10000;}
export function routeDeadline(index,plan,now=Date.now()){checkClock(plan,{now,minimumMs:remainingRouteFloor(index)});const end=now+ROUTE_MS;assert(end+10000<plan.workEndMs,'Inner route must finish before outer stop reserve');return end;}
export const CASES=Object.freeze({navigator447:{workMs:180000,cleanupMs:20000},spreadsheet448:{workMs:300000,cleanupMs:20000}});
export function routePlan(route,appRoot){assert(['/','/office/'].includes(route));const tag=route==='/'?'root':'hosted',dist=path.join(appRoot,'.local/feature-round-dist'+(tag==='root'?'':'-hosted'));return{route,tag,dist,receiptPath:dist+'.build.json'};}
export function buildReceiptOptions(appRoot,r){return{cwd:appRoot,outDir:r.dist,receiptPath:r.receiptPath,route:r.route};}
export function caseClocks(kind,{now=Date.now(),routeEndMs,plan}){
 assert(Object.hasOwn(CASES,kind));const remaining=CASES[kind].workMs+CASES[kind].cleanupMs+30000;
 assert(now+remaining<routeEndMs,'Full remaining case and parent cleanup reserve required');
 const workUntil=now+CASES[kind].workMs,cleanupUntil=workUntil+CASES[kind].cleanupMs;
 assert(cleanupUntil<routeEndMs&&routeEndMs<=plan.workEndMs&&workUntil<=Date.parse(plan.request.inputStopAtUTC));return{workUntil,cleanupUntil};
}
export function validateResult(kind,r){
 if(kind==='navigator447'){assert.equal(r?.status,'PASS_BOUNDED_BROWSER_CASE');assert.equal(r.cleanup,true);assert.deepEqual(r.errors,[]);}
 else{assert.equal(kind,'spreadsheet448');assert.equal(r?.status,'PASS_BOUNDED_BROWSER_448');assert.equal(r.resourcesClosed,true);assert.deepEqual(r.cleanupErrors,[]);}
}
export async function runCaseSequence(invoke,kind){assert(Object.hasOwn(CASES,kind),'Fixed caseKind required');const result=await invoke(kind);validateResult(kind,result);return{[kind]:result};}
async function bounded(promise,end){let timer;try{return await Promise.race([promise,new Promise((_,no)=>{timer=setTimeout(()=>no(Error('Original cleanup deadline')),Math.max(1,end-Date.now()));})]);}finally{clearTimeout(timer);}}
async function child(appRoot,requestFile){
 const started=Date.now(),plan=loadPlan(),r=JSON.parse(await fs.readFile(requestFile));
 assert.equal(plan.caseKind,'spreadsheet448');assert.equal(process.platform,'darwin');
 assert.equal(process.env.FEATURE_PARENT_PID,String(process.ppid));assert.equal(r.parentPid,process.ppid);assert.equal(r.caseKind,plan.caseKind);assert.equal(r.authoritySha256,plan.requestSha256);
 const expected=routePlan(r.route,appRoot);for(const k of['route','tag','dist','receiptPath'])assert.equal(r[k],expected[k]);
 assert(r.routeEndMs+10000<plan.workEndMs&&r.routeEndMs-started<=ROUTE_MS&&started<r.routeEndMs);
 qualifySources(appRoot,qaRoot,plan.request,{deadlineEpochMs:plan.workEndMs});await fs.mkdir(r.output,{recursive:false});
 const report={status:'RUNNING',diagnosticOnly:true,source:plan.request.appSource,tree:plan.request.appTree,qaSource:plan.request.qaSource,qaTree:plan.request.qaTree,caseKind:plan.caseKind,requestSha256:plan.requestSha256,route:r.route,startedAtMs:started,routeEndMs:r.routeEndMs,resources:resourceLedger(),cleanup:{contexts:false,browser:false,server:false},nativeAcceptance:'NOT_RUN',cases:[]};
 const {verifyBuildReceipt}=await import(pathToFileURL(path.join(appRoot,'scripts/writer-proefbuild.mjs')));
 const options=buildReceiptOptions(appRoot,r),contexts=[],pending=[],denied=[];let browser,service,timer,cleanupStarted=false;
 try{
  const receipt=await verifyBuildReceipt(options);assert.equal(receipt.source,plan.request.appSource);assert.equal(receipt.tree,plan.request.appTree);assert.equal(sha256(await fs.readFile(r.receiptPath)),r.receiptSha256);report.productionReceipt=receipt;report.receiptSha256=r.receiptSha256;
  const bindings=JSON.parse(await fs.readFile(path.join(qaRoot,'qa/feature-round-20261218/bindings.json')));
  const require=createRequire(path.join(appRoot,'package.json')),viteEntry=require.resolve('vite'),playwrightEntry=require.resolve('playwright');
  const tools=resolveRuntimeTools(await import(pathToFileURL(viteEntry)),await import(pathToFileURL(playwrightEntry)));report.toolingExports=tools.exportPaths;
  report.toolingEntries={vite:{path:viteEntry,sha256:sha256(await fs.readFile(viteEntry))},playwright:{path:playwrightEntry,sha256:sha256(await fs.readFile(playwrightEntry))}};
  const selectedModule=await import(pathToFileURL(path.join(qaRoot,bindings.consumers[plan.caseKind].module)));
  const {runNavigator447,runSpreadsheet448}=selectedModule;
  assert.equal(typeof selectedModule[plan.caseKind==='navigator447'?'runNavigator447':'runSpreadsheet448'],'function');
  const python=plan.caseKind==='spreadsheet448'?JSON.parse(execFileSync('python',['-c','import sys,json;print(json.dumps({"path":sys.executable,"version":sys.version}))'],{encoding:'utf8',timeout:Math.max(1,Math.min(5000,r.routeEndMs-Date.now())),windowsHide:true})):null;if(python)assert(path.isAbsolute(python.path));report.python=python;
  caseClocks(plan.caseKind,{routeEndMs:r.routeEndMs,plan});
  report.resources.server.attempted=true;service=await staticServer(r.dist,receipt,r.route);report.resources.server.created=true;
  report.resources.browser.attempted=true;browser=await tools.chromium.launch({headless:true,timeout:Math.max(1,Math.min(20000,r.routeEndMs-Date.now()))});report.resources.browser.created=true;
  const newContext=browser.newContext.bind(browser);
  browser.newContext=async options=>{
   assert(Date.now()<r.routeEndMs-30000&&!cleanupStarted,'Original route work clock');const creating=newContext({...options,serviceWorkers:'block'});pending.push(creating);
   const context=await creating;contexts.push(context);if(cleanupStarted){await context.close();throw Error('Late context after cleanup');}
   await guardContext(context,new URL(service.url).origin,denied);return context;
  };
  browser.newPage=async options=>(await browser.newContext(options)).newPage();
  timer=setTimeout(()=>{void browser.close().catch(e=>{report.deadlineCloseError=detail(e);});},Math.max(1,Math.min(r.routeEndMs-30000,plan.workEndMs,Date.parse(plan.request.inputStopAtUTC))-Date.now()));
  await runCaseSequence(async kind=>{
   const clocks=caseClocks(kind,{routeEndMs:r.routeEndMs,plan}),output=path.join(r.output,kind);let result;
   const common={browser,url:service.url,output};
   if(kind==='navigator447'){
    const spec=bindings.consumers.navigator447;
    result=await runNavigator447({...common,fixture:{path:path.join(qaRoot,spec.fixture),sha256:spec.fixtureSha256},budget:clocks,
     allocation:{runNavigator447:true,build:{cwd:appRoot,outDir:r.dist,receiptPath:r.receiptPath,source:plan.request.appSource,tree:plan.request.appTree}}});
   }else{
    const spec=bindings.consumers.spreadsheet448;
    const budget={workDeadlineMs:clocks.workUntil,cleanupDeadlineMs:clocks.cleanupUntil,check(){assert(Date.now()<clocks.workUntil,'Original Spreadsheet work deadline');assert.deepEqual(denied,[]);}};
    result=await runSpreadsheet448({...common,fixture:path.join(qaRoot,spec.fixture),budget,
     allocation:{authorized:true,scope:'spreadsheet448-browser-ctrlenter-locale',url:service.url,route:r.route,output,source:plan.request.appSource,tree:plan.request.appTree,platform:process.platform,stopAtUTC:new Date(clocks.cleanupUntil).toISOString(),qaManifestSha256:spec.manifestSha256,appRoot,dist:r.dist,receipt:r.receiptPath,buildReceiptSha256:r.receiptSha256,q4Root:path.join(qaRoot,spec.q4Root),python:python.path}});
   }
   report.cases.push({kind,clocks,result});validateResult(kind,result);assert(Date.now()<clocks.cleanupUntil,'Consumer exceeded original own cleanup clock');
   await verifyBuildReceipt(options);qualifySources(appRoot,qaRoot,plan.request,{deadlineEpochMs:plan.workEndMs});assert.deepEqual(denied,[]);assert.deepEqual(service.denied,[]);
   return result;
  },plan.caseKind);
  report.status='PASS';
 }catch(e){report.error=detail(e);report.status='FAIL';}
 finally{
  cleanupStarted=true;clearTimeout(timer);
  try{const outcomes=await bounded(Promise.allSettled(pending),r.routeEndMs);assert(outcomes.every(x=>x.status==='fulfilled'),'Unresolved/rejected context creation');await bounded(Promise.all(contexts.map(c=>c.close())),r.routeEndMs);report.cleanup.contexts=true;}catch(e){report.cleanup.contextsError=detail(e);}
  for(const[name,resource]of[['browser',browser],['server',service]]){report.resources[name].closeAttempted=Boolean(resource);if(resource)try{await bounded(resource.close(),r.routeEndMs);report.cleanup[name]=true;report.resources[name].closed=true;}catch(e){report.cleanup[name+'Error']=detail(e);report.resources[name].closed=false;}}
  try{await verifyBuildReceipt(options);qualifySources(appRoot,qaRoot,plan.request,{deadlineEpochMs:plan.workEndMs});report.finalPostVerified=true;}catch(e){report.finalVerificationError=detail(e);report.status='FAIL';}
  report.denied=denied;report.served=service?.served??[];report.serverDenied=service?.denied??[];report.finishedAtMs=Date.now();
  if(!Object.values(report.cleanup).every(x=>x===true)||report.finishedAtMs>=r.routeEndMs)report.status='FAIL';await write(path.join(r.output,'report.json'),report);
 }
 if(report.status!=='PASS')process.exitCode=1;
}
async function main(appRoot){
 const plan=loadPlan();assert.equal(plan.caseKind,'spreadsheet448');assert.equal(process.platform,'darwin');checkClock(plan,{minimumMs:remainingRouteFloor(0)});const base=path.join(appRoot,'.local/feature-round');await fs.mkdir(base,{recursive:false});
 const report={status:'RUNNING',diagnosticOnly:true,source:plan.request.appSource,tree:plan.request.appTree,qaSource:plan.request.qaSource,qaTree:plan.request.qaTree,caseKind:plan.caseKind,requestSha256:plan.requestSha256,firstStepAtMs:plan.firstStepAtMs,workEndMs:plan.workEndMs,startedAtMs:Date.now(),routes:[]};
 try{
  await write(path.join(base,'source-binding.json'),qualifySources(appRoot,qaRoot,plan.request,{deadlineEpochMs:plan.workEndMs}));
  const {verifyBuildReceipt}=await import(pathToFileURL(path.join(appRoot,'scripts/writer-proefbuild.mjs')));
  for(const [routeIndex,route] of ['/','/office/'].entries()){
   const started=Date.now(),rp=routePlan(route,appRoot),routeEndMs=routeDeadline(routeIndex,plan,started);
   const receipt=await verifyBuildReceipt(buildReceiptOptions(appRoot,rp));assert.equal(receipt.source,plan.request.appSource);assert.equal(receipt.tree,plan.request.appTree);
   const output=path.join(base,rp.tag),requestFile=path.join(base,rp.tag+'-child-request.json');
   await write(requestFile,{...rp,output,caseKind:plan.caseKind,parentPid:process.pid,authoritySha256:plan.requestSha256,receiptSha256:sha256(await fs.readFile(rp.receiptPath)),routeEndMs});
   const supervisor=await superviseOwnCommand({command:process.execPath,args:[fileURLToPath(import.meta.url),'--run',appRoot,'--child',requestFile],cwd:appRoot,env:{...process.env,FEATURE_PARENT_PID:String(process.pid)},deadlineEpochMs:routeEndMs,receiptPath:path.join(base,rp.tag+'-supervisor.json'),metadata:{route,source:plan.request.appSource,qaSource:plan.request.qaSource,requestSha256:plan.requestSha256}});
   report.routes.push({route,output,supervisor});assert.equal(supervisor.status,'PASS');assert.equal(supervisor.ownedRootExitObserved,true);assert.equal(supervisor.timedOut,false);assert.equal(supervisor.signal,null);assert(supervisor.finishedEpochMs<routeEndMs);
   const leaf=JSON.parse(await fs.readFile(path.join(output,'report.json')));assert.equal(leaf.status,'PASS');await verifyBuildReceipt(buildReceiptOptions(appRoot,rp));qualifySources(appRoot,qaRoot,plan.request,{deadlineEpochMs:plan.workEndMs});
  }
  report.status=ROUND_PASS_STATUS;
 }catch(e){report.error=detail(e);report.status='FAIL_OR_INCOMPLETE';}
 finally{report.finishedAtMs=Date.now();await write(path.join(base,'report.json'),report);}finishRoundProcess(report);
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 assert.equal(process.argv[2],'--run','DISABLED: explicit --run/root allocation required');const appRoot=path.resolve(process.argv[3]??'');
 if(process.argv[4]==='--child'){assert.equal(process.argv.length,6);await child(appRoot,process.argv[5]);}else{assert.equal(process.argv.length,4);assert.equal(process.env.FEATURE_ROUND_ENTRY_PID,String(process.ppid),'Whole round must be owned by the reviewed entry');await main(appRoot);}
}
