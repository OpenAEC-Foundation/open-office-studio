import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {createServer} from 'node:http';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {hash,validateRequest,verifyQa,verifyBundle,verifyOrigin,regularPath,validateSeparateLane,qualifySeparateReview} from './contracts.mjs';
import {createInteractionBudget} from '../../scripts/windows-saveas-budget-20261130.mjs';
import {runCases} from './cases.mjs';
const [requestFile,requestSha256]=process.argv.slice(2),raw=readFileSync(requestFile);assert.equal(hash(raw),requestSha256);
const r=validateRequest(JSON.parse(raw));assert.equal(process.platform,r.hostPlatform);
assert.equal(process.env.B401_SUPERVISED,'1');assert.equal(process.env.B401_PARENT_PID,String(process.ppid));assert.equal(process.env.B401_DEADLINE,String(r.deadlineMs));
const output=path.resolve(r.output);assert(!(await fs.readdir(output)).includes('report.json'),'No retry/overwrite');
const report={status:'running',source:r.source,tree:r.tree,version:r.version,qaSource:r.qaSource,requestSha256,origin:r.origin,route:'/office/',productionOutput:true,nativeAcceptance:false,cleanup:{},limits:['Only new footnote insertion and subsequent body edit history/save/fresh-context import; no other note kinds or native acceptance.']};
let server,browserServer,browser;
const budget=createInteractionBudget(r.deadlineMs-Date.now()-30000,{onExpire:()=>{report.timedOut=true;void browserServer?.kill().catch(()=>{});server?.closeAllConnections();}});
const stopWithin=async(operation,ms)=>{
  let timer;try{return await Promise.race([operation(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Bounded cleanup timeout')),Math.max(1,Math.min(ms,r.deadlineMs-Date.now())));})]);}finally{clearTimeout(timer);}
};
try{
  await budget.run(async()=>{
    await verifyQa(r);
    const python=await regularPath(r.pythonExecutable);assert((await fs.lstat(python)).isFile());assert.equal(hash(await fs.readFile(python)),r.pythonSha256,'Qualified archive-audit interpreter bytes');
    report.archiveInterpreter={path:python,sha256:r.pythonSha256};
    let qualifiedBuild;
    if(r.separatelyQualifiedBuild){
      const lane=validateSeparateLane(r),proof=await regularPath(lane.proofArchivePath),review=await regularPath(lane.reviewReceiptPath);
      const rawReview=await fs.readFile(review);assert.equal(hash(rawReview),lane.reviewReceiptSha256,'Actual separate build-output review receipt');
      qualifySeparateReview(JSON.parse(rawReview));
      qualifiedBuild=JSON.parse(execFileSync(python,['-B',fileURLToPath(new URL('../bookmarks401-production/qualified-failed-joint.py',import.meta.url)),proof],{encoding:'utf8',windowsHide:true,timeout:budget.timeout(30000)}));
      report.separatelyQualifiedBuild={...qualifiedBuild,producerReviewReceiptSha256:lane.reviewReceiptSha256};
    }
    report.apiBinding=await verifyOrigin(r,budget.signal,qualifiedBuild);
    const pkg=await verifyBundle(r,()=>budget.check());report.bundle={receiptSha256:pkg.receiptSha256,envelopeSha256:pkg.envelopeSha256,files:Object.keys(pkg.files).length};
    assert(Date.parse(pkg.receipt.createdAt)>=Date.parse(report.apiBinding.job.started_at)&&Date.parse(pkg.receipt.createdAt)<=Date.parse(report.apiBinding.job.completed_at),'Receipt belongs to the selected actual producer job window');
    report.archive=JSON.parse(execFileSync(python,['-B',fileURLToPath(new URL('../bookmarks401-production/verify-archive.py',import.meta.url)),path.resolve(requestFile)],{encoding:'utf8',windowsHide:true,timeout:budget.timeout(120000)}));
    const root=await regularPath(r.bundle.directory),badRequests=[];
    const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.css':'text/css','.wasm':'application/wasm','.woff2':'font/woff2','.woff':'font/woff','.ttf':'font/ttf','.otf':'font/otf','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon'};
    server=createServer(async(req,res)=>{
      try{
        assert(['GET','HEAD'].includes(req.method));const pathname=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
        assert(pathname.startsWith('/office/'));const name=pathname==='/office/'?'index.html':pathname.slice('/office/'.length);
        assert(Object.hasOwn(pkg.files,name));const file=await regularPath(path.join(root,name));
        assert(path.relative(root,file)&&!path.relative(root,file).startsWith('..'));
        const bytes=await fs.readFile(file);assert.equal(hash(bytes),pkg.files[name]);
        res.writeHead(200,{'Content-Type':types[path.extname(name)]??'application/octet-stream','Cache-Control':'no-store'});res.end(req.method==='HEAD'?undefined:bytes);
      }catch(e){badRequests.push({url:req.url,error:String(e)});res.writeHead(404);res.end();}
    });
    await new Promise((done,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',done);});
    const env={...process.env};delete env.GH_TOKEN;delete env.GITHUB_TOKEN;
    browserServer=await chromium.launchServer({headless:true,timeout:budget.timeout(30000),env});
    browser=await chromium.connect(browserServer.wsEndpoint(),{timeout:budget.timeout(10000)});report.browserVersion=browser.version();
    const fixture=await fs.readFile(path.join(r.bundle.directory,'templates/nieuw.docx'));
    await runCases({browser,url:`http://127.0.0.1:${server.address().port}/office/`,output,fixture,budget,report});
    assert.deepEqual(badRequests,[]);await verifyBundle(r,()=>budget.check());report.status='cases-passed-pending-cleanup';
  });
}catch(e){report.status='failed';report.error=String(e.stack??e);process.exitCode=1;}
finally{
  budget.dispose();
  try{if(browserServer)await stopWithin(()=>browserServer.close(),10000);report.cleanup.browserClosed=true;}
  catch(e){report.cleanup.browserCloseError=String(e);try{await stopWithin(()=>browserServer.kill(),3000);}catch(k){report.cleanup.browserKillError=String(k);}report.status='failed';process.exitCode=1;}
  try{if(server){server.closeAllConnections();await stopWithin(()=>new Promise((done,reject)=>server.close(e=>e?reject(e):done())),3000);}report.cleanup.serverClosed=true;}
  catch(e){report.cleanup.serverError=String(e);report.status='failed';process.exitCode=1;}
  if(report.timedOut||Date.now()>=r.deadlineMs){report.status='failed';process.exitCode=1;}
  if(report.status==='cases-passed-pending-cleanup'&&report.cleanup.browserClosed&&report.cleanup.serverClosed)report.status='passed';
  report.cleanup.desktopRecordingStarted=false;report.finishedAtMs=Date.now();
  await fs.writeFile(path.join(output,'report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,cleanup:report.cleanup,error:report.error}));
}
