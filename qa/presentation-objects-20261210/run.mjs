/** Read-only production-output consumer. No builder and no development server. */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import http from 'node:http';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {authorize,allowedRequest} from './authority.mjs';
import {oracleFactory,sha} from './oracle.mjs';
import {runCases} from './cases.mjs';

const git=(cwd,...args)=>execFileSync('git',args,{cwd,encoding:'utf8'}).trim();
const qaRoot=path.resolve(fileURLToPath(new URL('../..',import.meta.url)));
export async function verifyQa(request){
  assert.equal(git(qaRoot,'status','--porcelain'),'','QA checkout must be clean');assert.equal(git(qaRoot,'rev-parse','HEAD'),request.qaSource);
  const raw=await fs.readFile(new URL('./files.json',import.meta.url));assert.equal(sha(raw),request.qaManifestSha256);const manifest=JSON.parse(raw);
  for(const [name,expected]of Object.entries(manifest.files)){assert(!name.includes('..'));assert.equal(sha(await fs.readFile(new URL(name,import.meta.url))),expected,`QA file changed ${name}`);}return manifest;
}
async function main(){
  const [requestFile,requestSha,appRootArg,outDirArg,receiptArg,outArg]=process.argv.slice(2);const raw=await fs.readFile(requestFile);assert.equal(sha(raw),requestSha);const r=authorize(JSON.parse(raw));
  assert.equal(process.platform,r.hostPlatform);
  assert.equal(process.env.PRESENTATION_OBJECTS_SUPERVISED,'1','Use reviewed external supervisor');assert.equal(Number(process.env.PRESENTATION_OBJECTS_PARENT_PID),process.ppid);assert.equal(Number(process.env.PRESENTATION_OBJECTS_EXPIRES),r.expiresAt);
  await verifyQa(r);const appRoot=await fs.realpath(appRootArg),outDir=await fs.realpath(outDirArg),receiptPath=await fs.realpath(receiptArg),out=path.resolve(outArg);
  assert(out.startsWith(qaRoot+path.sep+'.local'+path.sep));assert(!await fs.lstat(out).then(()=>true,e=>{if(e.code==='ENOENT')return false;throw e;}),'Fresh output only');await fs.mkdir(out,{recursive:true});
  const report={schema:'presentation-objects-browser-result-v1',requestSha256:requestSha,source:r.appSource,tree:r.appTree,qaSource:r.qaSource,started:new Date().toISOString(),mode:'headless-production-browser-NOT-native',passed:false,cases:[],errors:[],networkDenied:[],createdContexts:0,closedContexts:0,cleanup:{browser:false,server:false}};
  let server,browser,workTimer;const sockets=new Set();
  try{
    assert.equal(git(appRoot,'rev-parse','HEAD'),r.appSource);assert.equal(git(appRoot,'rev-parse','HEAD^{tree}'),r.appTree);assert.equal(sha(await fs.readFile(path.join(appRoot,'pnpm-lock.yaml'))),r.lockSha256);
    const intake=JSON.parse(await fs.readFile(new URL('./source-intake.json',import.meta.url)));for(const[name,digest]of Object.entries(intake.reviewedProductFiles))assert.equal(sha(execFileSync('git',['show','HEAD:'+name],{cwd:appRoot})),digest,`Relevant product source changed: ${name}`);
    const verifier=path.join(appRoot,'scripts/writer-proefbuild.mjs');assert.equal(sha(await fs.readFile(verifier)),r.verifierSha256);assert.equal(sha(await fs.readFile(receiptPath)),r.receiptSha256);
    const{verifyBuildReceipt}=await import(pathToFileURL(verifier).href);const receipt=await verifyBuildReceipt({outDir,route:r.route,receiptPath,cwd:appRoot});assert.equal(receipt.source,r.appSource);assert.equal(receipt.tree,r.appTree);report.productionReceipt=receipt;
    // Dependencies come only from the qualified app checkout, never the QA root.
    const require=createRequire(path.join(appRoot,'package.json')),external={};
    for(const name of ['playwright','fflate','@xmldom/xmldom']){const resolved=await fs.realpath(require.resolve(name));assert(resolved.startsWith(appRoot+path.sep+'node_modules'+path.sep),'External dependency escaped app checkout');external[name]={resolved,sha256:sha(await fs.readFile(resolved))};}report.dependencies=external;
    const sdkPath=await fs.realpath(path.join(appRoot,'node_modules/@betteroffice/pptx-react/dist',intake.keyboardQualification.relativeToEntry));assert(sdkPath.startsWith(appRoot+path.sep+'node_modules'+path.sep));assert.equal(JSON.parse(await fs.readFile(path.join(appRoot,'node_modules/@betteroffice/pptx-react/package.json'),'utf8')).version,intake.keyboardQualification.version);assert.equal(sha(await fs.readFile(sdkPath)),intake.keyboardQualification.moduleSha256,'SDK keyboard policy source changed');report.sdkKeyboardSource={path:sdkPath,sha256:intake.keyboardQualification.moduleSha256};
    const legacyPath=await fs.realpath(path.join(appRoot,'node_modules/@betteroffice/pptx-react/dist',intake.legacyInputQualification.module));assert(legacyPath.startsWith(appRoot+path.sep+'node_modules'+path.sep));assert.equal(sha(await fs.readFile(legacyPath)),intake.legacyInputQualification.sha256,'Actual legacy SDK stage source changed');report.legacyInputSource={path:legacyPath,sha256:intake.legacyInputQualification.sha256};
    const{chromium}=require('playwright'),zip=require('fflate'),{DOMParser}=require('@xmldom/xmldom'),oracle=oracleFactory({...zip,DOMParser});
    const fixture=await fs.readFile(new URL('./fixture.pptx',import.meta.url)),replacement=await fs.readFile(new URL('./replacement.png',import.meta.url));report.fixture={size:fixture.length,sha256:sha(fixture),oracle:oracle.inspect(fixture)};
    await fs.writeFile(path.join(out,'source.pptx'),fixture);
    const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.json':'application/json','.wasm':'application/wasm','.woff2':'font/woff2','.ttf':'font/ttf','.png':'image/png','.svg':'image/svg+xml','.ico':'image/x-icon'};
    let origin;server=http.createServer(async(req,res)=>{try{assert(['GET','HEAD'].includes(req.method));const name=allowedRequest(new URL(req.url,origin).href,origin,receipt.files,r.route),bytes=await fs.readFile(path.join(outDir,...name.split('/')));assert.equal(sha(bytes),receipt.files[name]);res.writeHead(200,{'Content-Type':mime[path.extname(name)]??'application/octet-stream','Cache-Control':'no-store','Cross-Origin-Opener-Policy':'same-origin','Cross-Origin-Embedder-Policy':'require-corp'});res.end(req.method==='HEAD'?undefined:bytes);}catch(error){report.networkDenied.push({url:req.url,error:String(error)});res.writeHead(403);res.end();}});server.on('connection',s=>{sockets.add(s);s.on('close',()=>sockets.delete(s));});await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});origin='http://127.0.0.1:'+server.address().port;report.origin=origin;
    browser=await chromium.launch({headless:true});report.browserVersion=browser.version();
    browser.on('disconnected',()=>{report.cleanup.browserDisconnected=true;});
    const install=async context=>{await context.route('**/*',async route=>{try{allowedRequest(route.request().url(),origin,receipt.files,r.route);assert(['GET','HEAD'].includes(route.request().method()));await route.continue();}catch(error){report.networkDenied.push({url:route.request().url(),error:String(error)});await route.abort('blockedbyclient');}});await context.routeWebSocket('**/*',ws=>{report.networkDenied.push({url:ws.url(),error:'WebSocket forbidden'});ws.close();});};
    // Apply routing before any new context page can navigate, including workers.
    const newContext=browser.newContext.bind(browser);browser.newContext=async opts=>{const c=await newContext(opts);await install(c);return c;};
    workTimer=setTimeout(()=>{report.deadlineExceeded=true;void browser?.close();},Math.max(1,r.workDeadline-Date.now()));
    await runCases({browser,origin,route:r.route,fixture,replacement,out,oracle,report,deadline:r.workDeadline,hostPlatform:r.hostPlatform});
    assert(Date.now()<r.workDeadline);assert.equal(report.closedContexts,report.createdContexts,'Every own context closed');assert.deepEqual(report.networkDenied,[]);assert.equal(sha(await fs.readFile(new URL('./fixture.pptx',import.meta.url))),sha(fixture));
    await verifyBuildReceipt({outDir,route:r.route,receiptPath,cwd:appRoot});await verifyQa(r);assert(Date.now()<r.workDeadline&&!report.deadlineExceeded,'Final work deadline exceeded');report.passed=true;
  }catch(error){report.failure={message:String(error),stack:error.stack};}
  finally{
    clearTimeout(workTimer);const clip=async(work)=>{let timer;try{return await Promise.race([work,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Cleanup deadline')),Math.max(1,r.cleanupDeadline-Date.now()));})]);}finally{clearTimeout(timer);}};
    try{if(browser){await clip(browser.close());report.cleanup.browser=true;}}catch(e){report.cleanup.browserError=String(e);report.passed=false;}
    try{if(server){for(const s of sockets)s.destroy();await clip(new Promise((resolve,reject)=>server.close(e=>e?reject(e):resolve())));report.cleanup.server=true;}}catch(e){report.cleanup.serverError=String(e);report.passed=false;}
    if(Date.now()>r.cleanupDeadline)report.passed=false;report.finished=new Date().toISOString();await fs.writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2));
  }
  process.exitCode=report.passed?0:1;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)await main();
