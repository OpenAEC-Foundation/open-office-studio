import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir,writeFile,rename} from 'node:fs/promises';
import {resolve,join,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {validateRequest,verifyInputs,inspectOutput,sha256,assertOutputParents} from './contract.mjs';
import {globalBudget} from './budget.mjs';
import {readSharedClock} from './supervision.mjs';
import {applicationLibraries} from './dependencies.mjs';
import {createOracles} from './oracles.mjs';

const qaRoot=resolve(dirname(fileURLToPath(import.meta.url)),'../../..');
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript','.mjs':'application/javascript','.json':'application/json','.css':'text/css','.wasm':'application/wasm','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2','.ttf':'font/ttf','.otf':'font/otf'};
async function staticServer(bound,report,live,created){
  const server=createServer(async(req,res)=>{
    try{
      live();if(!['GET','HEAD'].includes(req.method)){report.deniedRequests.push({method:req.method,path:req.url});res.writeHead(405).end();return;}
      const pathname=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
      if(!pathname.startsWith('/office/')||pathname.includes('\\')){res.writeHead(404).end();return;}
      const name=pathname==='/office/'?'index.html':pathname.slice('/office/'.length);
      if(name.split('/').some(part=>part==='..'||part==='.')||!Object.hasOwn(bound.receipt.files,name)){res.writeHead(404).end();return;}
      const bytes=await readFile(join(bound.outDir,name));assert.equal(sha256(bytes),bound.receipt.files[name],'Served byte mismatch: '+name);
      const ext=/\.[a-z0-9]+$/i.exec(name)?.[0].toLowerCase();
      res.writeHead(200,{'Content-Type':mime[ext]??'application/octet-stream','Content-Length':bytes.length,'Cache-Control':'no-store'});res.end(req.method==='HEAD'?undefined:bytes);
    }catch(error){report.serverErrors.push(String(error));res.writeHead(500).end();}
  });
  created(server);
  await new Promise((ok,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',ok);});
  return {server,url:`http://127.0.0.1:${server.address().port}/office/`};
}

export async function consume(requestPath){
  const requestBytes=await readFile(requestPath),request=JSON.parse(requestBytes);
  validateRequest(request); // still disabled until root's final D410 supervisor contract/allocation
  const shared=await readSharedClock(request);
  const budget=globalBudget(request.deadlines,{stageStopAtMs:shared.stageStopAtMs,workHandoffMs:1000,cleanupReserveMs:5000});
  const bound=await budget.work('verify pinned existing inputs',()=>verifyInputs(request,qaRoot));
  const libraries=await budget.work('application-root dependencies',()=>applicationLibraries(bound.appRoot));
  return consumePrepared({request,requestBytes,shared,budget,bound,libraries});
}

/** Same UI/oracle/network/cleanup body; each explicit lane qualifies inputs first. */
export async function consumePrepared({request,requestBytes,shared,budget,bound,libraries}){
  const {chromium}=libraries.modules.playwright;
  const oracles=createOracles({...libraries.modules.fflate,DOMParser:libraries.modules['@xmldom/xmldom'].DOMParser});
  let stopped=false;
  const live=()=>{assert(!stopped,'Browser work already stopped');budget.workTimeout(1);};
  await budget.work('create fresh private output',async()=>{await assertOutputParents(qaRoot,bound.output);await mkdir(bound.output,{recursive:true});});
  const report={schema:'default-template27-optimized-result-v2',source:request.c2,qa:request.qa,producer:request.producer,requestSha256:sha256(requestBytes),receiptSha256:request.build.receiptSha256,envelopeSha256:request.build.envelopeSha256,route:request.build.route,deadlines:request.deadlines,effectiveDeadlines:budget.effective,requiredExternalSupervisor:request.supervision,supervisorScope:shared.scope,dependencies:libraries.receipt,...(bound.localExecution?{localExecution:bound.localExecution,verificationLane:'root-qualified-existing-output-full-inventory-no-builder'}:{}),started:new Date().toISOString(),passed:false,cases:[],saved:[],negativeSetup:[],pageErrors:[],serverErrors:[],deniedRequests:[],cleanup:{contexts:false,server:false,errors:[]},claims:{native:false,build:false,serviceWorkers:false,tauri:false,liveFeedback:false}};
  const contexts=new Set(),closedContexts=new WeakSet(),launches=new Set();let httpServer,workPassed=false;
  async function checkpoint(stage,phase='work'){
    report.stage=stage;
    await budget[phase]('report checkpoint '+stage,async()=>{
      const temporary=join(bound.output,'report.pending');await writeFile(temporary,JSON.stringify(report,null,2));
      if(phase==='work')budget.workTimeout(1);else budget.cleanupTimeout(1);
      await rename(temporary,join(bound.output,'report.json'));
    },5000);
  }
  try{
    await checkpoint('verified-before-browser');
    await budget.work('output before inventory receipt',()=>writeFile(join(bound.output,'output-before.json'),JSON.stringify(bound.before,null,2)));
    const hosted=await budget.work('manifest byte server',()=>staticServer(bound,report,live,server=>{httpServer=server;}));
    const origin=new URL(hosted.url).origin;
    const newContext=async name=>{
      live();const launch=chromium.launchPersistentContext(join(bound.output,'profiles',name),{headless:true,viewport:{width:1400,height:1050},acceptDownloads:true,serviceWorkers:'block',timeout:budget.workTimeout(30000)});launches.add(launch);
      launch.then(context=>{
        contexts.add(context);context.once('close',()=>{contexts.delete(context);closedContexts.add(context);});
        if(stopped)budget.cleanup('late context close',()=>context.close(),5000).catch(error=>report.cleanup.errors.push(String(error)));
      }).catch(()=>{}).finally(()=>launches.delete(launch));
      let context;
      context=await budget.work('context launch '+name,()=>launch,30000);live();
      await budget.work('context language '+name,()=>context.addInitScript(()=>localStorage.setItem('openaec-office-instellingen',JSON.stringify({taal:'en',thema:'light'}))));
      await budget.work('context network guard '+name,()=>context.route('**/*',async route=>{
        const req=route.request(),url=new URL(req.url());
        if(!['GET','HEAD'].includes(req.method())||url.origin!==origin){report.deniedRequests.push({method:req.method(),origin:url.origin,path:url.pathname});await route.abort('blockedbyclient');return;}
        await route.continue();
      }));
      return context;
    };
    const restartContext=async(name,old)=>{await budget.work('restart context close',()=>old.close(),5000);contexts.delete(old);return newContext(name);};
    const {runCases}=await budget.work('load cases',()=>import('./cases.mjs'));
    const replacementBytes=await budget.work('replacement template',()=>readFile(join(bound.outDir,'sjablonen/en/memo.docx')));
    assert.equal(sha256(replacementBytes),bound.receipt.files['sjablonen/en/memo.docx'],'Replacement must come from this production manifest');
    const blankBytes=await budget.work('blank template',()=>readFile(join(bound.outDir,'templates/nieuw.docx')));
    assert.equal(sha256(blankBytes),bound.receipt.files['templates/nieuw.docx'],'Blank must come from this production manifest');
    await budget.work('all default-template cases',()=>runCases({newContext,restartContext,url:hosted.url,output:bound.output,fixtures:bound.fixtures,replacementBytes,blankBytes,report,budget,checkpoint,oracles}));
    live();assert.deepEqual(report.deniedRequests,[],'Unexpected network method/origin (including feedback)');assert.deepEqual(report.serverErrors,[],'Static production byte server error');workPassed=true;
  }catch(error){report.failure={message:String(error),stack:error.stack};}
  finally{
    stopped=true;report.workFinishedAt=Date.now();
    budget.beginCleanup();
    try{await budget.cleanup('announce supervisor cleanup',()=>bound.markSupervisorCleanup(bound.supervisorBudget,!workPassed),1000);report.cleanup.supervisorStateWritten=true;}
    catch(error){report.cleanup.errors.push(String(error));}
    try{await checkpoint('cleanup-start','cleanup');}catch(error){report.cleanup.errors.push(String(error));}
    try{
      const pending=await budget.cleanup('pending context launches',()=>Promise.allSettled([...launches]),30000);
      for(const result of pending)if(result.status==='fulfilled'&&!closedContexts.has(result.value))contexts.add(result.value);
    }catch(error){report.cleanup.errors.push(String(error));}
    const closing=[...contexts].map(context=>budget.cleanup('owned context close',()=>context.close(),5000));
    const closed=await Promise.allSettled(closing);report.cleanup.contexts=closed.every(result=>result.status==='fulfilled');
    for(const result of closed)if(result.status==='rejected')report.cleanup.errors.push(String(result.reason));
    if(httpServer){
      try{await budget.cleanup('owned server close',()=>{httpServer.closeAllConnections();return new Promise(ok=>httpServer.close(ok));},5000);report.cleanup.server=true;}
      catch(error){report.cleanup.errors.push(String(error));}
    }
    try{
      await budget.cleanup('authoritative output recheck',()=>bound.recheckOutput?bound.recheckOutput():bound.verifier.verifyBuildReceipt({outDir:bound.outDir,route:request.build.route,receiptPath:bound.receiptPath,cwd:bound.appRoot}));
      const after=await budget.cleanup('own output recheck',()=>inspectOutput(bound.outDir));assert.deepEqual(after,bound.before,'Production files/types/sizes/hashes changed');report.outputUnchanged=true;
      await budget.cleanup('record output recheck',()=>writeFile(join(bound.output,'output-after.json'),JSON.stringify(after,null,2)));
      for(const fixture of bound.fixtures)assert.equal(sha256(await budget.cleanup('source fixture '+fixture.module,()=>readFile(fixture.file))),fixture.sha256);
      report.sourceFixturesUnchanged=true;
    }catch(error){report.postCheckFailure=String(error);}
    report.cleanup.finishedAt=Date.now();report.budgetFailures=budget.failures;
    report.withinGlobalBoundaries=report.workFinishedAt<=budget.effective.workStopAtMs&&report.cleanup.finishedAt<=budget.effective.cleanupStopAtMs;
    report.passed=workPassed&&report.cleanup.contexts&&report.cleanup.server&&!report.cleanup.errors.length&&!report.postCheckFailure&&!budget.failures.length&&!report.pageErrors.length&&!report.serverErrors.length&&!report.deniedRequests.length&&report.withinGlobalBoundaries;
    report.finished=new Date().toISOString();
    try{await checkpoint('finished','cleanup');}catch(error){report.passed=false;report.finalReceiptError=String(error);console.error('No complete final receipt: '+error);}
  }
  return report;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  try{assert.equal(process.argv.length,3,'Usage: node run.mjs <explicit-frozen-request.json>');const report=await consume(resolve(process.argv[2]));console.log(JSON.stringify({passed:report.passed,source:report.source,cases:report.cases.length,globalBoundaries:report.withinGlobalBoundaries}));process.exitCode=report.passed?0:1;}
  catch(error){console.error('NOT_STARTED: '+error.message);process.exitCode=3;}
}
