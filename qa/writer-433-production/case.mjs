/** Imported by an allocated isolated CI host. Importing never starts a browser. */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {DOMParser} from '@xmldom/xmldom';
import {unzipSync,strFromU8} from 'fflate';
export const TEXT='BOLD ITALIC tail',HTML='<p><b>BOLD</b> <i>ITALIC</i> tail</p>';
const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const hash=b=>createHash('sha256').update(b).digest('hex');
export function readDocument(bytes){
  const zip=unzipSync(bytes);assert(zip['word/document.xml']);
  const doc=new DOMParser().parseFromString(strFromU8(zip['word/document.xml']),'application/xml');
  const nodes=(n,name)=>Array.from(n.getElementsByTagNameNS(W,name));
  const body=nodes(doc,'body')[0];assert(body);assert.equal(nodes(body,'tbl').length,0);
  return nodes(body,'p').map(p=>{
    const chars=[];let text='';
    for(const run of nodes(p,'r')){
      assert(Array.from(run.childNodes).filter(n=>n.nodeType===1).every(n=>n.namespaceURI===W&&['rPr','t'].includes(n.localName)),'No hidden inline controls in this fixture');
      const on=name=>{const props=Array.from(run.childNodes).find(n=>n.nodeType===1&&n.localName==='rPr'&&n.namespaceURI===W);const prop=props&&nodes(props,name)[0];return Boolean(prop&&!['0','false','off'].includes(prop.getAttributeNS(W,'val')));};
      const style={bold:on('b'),italic:on('i')};
      for(const t of nodes(run,'t')){text+=t.textContent;for(const _ of t.textContent)chars.push({...style});}
    }
    return {text,chars};
  });
}
function rich(chars,start){
  for(let i=0;i<TEXT.length;i++)assert.deepEqual(chars[start+i],{bold:i<4,italic:i>=5&&i<11},`Rich character ${i}`);
}
export function assertControl(paragraphs){
  assert.equal(paragraphs.length,1);assert.equal(paragraphs[0].text,'CONTROL: '+TEXT);rich(paragraphs[0].chars,9);
}
export function assertFast(paragraphs){
  assert.equal(paragraphs.length,2);assert.equal(paragraphs[0].text,'CONTROL: '+TEXT);rich(paragraphs[0].chars,9);
  const fast=paragraphs[1];assert.equal(fast.text,'FAST: '+TEXT+TEXT);
  for(const style of fast.chars.slice(6,6+TEXT.length))assert.deepEqual(style,{bold:false,italic:false},'First paste must be plain');
  rich(fast.chars,6+TEXT.length);
}

/** Parent owns producer/receipt/inventory gates, absolute watchdog and browser process. */
export async function runWriter433({browser,url,fixture,output,budget,allocation}){
  assert.equal(allocation?.executionApproved,true,'Disabled: root review and fresh allocation required');
  assert.equal(process.env.CI,'true','Real clipboard API case is restricted to an isolated CI host');
  for(const key of ['source','tree'])assert.match(allocation[key]??'',/^[a-f0-9]{40}$/);
  assert.match(allocation.receiptSha256??'',/^[a-f0-9]{64}$/);assert(allocation.reference);
  assert(budget.expiresAt<=allocation.deadlineMs&&allocation.deadlineMs>Date.now());budget.check();
  const origin=new URL(url).origin;assert(['127.0.0.1','localhost'].includes(new URL(url).hostname));
  const sourceParagraphs=readDocument(fixture);assert.equal(sourceParagraphs.length,1);assert.equal(sourceParagraphs[0].text,'','Qualified empty Writer template required');
  await fs.mkdir(output,{recursive:true});assert.equal((await fs.readdir(output)).length,0,'Fresh private case output');
  const report={status:'running',allocation,fixtureSha256:hash(fixture),clipboard:'Real Chromium Clipboard API on an isolated CI host; synthetic HTML/plain fixture, no clipboard shim or other native application',files:[],networkAttempts:[],pageErrors:[],cleanup:{},startedAtMs:Date.now(),nativeAcceptance:false};
  const contexts=new Set();let current,failure;
  const accelerator=process.platform==='darwin'?'Meta':'Control';
  async function focus(){
    const witness=await current.page.evaluate(()=>{const e=document.activeElement;return {tag:e?.tagName,editor:e?.classList.contains('paged-editor__yrs-input'),story:e?.getAttribute('data-yrs-story'),readOnly:e?.readOnly};});
    assert.deepEqual(witness,{tag:'TEXTAREA',editor:true,story:'body',readOnly:false},'Actual editable Writer body owns input');
  }
  async function close(context,deadline=allocation.deadlineMs){
    if(!context)return;let timer;
    try{await Promise.race([context.close(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Own context cleanup timeout')),Math.max(1,Math.min(4000,deadline-Date.now())));})]);contexts.delete(context);}finally{clearTimeout(timer);}
  }
  async function open(bytes,name){
    const context=await browser.newContext({viewport:{width:1440,height:1100},locale:'en-US',serviceWorkers:'block',acceptDownloads:true,permissions:['clipboard-read','clipboard-write']});contexts.add(context);
    await context.route('**/*',route=>{const u=new URL(route.request().url());if(['blob:','data:'].includes(u.protocol)||u.origin===origin)return route.continue();report.networkAttempts.push(u.origin+u.pathname);return route.abort('blockedbyclient');});
    await context.routeWebSocket('**/*',socket=>{report.networkAttempts.push(socket.url());socket.close();});
    const page=await context.newPage();current={context,page};page.setDefaultTimeout(budget.timeout(20000));page.on('pageerror',e=>report.pageErrors.push(String(e)));
    await page.addInitScript(()=>localStorage.setItem('openaec-office-instellingen',JSON.stringify({taal:'en',thema:'light',spelling:{controleren:false,autocorrectie:false}})));
    await page.goto(url);await page.bringToFront();assert.equal(await page.evaluate(()=>Boolean(window.__TAURI_INTERNALS__||window.__writerApis||window.__writerWarmup||document.querySelector('script[src*="/@vite/client"]'))),false,'Production browser route without native/test bridge');
    await page.locator('.office input[type=file]').first().setInputFiles({name,mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',buffer:bytes});
    const canvas=page.locator('.office-tabpaneel:not([hidden]) .canvas-page canvas').first();await canvas.waitFor({timeout:budget.timeout(60000)});await page.evaluate(()=>document.fonts.ready);
    await canvas.click({position:{x:200,y:100}});await focus();await page.keyboard.press(`${accelerator}+Home`);return current;
  }
  async function save(label){
    const {page}=current;await focus();const pending=page.waitForEvent('download',{timeout:budget.timeout(20000)});pending.catch(()=>{});
    const dialog=page.getByRole('dialog',{name:'Save as',exact:true});
    const action=Promise.race([pending.then(()=> 'download'),dialog.waitFor({timeout:budget.timeout(20000)}).then(()=> 'dialog')]);action.catch(()=>{});
    await page.keyboard.press(`${accelerator}+s`);
    const route=await action;if(route==='dialog'){await dialog.getByLabel(/File name/i).fill(label);await dialog.getByRole('button',{name:'Save',exact:true}).click();}
    const download=await pending;assert.match(download.suggestedFilename(),/\.docx$/);await download.saveAs(path.join(output,label+'.docx'));
    (report.saveRoutes??=[]).push({label,route});
    const bytes=await fs.readFile(path.join(output,label+'.docx'));report.files.push({name:label+'.docx',sha256:hash(bytes)});return bytes;
  }
  try{
    await open(fixture,'Writer433.docx');const page=current.page;
    report.clipboardReadback=await page.evaluate(async({text,html})=>{await navigator.clipboard.write([new ClipboardItem({'text/plain':new Blob([text],{type:'text/plain'}),'text/html':new Blob([html],{type:'text/html'})})]);const [item]=await navigator.clipboard.read();return {plain:await(await item.getType('text/plain')).text(),html:await(await item.getType('text/html')).text()};},{text:TEXT,html:HTML});
    assert.equal(report.clipboardReadback.plain,TEXT);assert.match(report.clipboardReadback.html,/<b>BOLD<\/b>/);
    // Passive trusted event observer only; it never sets editor/engine state.
    await page.evaluate(()=>{window.__writer433Log=[];document.addEventListener('keydown',e=>{if(e.code==='KeyV'&&(e.ctrlKey||e.metaKey))window.__writer433Log.push({kind:'key',plain:e.shiftKey,at:performance.now(),trusted:e.isTrusted});},true);document.addEventListener('paste',e=>window.__writer433Log.push({kind:'paste',at:performance.now(),trusted:e.isTrusted,types:[...(e.clipboardData?.types??[])]}),true);});
    await page.keyboard.type('CONTROL: ');await page.keyboard.press(`${accelerator}+v`);assertControl(readDocument(await save('control')));
    await focus();await page.keyboard.press(`${accelerator}+End`);await page.keyboard.press('Enter');await page.keyboard.type('FAST: ');
    await page.keyboard.press(`${accelerator}+Shift+v`);await page.keyboard.press(`${accelerator}+v`);
    report.inputEvents=await page.evaluate(()=>window.__writer433Log);const keys=report.inputEvents.filter(e=>e.kind==='key');assert.equal(keys.length,3);assert(keys.every(e=>e.trusted));assert.deepEqual(keys.map(e=>e.plain),[false,true,false]);
    report.chordGapMs=keys[2].at-keys[1].at;
    const fast=await save('fast');
    if(!(report.chordGapMs>0&&report.chordGapMs<1500)){report.failureKind='INCONCLUSIVE_TIMING';throw Error('Required fast chord gap not achieved; original DOCX retained, no automatic retry');}
    const expected=readDocument(fast);assertFast(expected);
    await page.keyboard.press(`${accelerator}+z`);const undo=readDocument(await save('undo'));assert.notDeepEqual(undo,expected,'Undo changes the actual document; no paste-granularity assumption');
    await page.keyboard.press(`${accelerator}+y`);const redo=await save('redo');assert.deepEqual(readDocument(redo),expected,'Redo restores exact text/bold/italic projection');
    await page.screenshot({path:path.join(output,'after-fast-redo.png'),timeout:budget.timeout(5000)});await close(current.context);current=null;
    await open(redo,'Writer433-reopened.docx');assertFast(readDocument(await save('reopened')));await current.page.screenshot({path:path.join(output,'reopened.png'),timeout:budget.timeout(5000)});
    assert.deepEqual(report.networkAttempts,[]);assert.deepEqual(report.pageErrors,[]);budget.check();report.status='passed';
  }catch(e){failure=e;report.status='failed';report.error=String(e.stack??e);const remaining=budget.expiresAt-Date.now();if(remaining>0)await current?.page.screenshot({path:path.join(output,'failure.png'),timeout:Math.max(1,Math.min(2000,remaining))}).catch(()=>{});}
  finally{
    const deadline=Math.min(allocation.deadlineMs,Date.now()+5000);report.cleanup.errors=[];
    for(const context of contexts)try{await close(context,deadline);}catch(e){report.cleanup.errors.push(String(e));}
    report.cleanup.contextsClosed=contexts.size===0;report.cleanup.desktopRecordingStarted=false;report.finishedAtMs=Date.now();
    if(!report.cleanup.contextsClosed||report.finishedAtMs>=allocation.deadlineMs){report.status='failed';failure??=Error('Cleanup/deadline not confirmed');}
    await fs.writeFile(path.join(output,'report.json'),JSON.stringify(report,null,2)+'\n');
  }
  if(failure)throw failure;return report;
}
