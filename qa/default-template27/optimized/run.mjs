import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir,writeFile,lstat,realpath} from 'node:fs/promises';
import {resolve,join,dirname,relative} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {validateRequest,verifyInputs,inspectOutput,sha256,below} from './contract.mjs';

const qaRoot=resolve(dirname(fileURLToPath(import.meta.url)),'../../..');
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript','.mjs':'application/javascript','.json':'application/json','.css':'text/css','.wasm':'application/wasm','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2','.ttf':'font/ttf','.otf':'font/otf'};
async function safeOutput(target){
  let ancestor=dirname(target);
  while(true){
    try{const actual=await realpath(ancestor);assert(below(qaRoot,actual),'QA output ancestor escapes QAroot');break;}
    catch(error){if(error.code!=='ENOENT')throw error;const next=dirname(ancestor);assert(next!==ancestor);ancestor=next;}
  }
  await mkdir(target,{recursive:true});
}
async function staticServer(bound,report,live){
  const server=createServer(async(req,res)=>{
    try{
      live();if(!['GET','HEAD'].includes(req.method)){report.deniedRequests.push({method:req.method,path:req.url});res.writeHead(405).end();return;}
      const pathname=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
      if(!pathname.startsWith('/office/')||pathname.includes('\\')){res.writeHead(404).end();return;}
      const name=pathname==='/office/'?'index.html':pathname.slice('/office/'.length);
      if(name.split('/').some(part=>part==='..'||part==='.')||!Object.hasOwn(bound.receipt.files,name)){res.writeHead(404).end();return;}
      const bytes=await readFile(join(bound.outDir,name));assert.equal(sha256(bytes),bound.receipt.files[name],'Served byte mismatch: '+name);
      const ext=/\.[a-z0-9]+$/i.exec(name)?.[0].toLowerCase();
      res.writeHead(200,{'Content-Type':mime[ext]??'application/octet-stream','Content-Length':bytes.length,'Cache-Control':'no-store'});
      res.end(req.method==='HEAD'?undefined:bytes);
    }catch(error){report.serverErrors.push(String(error));res.writeHead(500).end();}
  });
  await new Promise((ok,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',ok);});
  return {server,url:`http://127.0.0.1:${server.address().port}/office/`};
}

export async function consume(requestPath){
  const requestBytes=await readFile(requestPath),request=JSON.parse(requestBytes);
  validateRequest(request); // closed template exits before dynamic verifier/browser imports or output writes
  const bound=await verifyInputs(request,qaRoot);
  const workDeadline=Date.parse(request.allocation.expiresAt)-60000;
  let stopped=false;
  const live=()=>assert(!stopped&&Date.now()<workDeadline,'Browser work deadline reached; preserve cleanup reserve');
  live();await safeOutput(bound.output);
  const report={schema:'default-template27-optimized-result-v1',source:request.c2,qa:request.qa,producer:request.producer,requestSha256:sha256(requestBytes),receiptSha256:request.build.receiptSha256,envelopeSha256:request.build.envelopeSha256,route:request.build.route,started:new Date().toISOString(),passed:false,cases:[],saved:[],negativeSetup:[],pageErrors:[],serverErrors:[],deniedRequests:[],cleanup:{contexts:false,server:false},claims:{native:false,build:false,serviceWorkers:false,tauri:false,liveFeedback:false}};
  const contexts=new Set(),launches=new Set();let httpServer,timeout;
  try{
    await writeFile(join(bound.output,'output-before.json'),JSON.stringify(bound.before,null,2));
    const hosted=await staticServer(bound,report,live);httpServer=hosted.server;
    const origin=new URL(hosted.url).origin;
    const {chromium}=await import('playwright');
    const newContext=async name=>{
      live();const launch=chromium.launchPersistentContext(join(bound.output,'profiles',name),{headless:true,viewport:{width:1400,height:1050},acceptDownloads:true,serviceWorkers:'block'});launches.add(launch);
      let context;
      try{context=await launch;contexts.add(context);context.once('close',()=>contexts.delete(context));live();}catch(error){if(context)await context.close().catch(()=>{});throw error;}finally{launches.delete(launch);}
      await context.addInitScript(()=>localStorage.setItem('openaec-office-instellingen',JSON.stringify({taal:'en',thema:'light'})));
      await context.route('**/*',async route=>{
        const req=route.request(),url=new URL(req.url());
        if(!['GET','HEAD'].includes(req.method())||url.origin!==origin){report.deniedRequests.push({method:req.method(),origin:url.origin,path:url.pathname});await route.abort('blockedbyclient');return;}
        await route.continue();
      });
      return context;
    };
    const restartContext=async(name,old)=>{await old.close();contexts.delete(old);return newContext(name);};
    const {runCases}=await import('./cases.mjs');
    const replacementBytes=await readFile(join(bound.outDir,'sjablonen/en/memo.docx'));
    assert.equal(sha256(replacementBytes),bound.receipt.files['sjablonen/en/memo.docx'],'Replacement template must be from this production manifest');
    const run=runCases({newContext,restartContext,url:hosted.url,output:bound.output,fixtures:bound.fixtures,replacementBytes,report});
    const deadline=new Promise((_,no)=>{timeout=setTimeout(()=>{stopped=true;no(Error('Work deadline; browser shutdown begins'));},Math.max(1,workDeadline-Date.now()));});
    await Promise.race([run,deadline]);run.catch(()=>{});live();assert.deepEqual(report.deniedRequests,[],'Unexpected network method/origin (including feedback)');assert.deepEqual(report.serverErrors,[],'Static production byte server error');report.passed=true;
  }catch(error){report.failure={message:String(error),stack:error.stack};}
  finally{
    stopped=true;clearTimeout(timeout);
    const pending=await Promise.allSettled([...launches]);for(const result of pending)if(result.status==='fulfilled')contexts.add(result.value);
    const closed=await Promise.allSettled([...contexts].map(context=>context.close()));report.cleanup.contexts=closed.every(result=>result.status==='fulfilled');
    if(httpServer){httpServer.closeAllConnections();await new Promise(ok=>httpServer.close(ok));report.cleanup.server=true;}
    try{
      await bound.verifier.verifyBuildReceipt({outDir:bound.outDir,route:request.build.route,receiptPath:bound.receiptPath,cwd:bound.appRoot});
      const after=await inspectOutput(bound.outDir);await writeFile(join(bound.output,'output-after.json'),JSON.stringify(after,null,2));assert.deepEqual(after,bound.before,'Production files/types/sizes/hash inventory changed');report.outputUnchanged=true;
      for(const fixture of bound.fixtures)assert.equal(sha256(await readFile(fixture.file)),fixture.sha256);
      report.sourceFixturesUnchanged=true;
    }catch(error){report.passed=false;report.postCheckFailure=String(error);}
    if(!report.cleanup.contexts||!report.cleanup.server)report.passed=false;
    report.finished=new Date().toISOString();report.withinAllocation=Date.now()<=Date.parse(request.allocation.expiresAt);if(!report.withinAllocation)report.passed=false;await writeFile(join(bound.output,'report.json'),JSON.stringify(report,null,2));
  }
  return report;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  try{assert.equal(process.argv.length,3,'Usage: node run.mjs <explicit-frozen-request.json>');const report=await consume(resolve(process.argv[2]));console.log(JSON.stringify({passed:report.passed,source:report.source,cases:report.cases.length}));process.exitCode=report.passed?0:1;}
  catch(error){console.error('NOT_STARTED: '+error.message);process.exitCode=3;}
}
