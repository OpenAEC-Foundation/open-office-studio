/** Imported by an allocated isolated CI host. Importing never starts a browser. */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {DOMParser} from '@xmldom/xmldom';
import {unzipSync,strFromU8} from 'fflate';
import {functionalMacPlain,MAC_PLAIN_COMMAND} from './mac-input.mjs';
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
function plain(chars){for(const style of chars)assert.deepEqual(style,{bold:false,italic:false},'Prefix/plain contribution must stay plain');}
export function documentBoundaryShortcuts(platform){return platform==='darwin'?{start:'Meta+ArrowUp',end:'Meta+ArrowDown'}:{start:'Control+Home',end:'Control+End'};}
export function pasteShortcuts(platform,mode='native-chord'){
  if(platform!=='darwin')return {ordinary:'Control+v',plain:'Control+Shift+v',writerIntentCoverage:true,qualification:'Writer plain-intent keyboard route and real browser paste delivery.'};
  assert(['native-chord','cdp-edit-command'].includes(mode));
  return mode==='cdp-edit-command'?{ordinary:'Meta+v',plain:'CDP Shift+Meta+KeyV / '+MAC_PLAIN_COMMAND,writerIntentCoverage:true,physicalShortcutClaim:false,qualification:'Explicit Chromium functional edit-command lane. Shift+Meta with no Alt matches actual Writer intent setter; real paste delivery required.'}:{ordinary:'Meta+v',plain:'Meta+Alt+Shift+v',writerIntentCoverage:false,physicalShortcutClaim:false,qualification:'Native Chrome Mac chord control; actual delivery required, not a physical shortcut PASS. Option does not exercise Writer CtrlShiftV intent.'};
}
export function qualifyDelivery(log,platform,phase='pair',mode='native-chord'){
  try{
    assert(log.length<200,'Passive event capacity exhausted');
    const keys=log.filter(e=>e.kind==='keydown'&&e.code==='KeyV'&&(e.ctrl||e.meta)),pastes=log.filter(e=>e.kind==='paste'),count=phase==='control'?1:3;
    assert.equal(keys.length,count,'Expected actual paste-command keydowns');assert.equal(pastes.length,count,'Each command must deliver a genuine paste event');
    for(let i=1;i<log.length;i++)assert(log[i].at>=log[i-1].at,'Recorded input events must be in time order');
    const owner=o=>o?.tag==='TEXTAREA'&&o.editor&&o.story==='body';
    for(const e of [...keys,...pastes])assert(e.trusted&&owner(e.target)&&owner(e.focus),'Trusted paste/input must belong to Writer body');
    assert.deepEqual(keys.map(e=>e.plain),phase==='control'?[false]:[false,true,false]);
    for(const [i,e]of keys.entries()){assert.equal(e.meta,platform==='darwin');assert.equal(e.ctrl,platform!=='darwin');assert.equal(e.alt,platform==='darwin'&&mode==='native-chord'&&i===1);}
    for(const [i,e]of pastes.entries()){
      assert.equal(e.plainText,TEXT);assert.deepEqual([...e.types].sort(),i===1?['text/plain']:['text/html','text/plain']);
      if(i===1)assert.equal(e.html,'');else assert(e.html.includes('<b>BOLD</b> <i>ITALIC</i>'));
    }
    if(phase==='control')return {pasteCount:1,qualified:true};
    const chordGapMs=keys[2].at-keys[1].at;assert(chordGapMs>0&&chordGapMs<1500,'Required fast keyboard gap');
    return {pasteCount:3,qualified:true,chordGapMs,writerIntentCoverage:pasteShortcuts(platform,mode).writerIntentCoverage};
  }catch(e){e.code='DELIVERY_NOT_QUALIFIED';throw e;}
}
export function assertControl(paragraphs){
  assert.equal(paragraphs.length,1);assert.equal(paragraphs[0].text,'CONTROL: '+TEXT);plain(paragraphs[0].chars.slice(0,9));rich(paragraphs[0].chars,9);
}
export function assertFast(paragraphs){
  assert.equal(paragraphs.length,2);assertControl([paragraphs[0]]);
  const fast=paragraphs[1];assert.equal(fast.text,'FAST: '+TEXT+TEXT);
  plain(fast.chars.slice(0,6+TEXT.length));
  rich(fast.chars,6+TEXT.length);
}

/** Parent owns producer/receipt/inventory gates, absolute watchdog and browser process. */
export async function runWriter433({browser,url,fixture,output,budget,allocation}){
  assert.equal(allocation?.executionApproved,true,'Disabled: root review and fresh allocation required');
  assert.equal(process.env.CI,'true','Real clipboard API case is restricted to an isolated CI host');
  for(const key of ['source','tree'])assert.match(allocation[key]??'',/^[a-f0-9]{40}$/);
  assert.match(allocation.receiptSha256??'',/^[a-f0-9]{64}$/);assert(allocation.reference);
  assert(budget.expiresAt<=allocation.deadlineMs&&allocation.deadlineMs>Date.now());budget.check();
  assert(budget.expiresAt-Date.now()<=300000,'Keep the existing five-minute parent interaction budget');
  const origin=new URL(url).origin;assert(['127.0.0.1','localhost'].includes(new URL(url).hostname));
  assert(['/','/office/'].includes(new URL(url).pathname),'Only qualified root and hosted Office production routes');
  const mode=allocation.macPlainInputMode??'native-chord';
  if(process.platform==='darwin'){
    assert(['native-chord','cdp-edit-command'].includes(allocation.macPlainInputMode),'Root must explicitly choose a reviewed Mac mode');
    assert.equal(allocation.caseId,mode==='cdp-edit-command'?'mac-functional-cdp-intent':'mac-native-chord-control','Each mode is a separately allocated fresh testcase, never fallback in the same context');
    if(mode==='cdp-edit-command')assert.equal(allocation.macEditorCommand,MAC_PLAIN_COMMAND);
  }
  const sourceParagraphs=readDocument(fixture);assert.equal(sourceParagraphs.length,1);assert.equal(sourceParagraphs[0].text,'','Qualified empty Writer template required');
  await fs.mkdir(output,{recursive:true});assert.equal((await fs.readdir(output)).length,0,'Fresh private case output');
  const report={status:'running',allocation,fixtureSha256:hash(fixture),clipboard:'Real Chromium Clipboard API on an isolated CI host; synthetic HTML/plain fixture, no clipboard shim or other native application',files:[],stages:[],focusWitnesses:[],eventSnapshots:[],networkAttempts:[],pageErrors:[],cleanup:{},startedAtMs:Date.now(),nativeAcceptance:false};
  assert.equal(browser.browserType().name(),'chromium','Shortcut qualification is specifically Chromium');
  report.browserVersion=browser.version();report.route=new URL(url).pathname;
  const contexts=new Set(),sessions=new Map();let current,failure;
  const accelerator=process.platform==='darwin'?'Meta':'Control';
  const paste=pasteShortcuts(process.platform,mode);report.pasteShortcuts=paste;report.macCommandReceipts=[];
  const boundary=documentBoundaryShortcuts(process.platform),mark=name=>report.stages.push({name,wallMs:Date.now()});
  report.documentBoundary={platform:process.platform,...boundary};
  async function focus(label='input'){
    const witness=await current.page.evaluate(()=>{const e=document.activeElement;return {tag:e?.tagName,editor:e?.classList.contains('paged-editor__yrs-input'),story:e?.getAttribute('data-yrs-story'),readOnly:e?.readOnly};});
    report.focusWitnesses.push({label,wallMs:Date.now(),...witness});
    assert.deepEqual(witness,{tag:'TEXTAREA',editor:true,story:'body',readOnly:false},'Actual editable Writer body owns input');
  }
  async function events(label,deadline=Math.min(budget.expiresAt,Date.now()+2000)){
    if(!current)return;let timer;
    try{const snapshot=await Promise.race([current.page.evaluate(()=>window.__writer433Log??[]),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Passive event snapshot timeout')),Math.max(1,deadline-Date.now()));})]);report.inputEvents=snapshot;report.eventSnapshots.push({label,wallMs:Date.now(),events:snapshot});}
    finally{clearTimeout(timer);}
  }
  async function bodyEnd(label){
    mark(label+':restoreFocus');await current.page.locator('.office-tabpaneel:not([hidden]) .canvas-page canvas').first().click({position:{x:200,y:100}});
    await focus(label+':canvas');await current.page.keyboard.press(boundary.end);await focus(label+':documentEnd');mark(label+':ready');
  }
  async function close(context,deadline=allocation.deadlineMs){
    if(!context)return;let timer;
    const release=async()=>{let error;try{if(sessions.has(context)){await sessions.get(context).detach();sessions.delete(context);}}catch(e){error=e;}finally{await context.close();}if(error)throw error;};
    try{await Promise.race([release(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Own context cleanup timeout')),Math.max(1,Math.min(4000,deadline-Date.now())));})]);contexts.delete(context);}finally{clearTimeout(timer);}
  }
  async function open(bytes,name){
    mark('open:'+name);
    const context=await browser.newContext({viewport:{width:1440,height:1100},locale:'en-US',serviceWorkers:'block',acceptDownloads:true,permissions:['clipboard-read','clipboard-write']});contexts.add(context);
    await context.route('**/*',route=>{const u=new URL(route.request().url());if(['blob:','data:'].includes(u.protocol)||u.origin===origin)return route.continue();report.networkAttempts.push(u.origin+u.pathname);return route.abort('blockedbyclient');});
    await context.routeWebSocket('**/*',socket=>{report.networkAttempts.push(socket.url());socket.close();});
    const page=await context.newPage();current={context,page};page.setDefaultTimeout(budget.timeout(20000));page.on('pageerror',e=>report.pageErrors.push(String(e)));
    if(process.platform==='darwin'&&mode==='cdp-edit-command'&&name==='Writer433.docx')sessions.set(context,await context.newCDPSession(page));
    // Passive DOM/key/clipboard observation only; survives an early control failure.
    await page.addInitScript(()=>{
      window.__writer433Log=[];
      const owner=e=>({tag:e?.tagName,editor:e?.classList?.contains('paged-editor__yrs-input')??false,story:e?.getAttribute?.('data-yrs-story')??null});
      const record=e=>{if(window.__writer433Log.length>=200)return;const data={kind:e.type,at:performance.now(),wallMs:Date.now(),trusted:e.isTrusted,target:owner(e.target),focus:owner(document.activeElement)};if(e.type==='keydown'||e.type==='keyup')Object.assign(data,{key:e.key,code:e.code,plain:e.shiftKey,ctrl:e.ctrlKey,meta:e.metaKey,alt:e.altKey});if(e.type==='paste')Object.assign(data,{types:[...(e.clipboardData?.types??[])],plainText:e.clipboardData?.getData('text/plain')?.slice(0,4096),html:e.clipboardData?.getData('text/html')?.slice(0,4096)});window.__writer433Log.push(data);};
      document.addEventListener('keydown',record,true);document.addEventListener('keyup',record,true);document.addEventListener('paste',record,true);
    });
    await page.addInitScript(()=>localStorage.setItem('openaec-office-instellingen',JSON.stringify({taal:'en',thema:'light',spelling:{controleren:false,autocorrectie:false}})));
    await page.goto(url);await page.bringToFront();assert.equal(await page.evaluate(()=>Boolean(window.__TAURI_INTERNALS__||window.__writerApis||window.__writerWarmup||document.querySelector('script[src*="/@vite/client"]'))),false,'Production browser route without native/test bridge');
    await page.locator('.office input[type=file]').first().setInputFiles({name,mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',buffer:bytes});
    const canvas=page.locator('.office-tabpaneel:not([hidden]) .canvas-page canvas').first();await canvas.waitFor({timeout:budget.timeout(60000)});await page.evaluate(()=>document.fonts.ready);
    await canvas.click({position:{x:200,y:100}});await focus('open');await page.keyboard.press(boundary.start);mark('opened:'+name);return current;
  }
  async function save(label){
    mark('save:'+label+':start');
    const {page}=current;await focus();const pending=page.waitForEvent('download',{timeout:budget.timeout(20000)});pending.catch(()=>{});
    const dialog=page.getByRole('dialog',{name:'Save as',exact:true});
    const action=Promise.race([pending.then(()=> 'download'),dialog.waitFor({timeout:budget.timeout(20000)}).then(()=> 'dialog')]);action.catch(()=>{});
    await page.keyboard.press(`${accelerator}+s`);
    const route=await action;mark('save:'+label+':'+route);if(route==='dialog'){await dialog.getByLabel(/File name/i).fill(label);await dialog.getByRole('button',{name:'Save',exact:true}).click();}
    const download=await pending;assert.match(download.suggestedFilename(),/\.docx$/);await download.saveAs(path.join(output,label+'.docx'));
    (report.saveRoutes??=[]).push({label,route});
    const bytes=await fs.readFile(path.join(output,label+'.docx'));report.files.push({name:label+'.docx',sha256:hash(bytes)});mark('save:'+label+':retained');return bytes;
  }
  try{
    await open(fixture,'Writer433.docx');const page=current.page;
    report.clipboardReadback=await page.evaluate(async({text,html})=>{await navigator.clipboard.write([new ClipboardItem({'text/plain':new Blob([text],{type:'text/plain'}),'text/html':new Blob([html],{type:'text/html'})})]);const [item]=await navigator.clipboard.read();return {plain:await(await item.getType('text/plain')).text(),html:await(await item.getType('text/html')).text()};},{text:TEXT,html:HTML});
    assert.equal(report.clipboardReadback.plain,TEXT);assert.match(report.clipboardReadback.html,/<b>BOLD<\/b>/);
    // Deliberately immediate: no prefix Save, focus operation, sleep or commit barrier.
    mark('control:prefixTyping');await page.keyboard.type('CONTROL: ');await page.keyboard.press(paste.ordinary);
    const control=await save('control');await events('control-saved');report.controlDelivery=qualifyDelivery(report.inputEvents,process.platform,'control',mode);assertControl(readDocument(control));mark('control:verified');
    await bodyEnd('fast-prefix-start');await page.keyboard.press('Enter');await page.keyboard.type('FAST: ');
    mark('fast-pair:before');
    if(process.platform==='darwin'&&mode==='cdp-edit-command')await functionalMacPlain({page,session:sessions.get(current.context),budget,record:report.macCommandReceipts,expectedPlainText:TEXT});else await page.keyboard.press(paste.plain);
    await page.keyboard.press(paste.ordinary);
    mark('fast-pair:after');
    const fast=await save('fast');
    await events('fast-saved');const expected=readDocument(fast);report.fastProjection=expected;
    report.delivery=qualifyDelivery(report.inputEvents,process.platform,'pair',mode);report.chordGapMs=report.delivery.chordGapMs;assertFast(expected);
    await focus('undo');await page.keyboard.press(`${accelerator}+z`);const undo=readDocument(await save('undo'));assert.notDeepEqual(undo,expected,'Undo changes the actual document; no paste-granularity assumption');
    await focus('redo');await page.keyboard.press(`${accelerator}+y`);const redo=await save('redo');assert.deepEqual(readDocument(redo),expected,'Redo restores exact text/bold/italic projection');
    await page.screenshot({path:path.join(output,'after-fast-redo.png'),timeout:budget.timeout(5000)});await close(current.context);current=null;
    await open(redo,'Writer433-reopened.docx');assertFast(readDocument(await save('reopened')));await current.page.screenshot({path:path.join(output,'reopened.png'),timeout:budget.timeout(5000)});
    assert.deepEqual(report.networkAttempts,[]);assert.deepEqual(report.pageErrors,[]);budget.check();report.status='passed';
  }catch(e){failure=e;report.status='failed';report.failureKind=e.code??'FUNCTIONAL_OR_DRIVER_FAILURE';report.error=String(e.stack??e);mark('failure');const deadline=Math.min(budget.expiresAt,Date.now()+2000);if(current&&deadline>Date.now())await Promise.all([events('failure',deadline).catch(e=>{report.observationError=String(e);}),current.page.screenshot({path:path.join(output,'failure.png'),timeout:Math.max(1,deadline-Date.now())}).catch(e=>{report.screenshotError=String(e);})]);}
  finally{
    const deadline=Math.min(allocation.deadlineMs,Date.now()+5000);report.cleanup.errors=[];
    for(const context of contexts)try{await close(context,deadline);}catch(e){report.cleanup.errors.push(String(e));}
    report.cleanup.contextsClosed=contexts.size===0;report.cleanup.cdpSessionsDetached=sessions.size===0;report.cleanup.desktopRecordingStarted=false;report.finishedAtMs=Date.now();
    if(!report.cleanup.contextsClosed||!report.cleanup.cdpSessionsDetached||report.finishedAtMs>=allocation.deadlineMs){report.status='failed';failure??=Error('Cleanup/deadline not confirmed');}
    await fs.writeFile(path.join(output,'report.json'),JSON.stringify(report,null,2)+'\n');
  }
  if(failure)throw failure;return report;
}
