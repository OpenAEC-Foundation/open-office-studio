/** Explicit manual-only Presentation443 parent. Importing starts no resources. */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createRequire} from 'node:module';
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
export function remainingRouteFloor(index){assert(index===0||index===1);return 360000*(2-index)+10000;}
export function routeDeadline(index,plan,now=Date.now()){checkClock(plan,{now,minimumMs:remainingRouteFloor(index)});const end=now+360000;assert(end+10000<plan.workEndMs,'Inner route must finish before outer stop reserve');return end;}
export function routePlan(route,appRoot){assert(['/','/office/'].includes(route));const tag=route==='/'?'root':'hosted',dist=path.join(appRoot,'.local/presentation-layout-dist'+(tag==='root'?'':'-hosted'));return{route,tag,dist,receiptPath:dist+'.build.json'};}
export function buildReceiptOptions(appRoot,r){return{cwd:appRoot,outDir:r.dist,receiptPath:r.receiptPath,route:r.route};}
export function budgetUntil(end,now=Date.now){return{expiresAt:end,check(){assert(now()<end,'Original case input deadline');},timeout(ms){this.check();assert(Number.isFinite(ms)&&ms>0);return Math.max(1,Math.min(ms,end-now()));}};}
export function childDeadline({now,routeEndMs,plan}){const end=Math.min(now+300000,routeEndMs-20000,plan.workEndMs,Date.parse(plan.request.inputStopAtUTC));assert(now+15000<end);return end;}
async function bounded(promise,end){let timer;try{return await Promise.race([promise,new Promise((_,no)=>{timer=setTimeout(()=>no(Error('Original cleanup deadline')),Math.max(1,end-Date.now()));})]);}finally{clearTimeout(timer);}}
export function validateResult(result){assert.equal(result?.status,'passed');assert.equal(result.cleanup?.contextsClosed,true);assert.deepEqual(result.cleanup.errors,[]);}
async function child(appRoot,requestFile){
 const started=Date.now(),plan=loadPlan(),r=JSON.parse(await fs.readFile(requestFile));
 assert.equal(process.env.LAYOUT_PARENT_PID,String(process.ppid));assert.equal(r.parentPid,process.ppid);assert.equal(r.authoritySha256,plan.requestSha256);
 const expected=routePlan(r.route,appRoot);for(const k of['route','tag','dist','receiptPath'])assert.equal(r[k],expected[k]);
 assert(r.routeEndMs+10000<plan.workEndMs&&r.inputEndMs<r.routeEndMs&&r.inputEndMs<=Date.parse(plan.request.inputStopAtUTC));
 assert(started<r.inputEndMs&&r.inputEndMs<=started+300000,'No child clock refresh');
 qualifySources(appRoot,qaRoot,plan.request);
 await fs.mkdir(r.output,{recursive:false});
 const report={status:'RUNNING',source:plan.request.appSource,tree:plan.request.appTree,qaSource:plan.request.qaSource,qaTree:plan.request.qaTree,requestSha256:plan.requestSha256,route:r.route,startedAtMs:started,inputEndMs:r.inputEndMs,routeEndMs:r.routeEndMs,resources:resourceLedger(),cleanup:{contexts:false,browser:false,server:false},nativeAcceptance:'NOT_RUN'};
 const {verifyBuildReceipt}=await import(pathToFileURL(path.join(appRoot,'scripts/writer-proefbuild.mjs')));
 const options=buildReceiptOptions(appRoot,r),contexts=[],denied=[];let browser,service,timer;
 try{
  const receipt=await verifyBuildReceipt(options);assert.equal(receipt.source,plan.request.appSource);assert.equal(receipt.tree,plan.request.appTree);assert.equal(sha256(await fs.readFile(r.receiptPath)),r.receiptSha256);report.productionReceipt=receipt;report.receiptSha256=r.receiptSha256;
  const require=createRequire(path.join(appRoot,'package.json'));
  const viteEntry=require.resolve('vite'),playwrightEntry=require.resolve('playwright');
  const tools=resolveRuntimeTools(await import(pathToFileURL(viteEntry)),await import(pathToFileURL(playwrightEntry)));report.toolingExports=tools.exportPaths;
  report.toolingEntries={vite:{path:viteEntry,sha256:sha256(await fs.readFile(viteEntry))},playwright:{path:playwrightEntry,sha256:sha256(await fs.readFile(playwrightEntry))}};
  const {makeFixture,FIXTURE_SHA256}=await import(pathToFileURL(path.join(qaRoot,'qa/presentation-layout-history-20261215/fixture.mjs')));
  const fixture=makeFixture(await fs.readFile(path.join(appRoot,plan.request.fixturePath)));assert.equal(sha256(fixture),FIXTURE_SHA256);assert.equal(FIXTURE_SHA256,'9c9b2aae6e2a51d6781f772886a3a745a794b6196232ac6846c601e0edd21091');
  const {runPresentationLayoutHistory}=await import(pathToFileURL(path.join(qaRoot,plan.request.consumerPath)));assert.equal(typeof runPresentationLayoutHistory,'function');
  const budget=budgetUntil(r.inputEndMs);budget.check();
  report.resources.server.attempted=true;service=await staticServer(r.dist,receipt,r.route);report.resources.server.created=true;
  report.resources.browser.attempted=true;browser=await tools.chromium.launch({headless:true,timeout:budget.timeout(20000)});report.resources.browser.created=true;
  const newContext=browser.newContext.bind(browser);
  browser.newContext=async options=>{budget.check();const c=await newContext({...options,serviceWorkers:'block'});contexts.push(c);await guardContext(c,new URL(service.url).origin,denied);return c;};
  browser.newPage=async options=>(await browser.newContext(options)).newPage();
  timer=setTimeout(()=>{void browser.close().catch(e=>{report.deadlineCloseError=detail(e);});},Math.max(1,r.inputEndMs-Date.now()));
  report.case=await runPresentationLayoutHistory({browser,url:service.url,fixture,output:path.join(r.output,'case'),budget,allocation:{executionApproved:true,source:plan.request.appSource,tree:plan.request.appTree,qaSource:plan.request.qaSource,receiptSha256:r.receiptSha256,fixtureSha256:FIXTURE_SHA256,caseId:'presentation443-one-slide-layout-history',stopAtUTC:plan.request.inputStopAtUTC}});
  validateResult(report.case);assert(Date.now()<r.routeEndMs);
  await verifyBuildReceipt(options);qualifySources(appRoot,qaRoot,plan.request);report.postVerified=true;
  assert.deepEqual(denied,[]);assert.deepEqual(service.denied,[]);report.status='PASS';
 }catch(e){report.error=detail(e);report.status='FAIL';}
 finally{
  clearTimeout(timer);
  try{await bounded(Promise.all(contexts.map(c=>c.close())),r.routeEndMs);report.cleanup.contexts=true;}catch(e){report.cleanup.contextsError=detail(e);}
  for(const[name,resource]of[['browser',browser],['server',service]]){report.resources[name].closeAttempted=Boolean(resource);if(resource)try{await bounded(resource.close(),r.routeEndMs);report.cleanup[name]=true;report.resources[name].closed=true;}catch(e){report.cleanup[name+'Error']=detail(e);report.resources[name].closed=false;}}
  try{await verifyBuildReceipt(options);qualifySources(appRoot,qaRoot,plan.request);report.finalPostVerified=true;}catch(e){report.finalVerificationError=detail(e);report.status='FAIL';}
  report.denied=denied;report.served=service?.served??[];report.serverDenied=service?.denied??[];report.finishedAtMs=Date.now();
  if(!Object.values(report.cleanup).every(x=>x===true)||report.finishedAtMs>=r.routeEndMs)report.status='FAIL';
  await write(path.join(r.output,'report.json'),report);
 }
 if(report.status!=='PASS')process.exitCode=1;
}
async function main(appRoot){
 const plan=loadPlan();checkClock(plan,{minimumMs:remainingRouteFloor(0)});const base=path.join(appRoot,'.local/presentation-layout-round');await fs.mkdir(base,{recursive:false});
 const report={status:'RUNNING',source:plan.request.appSource,tree:plan.request.appTree,qaSource:plan.request.qaSource,qaTree:plan.request.qaTree,requestSha256:plan.requestSha256,firstStepAtMs:plan.firstStepAtMs,workEndMs:plan.workEndMs,startedAtMs:Date.now(),routes:[]};
 try{
  await write(path.join(base,'source-binding.json'),qualifySources(appRoot,qaRoot,plan.request));
  const {verifyBuildReceipt}=await import(pathToFileURL(path.join(appRoot,'scripts/writer-proefbuild.mjs')));
  for(const [routeIndex,route] of ['/','/office/'].entries()){
   const started=Date.now(),rp=routePlan(route,appRoot),routeEndMs=routeDeadline(routeIndex,plan,started);
   const receipt=await verifyBuildReceipt(buildReceiptOptions(appRoot,rp));assert.equal(receipt.source,plan.request.appSource);assert.equal(receipt.tree,plan.request.appTree);
   const output=path.join(base,rp.tag),requestFile=path.join(base,rp.tag+'-child-request.json');
   await write(requestFile,{...rp,output,parentPid:process.pid,authoritySha256:plan.requestSha256,receiptSha256:sha256(await fs.readFile(rp.receiptPath)),routeEndMs,inputEndMs:childDeadline({now:Date.now(),routeEndMs,plan})});
   const supervisor=await superviseOwnCommand({command:process.execPath,args:[fileURLToPath(import.meta.url),'--run',appRoot,'--child',requestFile],cwd:appRoot,env:{...process.env,LAYOUT_PARENT_PID:String(process.pid)},deadlineEpochMs:routeEndMs,receiptPath:path.join(base,rp.tag+'-supervisor.json'),metadata:{route,source:plan.request.appSource,qaSource:plan.request.qaSource,requestSha256:plan.requestSha256}});
   report.routes.push({route,output,supervisor});assert.equal(supervisor.status,'PASS');assert.equal(supervisor.ownedRootExitObserved,true);assert.equal(supervisor.timedOut,false);assert.equal(supervisor.signal,null);assert(supervisor.finishedEpochMs<routeEndMs);
   const leaf=JSON.parse(await fs.readFile(path.join(output,'report.json')));assert.equal(leaf.status,'PASS');
   await verifyBuildReceipt(buildReceiptOptions(appRoot,rp));qualifySources(appRoot,qaRoot,plan.request);
  }
  report.status='PASS_BOUNDED_PRESENTATION443';
 }catch(e){report.error=detail(e);report.status='FAIL_OR_INCOMPLETE';}
 finally{report.finishedAtMs=Date.now();await write(path.join(base,'report.json'),report);}
 if(report.status!=='PASS_BOUNDED_PRESENTATION443')process.exitCode=1;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 assert.equal(process.argv[2],'--run','DISABLED: explicit --run/root allocation required');
 const appRoot=path.resolve(process.argv[3]??'');
 if(process.argv[4]==='--child'){assert.equal(process.argv.length,6);await child(appRoot,process.argv[5]);}else{assert.equal(process.argv.length,4);assert.equal(process.env.LAYOUT_ROUND_ENTRY_PID,String(process.ppid),'Whole round must be owned by the reviewed entry');await main(appRoot);}
}
