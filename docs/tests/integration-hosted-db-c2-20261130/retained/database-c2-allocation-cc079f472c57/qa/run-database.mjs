/** PREPARED, NOT EXECUTED. Requires a new explicitly enabled final-pin request. */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';
import { assertSupervised } from './db-contract.mjs';
import {descriptionField,checkpoint,installKeyObserver,retainFailureEvidence} from './diagnostics.mjs';
import { hash,git,inventory,products,privateEndpoint,verifyRequest,verifyPackage,verifyFixture } from './contracts.mjs';
const [requestFile,requestSha256]=process.argv.slice(2);
assert(requestFile&&requestSha256,'Usage: node run-hosted.mjs APPROVED_REQUEST.json EXACT_REQUEST_SHA256');
const request=await verifyRequest(requestFile,requestSha256);assertSupervised(request);assert.equal(request.syntheticDataOnly,true);assert.deepEqual(request.selectedShells,['database']);assert.equal(request.combinedWordDelete,false);assert.equal(request.packages.database.route,'/');
const require=createRequire(path.join(request.repo,'package.json'));
const {chromium}=require('playwright'),{unzipSync}=require('fflate'),{DOMParser}=require('@xmldom/xmldom');
const mod=process.platform==='darwin'?'Meta':'Control',wordKey=process.platform==='darwin'?'Alt+Backspace':'Control+Backspace';
const os={win32:'Windows',linux:'Linux',darwin:'macOS'}[process.platform];assert(os,'Unsupported test host platform');
const ns={w:'http://schemas.openxmlformats.org/wordprocessingml/2006/main',p:'http://schemas.openxmlformats.org/presentationml/2006/main',a:'http://schemas.openxmlformats.org/drawingml/2006/main'};
const report={status:'RUNNING',source:request.source,tree:request.tree,version:request.version,requestSha256,platform:process.platform,route:'/',qaCommit:request.qaCommit,executedQaSha256:hash(await fs.readFile(new URL(import.meta.url))),native:false,wordDeleteScope:request.combinedWordDelete?'REQUESTED':'NOT_REQUESTED',packages:[],packagesNotRun:Object.keys(products).filter(k=>!request.selectedShells.includes(k)),liveFeedbackPost:false,liveFeedbackBackendValidated:false,cleanup:[]};
let browser,server,origin,currentPackage,context,activePage;
const packageErrors=[],blockedExternal=[],mockRequests=[];
assert(Number.isSafeInteger(request.deadlineEpochMs)&&Date.now()+30000<request.deadlineEpochMs);
const deadlineTimer=setTimeout(()=>{report.deadlineReached=true;report.status='FAIL_DEADLINE';process.exitCode=1;void browser?.close().catch(()=>{});if(server)server.close();},Math.max(0,request.deadlineEpochMs-Date.now()-10000));
const mime={'.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.json':'application/json','.wasm':'application/wasm','.woff2':'font/woff2','.woff':'font/woff','.png':'image/png','.svg':'image/svg+xml','.ico':'image/x-icon'};
async function serve(pkg){
  server=http.createServer(async(req,res)=>{try{
    const url=new URL(req.url,'http://127.0.0.1');assert(url.pathname.startsWith(pkg.route),'Wrong hosted prefix');
    const name=decodeURIComponent(url.pathname.slice(pkg.route.length))||'index.html';assert(!name.includes('..')&&!name.includes('\\')&&pkg.receiptData.files[name],'Only receipt-bound production assets may be served');
    const file=path.resolve(pkg.output,name);assert(file.startsWith(pkg.output+path.sep));const bytes=await fs.readFile(file);assert.equal(hash(bytes),pkg.receiptData.files[name]);
    res.writeHead(200,{'Content-Type':mime[path.extname(name)]??'application/octet-stream','Cache-Control':'no-store','X-OOS-QA-Source':request.source});res.end(bytes);
  }catch(error){res.writeHead(404);res.end('Not in verified production package');packageErrors.push(String(error.message));}});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));origin=`http://127.0.0.1:${server.address().port}`;
}
async function launch(pkg){
  browser=await chromium.launch({headless:true});report.browserVersion=await browser.version();context=await browser.newContext({viewport:{width:1366,height:900},locale:'en-GB',serviceWorkers:'block'});
  const cdp=await browser.newBrowserCDPSession();const info=await cdp.send('SystemInfo.getProcessInfo');pkg.browserPids.push(info.processInfo.find(p=>p.type==='browser').id);await cdp.detach();
  await context.addInitScript(installKeyObserver);
  await context.addInitScript(()=>localStorage.setItem('openaec-office-instellingen',JSON.stringify({taal:'en',thema:'light'})));
  await context.route('**/*',async route=>{
    try{
    const req=route.request(),url=req.url();
    if(url.startsWith(origin+currentPackage.route))return route.continue();
    if(url===privateEndpoint){
      if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type'}});
      assert.equal(req.method(),'POST');const body=req.postDataJSON();mockRequests.push({shell:pkg.key,url,method:req.method(),body});
      return route.fulfill({status:200,headers:{'Access-Control-Allow-Origin':origin},contentType:'application/json',body:JSON.stringify({success:true,visibility:'private',githubIssueUrl:null,imageKeys:null})});
    }
    blockedExternal.push({url,method:req.method()});return route.abort('blockedbyclient');
    }catch(error){packageErrors.push('Intercept contract: '+String(error));await route.abort('blockedbyclient').catch(()=>{});}
  });
}
async function page(){
  const p=await context.newPage();activePage=p;p.setDefaultTimeout(30000);p.on('pageerror',e=>packageErrors.push(e.message));
  p.on('request',req=>{const u=req.url();if(u.includes('/@vite/')||u.includes('/@vite/client')||new URL(u).pathname.startsWith('/src/'))packageErrors.push('Development request: '+u);});
  const response=await p.goto(origin+currentPackage.route,{waitUntil:'domcontentloaded'});assert.equal(response.status(),200);assert.equal(new URL(p.url()).pathname,currentPackage.route);
  assert.equal(response.headers()['x-oos-qa-source'],request.source);
  assert.deepEqual(await p.evaluate(()=>[typeof window.__TAURI_INTERNALS__,typeof window.__TAURI__,typeof window.__TAURI_EVENT_PLUGIN_INTERNALS__]),['undefined','undefined','undefined']);
  assert.deepEqual(await p.evaluate(()=>['__TAURI_INTERNALS__' in window,'__TAURI__' in window,'__TAURI_EVENT_PLUGIN_INTERNALS__' in window]),[false,false,false]);
  return p;
}
function xml(bytes,kind){const files=unzipSync(bytes),name=kind==='writer'?'word/document.xml':'ppt/slides/slide1.xml';assert(files[name]);return new DOMParser().parseFromString(Buffer.from(files[name]).toString('utf8'),'application/xml');}
function text(bytes,kind){
  const tree=xml(bytes,kind);assert.equal(tree.getElementsByTagName('parsererror').length,0);
  if(kind==='writer')assert.equal(tree.getElementsByTagNameNS(ns.w,'tbl').length,0);
  else assert.equal(tree.getElementsByTagNameNS(ns.p,'sp').length,2,'No extra shape deletion');
  const base=kind==='writer'?tree:tree.getElementsByTagNameNS(ns.p,'sp')[0];assert(base);
  const nodes=base.getElementsByTagNameNS(kind==='writer'?ns.w:ns.a,'t');return Array.from(nodes).map(t=>t.textContent).join('');
}
async function open(kind,file){
  const p=await page();await p.locator('input[type=file]').first().setInputFiles(file);
  if(kind==='writer'){
    await p.locator('[data-testid=yrs-input]').waitFor({state:'attached',timeout:120000});await p.locator('.canvas-page canvas:visible').first().click({position:{x:150,y:100}});assert(await p.locator('[data-testid=yrs-input]').evaluate(e=>e===document.activeElement),'Writer focus preflight');await p.keyboard.press(mod+'+End');
  }else{const canvas=p.getByTestId('pptx-slide-canvas');await canvas.waitFor({timeout:120000});await canvas.dblclick({position:{x:210,y:170}});assert(await canvas.evaluate(e=>e.closest('[role=application]')===document.activeElement),'Presentation stage focus preflight');await p.keyboard.press('Home');await p.keyboard.press('End');}
  return p;
}
async function save(p,kind,name,expected){
  await p.keyboard.press(mod+'+Shift+s');const d=p.getByRole('dialog',{name:'Save as',exact:true});await d.getByLabel(/File name/i).fill(name);
  const next=p.waitForEvent('download');await d.getByRole('button',{name:'Save',exact:true}).click();const download=await next;
  const file=path.join(request.output,name+(kind==='writer'?'.docx':'.pptx'));await download.saveAs(file);await d.waitFor({state:'hidden'});
  const bytes=await fs.readFile(file),actual=text(bytes,kind);assert.equal(actual,expected);const record={name,kind,expected,actual,sha256:hash(bytes),bytes:bytes.length,file};
  currentPackage.cases.push(record);return record;
}
async function feedback(p,pkg){
  const before=mockRequests.length,button=p.getByRole('button',{name:'Send feedback',exact:true});assert.equal(await button.count(),1);await button.click();
  const d=p.getByRole('dialog',{name:'Send feedback',exact:true});await d.waitFor();
  const contextText=await d.locator('.office-feedback-context').innerText();assert.equal(contextText,products[pkg.key]+' \u00b7 '+request.version+' \u00b7 '+os+' \u00b7 browser');
  assert((await d.innerText()).includes('private review inbox'));assert.equal(await d.locator('input[type=file]').count(),0);assert.equal(await d.getByRole('link').count(),0);
  const record=async label=>{pkg.phase=label;return checkpoint(p,request,report,label);};
  await record('initial-open');
  const title=d.getByLabel('Title',{exact:true});let description=await descriptionField(d);assert(await title.evaluate(e=>e===document.activeElement));
  const beforeCancel=mockRequests.length;await title.fill('Cancelled DB draft');await record('before-initial-description-fill');description=await descriptionField(d);await description.fill('Synthetic cancelled draft; no submission.');assert.equal(await description.inputValue(),'Synthetic cancelled draft; no submission.');await record('after-initial-description-fill');
  await d.locator('.oa-modal-voet').getByRole('button',{name:'Cancel',exact:true}).click();await d.waitFor({state:'hidden'});assert.equal(mockRequests.length,beforeCancel);assert(await button.evaluate(e=>e===document.activeElement));await record('cancelled');
  await button.click();await d.waitFor();assert.equal(await title.inputValue(),'Cancelled DB draft');await record('reopened-before-title-edit');description=await descriptionField(d);
  await title.fill('Hosted private feedback word');await title.click();await p.keyboard.press('End');assert(await title.evaluate(e=>e===document.activeElement&&e.selectionStart===e.value.length&&e.selectionEnd===e.value.length));await record('before-title-word-delete');await p.keyboard.press(wordKey);await record('after-title-word-delete');assert.equal(await title.inputValue(),'Hosted private feedback ');
  await record('before-description-fill');description=await descriptionField(d);await description.fill('Synthetic intercepted integration check only. No real inbox submission.');await record('after-description-fill');assert.equal(await description.inputValue(),'Synthetic intercepted integration check only. No real inbox submission.');
  await d.getByRole('button',{name:'Send feedback',exact:true}).click();const status=d.getByRole('status');await status.waitFor();assert((await status.innerText()).includes('private review inbox'));assert.equal(await d.getByRole('link').count(),0);
  assert.equal(mockRequests.length,before+1);const req=mockRequests.at(-1),body=req.body;assert.deepEqual(Object.keys(body).sort(),['app','appVersion','category','message','website']);
  assert.equal(body.app,'open-office-studio');assert.equal(body.appVersion,request.version);assert.equal(body.website,'');assert.equal(body.category,'general');
  assert.equal(body.message,`Hosted private feedback\n\nSynthetic intercepted integration check only. No real inbox submission.\n\nProduct: ${products[pkg.key]}\nPlatform: ${os} \u00b7 browser`);
  const close=d.locator('.oa-modal-voet').getByRole('button',{name:'Close',exact:true});assert.equal(await close.count(),1);await close.click();await d.waitFor({state:'hidden'});
  pkg.feedback={buttonCount:1,context:contextText,cancelSentNothing:true,cancelRestoredFocus:true,cancelDraftRetained:true,privateMockRequests:1,payloadKeys:Object.keys(body).sort(),livePost:false};
}
async function combined(pkg){
  pkg.phase='focus-save-fresh-process-preflight';
  const fixtures={};for(const kind of ['writer','presentation']){const f=await verifyFixture(request,kind);assert.equal(text(f.bytes,kind),'Een mooi woord');const file=path.join(request.output,kind+'-fixture'+(kind==='writer'?'.docx':'.pptx'));await fs.writeFile(file,f.bytes);fixtures[kind]={...f,file};}
  const preflight={};
  for(const kind of ['writer','presentation']){const p=await open(kind,fixtures[kind].file);await p.keyboard.type('!');preflight[kind]=await save(p,kind,kind+'-preflight','Een mooi woord!');await p.close();}
  await browser.close();pkg.gracefulBrowserCloses++;await launch(pkg);
  for(const kind of ['writer','presentation']){const p=await open(kind,preflight[kind].file);await p.keyboard.type('?');await save(p,kind,kind+'-preflight-reopen-type','Een mooi woord!?');await p.close();}
  pkg.phase='combined-functional-cases';
  const saved={};
  for(const kind of ['writer','presentation']){
    let p=await open(kind,fixtures[kind].file);await p.keyboard.press(wordKey);saved[kind]=await save(p,kind,kind+'-word-delete','Een mooi ');
    if(kind==='presentation')await p.getByTestId('pptx-slide-canvas').click({position:{x:20,y:20}});
    await p.keyboard.press(mod+'+z');await save(p,kind,kind+'-undo','Een mooi woord');
    if(kind==='presentation')await p.getByTestId('pptx-slide-canvas').click({position:{x:20,y:20}});
    await p.keyboard.press(process.platform==='darwin'?'Meta+Shift+z':'Control+y');saved[kind]=await save(p,kind,kind+'-redo','Een mooi ');
    if(kind==='writer'){await feedback(p,pkg);await save(p,kind,'writer-after-feedback-modal','Een mooi ');}
    await p.close();
    p=await open(kind,fixtures[kind].file);await p.keyboard.press('Shift+ArrowLeft');await p.keyboard.press('Shift+ArrowLeft');await p.keyboard.press(wordKey);await save(p,kind,kind+'-selection-once','Een mooi woo');await p.close();
  }
  await browser.close();pkg.gracefulBrowserCloses++;await launch(pkg);
  for(const kind of ['writer','presentation']){const p=await open(kind,saved[kind].file);await save(p,kind,kind+'-fresh-process-reopen','Een mooi ');await p.keyboard.type('nieuw');await save(p,kind,kind+'-fresh-process-type','Een mooi nieuw');await p.screenshot({path:path.join(request.output,kind+'-fresh-process.png')});await p.close();}
  assert.equal(new Set(pkg.browserPids).size,pkg.browserPids.length);
}
try{
  for(const key of request.selectedShells){
    const pkg=await verifyPackage(request,key);pkg.cases=[];pkg.browserPids=[];pkg.gracefulBrowserCloses=0;currentPackage=pkg;
    await serve(pkg);await launch(pkg);
    if(key==='office'&&request.combinedWordDelete)await combined(pkg);else {const p=await page();await feedback(p,pkg);await p.close();}
    await browser.close();pkg.gracefulBrowserCloses++;browser=undefined;await new Promise(resolve=>server.close(resolve));server=undefined;
    assert.deepEqual(await inventory(pkg.output),pkg.receiptData.files,'Output changed during tests');
    assert.equal(packageErrors.length,0,packageErrors.join('\n'));assert.equal(blockedExternal.length,0,JSON.stringify(blockedExternal));
    report.packages.push({key,product:products[key],route:pkg.route,receiptSha256:pkg.receiptSha256,cases:pkg.cases,feedback:pkg.feedback,browserPids:pkg.browserPids,gracefulBrowserCloses:pkg.gracefulBrowserCloses,passed:true});
  }
  assert.equal(git(request.repo,'rev-parse','HEAD'),request.source);assert.equal(git(request.repo,'status','--porcelain'),'');
  assert(!report.deadlineReached,'DB allocation deadline reached');
  report.status=report.packagesNotRun.length?'PASS_SELECTED_PACKAGES_OTHER_SHELLS_OPEN':'PASS_SELECTED_HOSTED_BROWSER_SCOPE';
}catch(error){report.partialPackage=currentPackage?{key:currentPackage.key,cases:currentPackage.cases,browserPids:currentPackage.browserPids,receiptSha256:currentPackage.receiptSha256}:null;report.status='FAIL';report.failurePhase=currentPackage?.phase??'package-or-shell-contract';report.failure=String(error.stack??error);process.exitCode=1;}
finally{
  if(report.status.startsWith('FAIL'))await retainFailureEvidence(activePage,request,report).catch(error=>{report.failureEvidenceError=String(error);});
  clearTimeout(deadlineTimer);
  try{await browser?.close();report.cleanup.push('owned browser close completed');}catch(error){report.cleanup.push('browser cleanup error: '+String(error));report.status='FAIL_CLEANUP';process.exitCode=1;}
  try{if(server)await new Promise((resolve,reject)=>server.close(error=>error?reject(error):resolve()));report.cleanup.push('owned static server closed');}catch(error){report.cleanup.push('server cleanup error: '+String(error));report.status='FAIL_CLEANUP';process.exitCode=1;}
  report.mockRequests=mockRequests;report.blockedExternal=blockedExternal;report.errors=packageErrors;
  await fs.writeFile(path.join(request.output,'report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,packages:report.packages.map(p=>p.key),packagesNotRun:report.packagesNotRun,output:request.output}));
}
