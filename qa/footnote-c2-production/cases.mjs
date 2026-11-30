import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {hash,FIXTURE_SHA} from './contracts.mjs';
import {assertFootnote} from './oracle.mjs';

export function assertInputWitness(w){
  assert.equal(w.tagName,'TEXTAREA');assert.equal(w.testId,'yrs-input');assert.equal(w.label,'Document input');assert.equal(w.story,'body');
  assert.equal(w.editorClass,true);assert.equal(w.readOnly,false);assert.equal(w.disabled,false);assert.equal(w.inDialog,false);
}

export async function runCases({browser,url,output,fixture,budget,report}){
  assert.equal(hash(fixture),FIXTURE_SHA);assertFootnote(fixture,{body:'',note:false});
  const contexts=new Set(),savedPages=new WeakSet(),accelerator=process.platform==='darwin'?'Meta':'Control';
  report.scope='writer-footnote-insert-only';report.files=[];report.externalHTTP=[];report.webSockets=[];report.pageErrors=[];report.focusWitnesses=[];
  // Actual canvas clicks establish input focus; no assumption about portal ancestry.
  async function close(context){
    if(!context)return;let timer;
    try{await Promise.race([context.close(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Own context close timeout')),5000);})]);contexts.delete(context);}finally{clearTimeout(timer);}
  }
  async function focus(page){
    const witness=await page.evaluate(()=>{const e=document.activeElement;return {tagName:e?.tagName,testId:e?.getAttribute('data-testid'),label:e?.getAttribute('aria-label'),story:e?.getAttribute('data-yrs-story'),editorClass:e?.classList.contains('paged-editor__yrs-input'),readOnly:e?.readOnly,disabled:e?.disabled,inDialog:Boolean(e?.closest('[role="dialog"]'))};});
    assertInputWitness(witness);report.focusWitnesses.push(witness);
  }
  async function open(bytes,name){
    const context=await browser.newContext({viewport:{width:1440,height:1200},locale:'en-US',serviceWorkers:'block',acceptDownloads:true});contexts.add(context);
    const origin=new URL(url).origin;
    await context.route('**/*',route=>{const u=new URL(route.request().url());if(['blob:','data:'].includes(u.protocol)||(u.origin===origin&&u.pathname.startsWith('/office/')))return route.continue();report.externalHTTP.push({method:route.request().method(),origin:u.origin,path:u.pathname});return route.abort('blockedbyclient');});
    await context.routeWebSocket('**/*',socket=>{report.webSockets.push(socket.url());socket.close({code:1008,reason:'Synthetic offline QA'});});
    const page=await context.newPage();page.setDefaultTimeout(budget.timeout(20000));page.on('pageerror',e=>report.pageErrors.push(String(e)));
    current={context,page}; // Keep the actual owned page available even if preflight fails.
    await page.addInitScript(()=>localStorage.setItem('openaec-office-instellingen',JSON.stringify({taal:'en',thema:'light',spelling:{controleren:false,autocorrectie:false}})));
    await page.goto(url);assert.equal(await page.evaluate(()=>Boolean(window.__TAURI_INTERNALS__||window.__writerApis||window.__writerWarmup)),false);
    await page.locator('.office input[type=file]').first().setInputFiles({name,mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',buffer:bytes});
    await page.locator('.office-tabpaneel:not([hidden]) .canvas-page canvas').first().waitFor({timeout:budget.timeout(60000)});await page.evaluate(()=>document.fonts.ready);
    await page.getByRole('tab',{name:'Home',exact:true}).click();await page.locator('.office-tabpaneel:not([hidden]) .canvas-page canvas').first().click({position:{x:200,y:100}});
    await focus(page);await page.keyboard.press(`${accelerator}+Home`);return {context,page};
  }
  async function save(page,label,expected){
    const pending=page.waitForEvent('download',{timeout:budget.timeout(20000)});pending.catch(()=>{});
    await focus(page);await page.keyboard.press(`${accelerator}+s`);
    if(!savedPages.has(page)){const d=page.getByRole('dialog',{name:'Save as',exact:true});await d.getByLabel(/File name/i).fill(label);await d.getByRole('button',{name:'Save',exact:true}).click();}
    const download=await pending;assert.match(download.suggestedFilename(),/\.docx$/);savedPages.add(page);
    const file=path.join(output,label+'.docx');await download.saveAs(file);const bytes=await fs.readFile(file),oracle=assertFootnote(bytes,expected);
    report.files.push({name:label+'.docx',sha256:hash(bytes),...oracle});return bytes;
  }
  async function history(page,name,enabled){await page.waitForFunction(({button,enabled})=>button.disabled===!enabled,{button:await page.getByRole('button',{name,exact:true}).first().elementHandle(),enabled});}
  let current,failure;
  try{
    current=await open(fixture,'Footnote-C2.docx');await current.page.keyboard.type('FN_BODY_C2');
    const baseline=await save(current.page,'preflight-saved',{body:'FN_BODY_C2',note:false});await close(current.context);current=null;
    current=await open(baseline,'Footnote-C2-reopened.docx');await save(current.page,'preflight-reopened',{body:'FN_BODY_C2',note:false});report.preflight={focus:true,realKeyboardInput:true,saveAndFreshContextReopen:true};
    await focus(current.page);await current.page.keyboard.press(`${accelerator}+End`);
    await current.page.getByRole('tab',{name:'References',exact:true}).click();await current.page.getByRole('button',{name:'Insert Footnote',exact:true}).click();
    const dialog=current.page.getByRole('dialog',{name:'Insert Footnote',exact:true});await dialog.getByLabel('Footnote text',{exact:true}).fill('FN_NOTE_C2');await dialog.getByRole('button',{name:'Insert',exact:true}).click();
    const reload=current.page.getByRole('dialog',{name:'Reload Document',exact:true});await reload.waitFor();const warning=await reload.innerText();
    assert.match(warning,/Earlier changes can no longer be reverted with Undo\./);report.reloadWarning=warning;
    await current.page.screenshot({path:path.join(output,'reload-warning.png'),timeout:budget.timeout(5000)});await reload.getByRole('button',{name:'Continue',exact:true}).click();
    await current.page.getByRole('status').filter({hasText:'Footnote inserted'}).waitFor({timeout:budget.timeout(60000)});
    await current.page.getByRole('tab',{name:'Home',exact:true}).click();await current.page.locator('.office-tabpaneel:not([hidden]) .canvas-page canvas').first().click({position:{x:200,y:100}});await focus(current.page);
    report.insertionUndoScope='Package insertion reload explicitly clears earlier history; only subsequent ordinary body-edit Undo/Redo is accepted here.';
    await save(current.page,'footnote-inserted',{body:'FN_BODY_C2',note:true});
    await current.page.screenshot({path:path.join(output,'footnote-inserted.png'),timeout:budget.timeout(5000)});
    await focus(current.page);await current.page.keyboard.press(`${accelerator}+Home`);await current.page.keyboard.type('X');await history(current.page,'Undo',true);
    await current.page.keyboard.press(`${accelerator}+z`);await history(current.page,'Redo',true);await save(current.page,'body-undo',{body:'FN_BODY_C2',note:true});
    await current.page.keyboard.press(`${accelerator}+y`);await history(current.page,'Redo',false);
    const saved=await save(current.page,'body-redo',{body:'XFN_BODY_C2',note:true});await close(current.context);current=null;
    current=await open(saved,'Footnote-final-reopened.docx');await current.page.keyboard.press(`${accelerator}+Home`);await current.page.keyboard.type('R');
    await save(current.page,'fresh-context-reopened',{body:'RXFN_BODY_C2',note:true});
    await current.page.screenshot({path:path.join(output,'fresh-context-reopened.png'),timeout:budget.timeout(5000)});
    report.footnote={insertedVia:'References > Insert Footnote',expectedId:'1',exactJoinReferenceStyleAndFootnotePart:true,ordinaryEditUndoRedo:true,freshContextReopen:true};
    assert.deepEqual(report.externalHTTP,[]);assert.deepEqual(report.webSockets,[]);assert.deepEqual(report.pageErrors,[]);
  }catch(e){
    failure=e;
    const remaining=budget.expiresAt-Date.now();if(remaining>0)await current?.page.screenshot({path:path.join(output,'failure.png'),timeout:Math.max(1,Math.min(2000,remaining))}).catch(()=>{});throw e;
  }finally{
    report.contextCloseErrors=[];for(const context of contexts)try{await close(context);}catch(e){report.contextCloseErrors.push(String(e));}
    report.ownContextsClosed=contexts.size===0;if(report.contextCloseErrors.length&&!failure)throw Error('Own browser context cleanup failed');
  }
}
