/** Import-only, parent-owned production browser/clock; no app APIs or process manager. */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {TEXT,HTML,qualifyFixture,inspectDocx,assertPlain,assertRich} from './oracle.mjs';
export const SOURCE='55944b6442c90074f53e9c02659993582a575710',TREE='daa88666552ce6194da294643d77d0e9c0b1616a';
const FIXTURE='d9086d4aa437d814620135a6dffb06ff940a9dbf5c34a6589d537d9112c41f74',hash=b=>createHash('sha256').update(b).digest('hex');
export async function runWriterPasteOptions({browser,url,fixture,output,budget,allocation}){
  assert.equal(allocation?.executionApproved,true,'Disabled: root reviewed source/output/allocation required');
  assert.equal(process.env.CI,'true','Real clipboard belongs only to the isolated CI host');assert.equal(allocation.source,SOURCE);assert.equal(allocation.tree,TREE);
  assert.match(allocation.receiptSha256??'',/^[a-f0-9]{64}$/);assert(allocation.reference);assert(budget.expiresAt<=allocation.deadlineMs);budget.check();
  assert(budget.expiresAt-Date.now()<=300000,'Use the same original parent five-minute clock, no reset');
  const parsed=new URL(url),origin=parsed.origin;assert(['localhost','127.0.0.1'].includes(parsed.hostname));assert(['/','/office/'].includes(parsed.pathname));
  assert.equal(hash(fixture),FIXTURE);const destination=qualifyFixture(fixture);assert.equal(browser.browserType().name(),'chromium');
  await fs.mkdir(output,{recursive:true});assert.equal((await fs.readdir(output)).length,0,'Private fresh output');
  const report={status:'running',allocation,source:SOURCE,tree:TREE,route:parsed.pathname,fixtureSha256:hash(fixture),destination,browserVersion:browser.version(),clipboard:'Real Chromium Clipboard API, synthetic external HTML/plain; no shim, replay or other-native-app claim',checkpoints:{},files:[],stages:[],networkAttempts:[],pageErrors:[],cleanup:{},startedAtMs:Date.now()};
  const contexts=new Set();let current,failure;
  const accelerator=process.platform==='darwin'?'Meta':'Control',mark=name=>report.stages.push({name,wallMs:Date.now()});
  async function bounded(action,ms=2000,deadline=budget.expiresAt){let timer;try{const left=deadline-Date.now();assert(left>0,'Parent deadline reached');return await Promise.race([action(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Owned UI/observation deadline')),Math.min(ms,left));})]);}finally{clearTimeout(timer);}}
  async function focus(label){
    const witness=await bounded(()=>current.page.evaluate(()=>{const e=document.activeElement;return {tag:e?.tagName,editor:e?.classList.contains('paged-editor__yrs-input'),story:e?.getAttribute('data-yrs-story'),readOnly:e?.readOnly};}));
    (report.focusWitnesses??=[]).push({label,wallMs:Date.now(),...witness});assert.deepEqual(witness,{tag:'TEXTAREA',editor:true,story:'body',readOnly:false});
  }
  async function close(context,deadline=allocation.deadlineMs){if(!context)return;await bounded(()=>context.close(),4000,deadline);contexts.delete(context);}
  async function logs(){return bounded(()=>current.page.evaluate(()=>window.__pasteOptionsLog??[]));}
  async function open(arm){
    budget.check();mark(arm+':open');const context=await bounded(()=>browser.newContext({viewport:{width:1440,height:1100},locale:'en-US',serviceWorkers:'block',acceptDownloads:true,permissions:['clipboard-read','clipboard-write']}),5000);contexts.add(context);
    await context.route('**/*',route=>{const u=new URL(route.request().url());if(['blob:','data:'].includes(u.protocol)||u.origin===origin)return route.continue();report.networkAttempts.push(u.origin+u.pathname);return route.abort('blockedbyclient');});
    await context.routeWebSocket('**/*',socket=>{report.networkAttempts.push(socket.url());socket.close();});
    const page=await context.newPage();current={context,page,arm};page.setDefaultTimeout(budget.timeout(15000));page.on('pageerror',e=>report.pageErrors.push(String(e)));
    await page.addInitScript(()=>{
      localStorage.setItem('openaec-office-instellingen',JSON.stringify({taal:'en',thema:'light',spelling:{controleren:false,autocorrectie:false}}));window.__pasteOptionsLog=[];
      const owner=e=>({tag:e?.tagName,editor:e?.classList?.contains('paged-editor__yrs-input')??false,story:e?.getAttribute?.('data-yrs-story')??null});
      const record=e=>{if(window.__pasteOptionsLog.length>=100)return;const data={kind:e.type,trusted:e.isTrusted,at:performance.now(),wallMs:Date.now(),target:owner(e.target),focus:owner(document.activeElement)};
        if(e.type==='paste')Object.assign(data,{types:[...(e.clipboardData?.types??[])],plain:e.clipboardData?.getData('text/plain'),html:e.clipboardData?.getData('text/html')});
        if(e.type==='keydown'){if(e.code!=='KeyV')return;Object.assign(data,{code:e.code,ctrl:e.ctrlKey,meta:e.metaKey,shift:e.shiftKey,alt:e.altKey});}
        if(e.type==='click'){const button=e.target instanceof Element?e.target.closest('.tekst-plakopties button'):null;if(!button)return;Object.assign(data,{label:button.textContent,role:button.getAttribute('role')});}
        window.__pasteOptionsLog.push(data);};
      for(const type of ['paste','keydown','click'])document.addEventListener(type,record,true);
    });
    await page.goto(url);await page.bringToFront();assert.equal(await bounded(()=>page.evaluate(()=>Boolean(window.__TAURI_INTERNALS__||window.__writerApis||document.querySelector('script[src*="/@vite/client"]')))),false,'Qualified production browser only');
    await page.locator('.office input[type=file]').first().setInputFiles({name:'PasteOptions.docx',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',buffer:fixture});
    const canvas=page.locator('.office-tabpaneel:not([hidden]) .canvas-page canvas').first();await canvas.waitFor({timeout:budget.timeout(60000)});await bounded(()=>page.evaluate(()=>document.fonts.ready),10000);
    await canvas.click({position:{x:200,y:100}});await focus(arm+':body');
    const readback=await bounded(()=>page.evaluate(async({text,html})=>{await navigator.clipboard.write([new ClipboardItem({'text/plain':new Blob([text],{type:'text/plain'}),'text/html':new Blob([html],{type:'text/html'})})]);const [item]=await navigator.clipboard.read();return {plain:await(await item.getType('text/plain')).text(),html:await(await item.getType('text/html')).text()};},{text:TEXT,html:HTML}),5000);
    assert.equal(readback.plain,TEXT);assert(readback.html.includes('Courier New')&&readback.html.includes('<b>BOLD</b> <i>ITALIC</i>'));report.checkpoints[arm]={clipboardReadback:readback};
    mark(arm+':paste');await bounded(()=>page.keyboard.press(`${accelerator}+v`));
    const button=page.locator('.tekst-plakopties .tekst-plakopties-knop');await button.waitFor({state:'visible',timeout:budget.timeout(15000)});assert.equal(await button.count(),1);
    report.checkpoints[arm].optionsVisibleBeforeSave=true;mark(arm+':optionsVisible');return button;
  }
  async function save(label){
    const {page}=current;await focus(label+':save');mark(label+':save-start');const pending=page.waitForEvent('download',{timeout:budget.timeout(15000)});pending.catch(()=>{});
    const dialog=page.getByRole('dialog',{name:'Save as',exact:true}),action=Promise.race([pending.then(()=> 'download'),dialog.waitFor({timeout:budget.timeout(15000)}).then(()=> 'dialog')]);action.catch(()=>{});
    await bounded(()=>page.keyboard.press(`${accelerator}+s`));const route=await action;
    if(route==='dialog'){await dialog.getByLabel(/File name/i).fill(label);await dialog.getByRole('button',{name:'Save',exact:true}).click();}
    const download=await pending;assert.match(download.suggestedFilename(),/\.docx$/);const file=path.join(output,label+'.docx');await download.saveAs(file);const bytes=await fs.readFile(file);
    report.files.push({name:label+'.docx',bytes:bytes.length,sha256:hash(bytes),route});mark(label+':retained');return bytes;
  }
  function delivery(events){
    assert(events.length<100);const pastes=events.filter(e=>e.kind==='paste'),keys=events.filter(e=>e.kind==='keydown');assert.equal(pastes.length,1);assert.equal(keys.length,1);
    const e=pastes[0];assert(e.trusted&&e.target.editor&&e.target.story==='body'&&e.focus.editor&&e.focus.story==='body');assert.equal(e.plain,TEXT);assert.deepEqual([...e.types].sort(),['text/html','text/plain']);assert(e.html.includes('Courier New')&&e.html.includes('<b>BOLD</b> <i>ITALIC</i>'));
    assert(keys[0].trusted&&!keys[0].shift&&!keys[0].alt);assert.equal(keys[0].meta,process.platform==='darwin');assert.equal(keys[0].ctrl,process.platform!=='darwin');
  }
  try{
    // Independent untouched rich control: its Save cannot hide the primary arm's menu.
    await open('default-rich');await current.page.screenshot({path:path.join(output,'default-rich.png'),timeout:budget.timeout(5000)});
    const rich=await save('default-rich');report.checkpoints['default-rich'].projection=inspectDocx(rich);report.checkpoints['default-rich'].events=await logs();delivery(report.checkpoints['default-rich'].events);assertRich(report.checkpoints['default-rich'].projection);
    await close(current.context);current=null;
    const button=await open('text-only');await button.click();
    const menu=current.page.getByRole('menu',{name:'Paste Options',exact:true});await menu.waitFor({timeout:budget.timeout(5000)});
    const keep=menu.getByRole('menuitemradio',{name:/Keep Source Formatting/}),only=menu.getByRole('menuitemradio',{name:'Keep Text Only',exact:true});
    const witness={keepLabel:await keep.textContent(),keepChecked:await keep.getAttribute('aria-checked'),textLabel:await only.textContent(),textChecked:await only.getAttribute('aria-checked')};report.checkpoints['text-only'].menu=witness;assert.equal(witness.keepChecked,'true');assert.equal(witness.textChecked,'false');
    await current.page.screenshot({path:path.join(output,'text-only-menu.png'),timeout:budget.timeout(5000)});mark('text-only:choose');await only.click();await focus('text-only:after-choice');
    await current.page.screenshot({path:path.join(output,'text-only.png'),timeout:budget.timeout(5000)});
    const plain=await save('text-only');report.checkpoints['text-only'].projection=inspectDocx(plain);report.checkpoints['text-only'].events=await logs();delivery(report.checkpoints['text-only'].events);
    assert(report.checkpoints['text-only'].events.some(e=>e.kind==='click'&&e.role==='menuitemradio'&&e.trusted&&e.label.includes('Keep Text Only')),'Real UI option click required');assertPlain(report.checkpoints['text-only'].projection,destination);
    assert.deepEqual(report.pageErrors,[]);assert.deepEqual(report.networkAttempts,[]);budget.check();report.status='passed';
  }catch(e){failure=e;report.status='failed';report.error=String(e.stack??e);const end=Math.min(budget.expiresAt,Date.now()+2000);if(current&&end>Date.now())await Promise.all([bounded(()=>current.page.evaluate(()=>window.__pasteOptionsLog??[]),2000,end).then(log=>{report.failureEvents=log;}).catch(x=>{report.observationError=String(x);}),current.page.screenshot({path:path.join(output,'failure.png'),timeout:Math.max(1,end-Date.now())}).catch(x=>{report.screenshotError=String(x);})]);}
  finally{
    report.cleanup.errors=[];const end=Math.min(allocation.deadlineMs,Date.now()+5000);
    for(const context of contexts)try{await close(context,end);}catch(e){report.cleanup.errors.push(String(e));}
    report.cleanup.contextsClosed=contexts.size===0;report.cleanup.cdpStarted=false;report.cleanup.recordingStarted=false;report.finishedAtMs=Date.now();
    if(!report.cleanup.contextsClosed||report.finishedAtMs>=allocation.deadlineMs){failure??=Error('Own cleanup/deadline not confirmed');report.status='failed';}
    await fs.writeFile(path.join(output,'report.json'),JSON.stringify(report,null,2)+'\n');
  }
  if(failure)throw failure;return report;
}
