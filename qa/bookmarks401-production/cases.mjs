import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {DOMParser} from '@xmldom/xmldom';
import {unzipSync,strFromU8} from 'fflate';
import {hash} from './contracts.mjs';
import {readBookmarkOracle,assertBookmarkFixtureContent} from '../../scripts/windows-bookmarks-oracle-20261130.mjs';
export function assertSourceShape(bytes){
  const ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const doc=new DOMParser().parseFromString(strFromU8(unzipSync(bytes)['word/document.xml']),'application/xml');
  assert.equal(doc.getElementsByTagNameNS(ns,'tbl').length,1);assert.equal(doc.getElementsByTagNameNS(ns,'tr').length,3);
  assert.equal(doc.getElementsByTagNameNS(ns,'p').length,10);const cells=Array.from(doc.getElementsByTagNameNS(ns,'tc'));assert.equal(cells.length,9);
  assert(Array.from(cells[1].getElementsByTagNameNS(ns,'b')).some(n=>!['0','false','off'].includes(n.getAttributeNS(ns,'val'))),'Original bold control preserved');
}

/** Same four real UI cases as the retained browser proof; no source/editor bridge. */
export async function runCases({browser,url,output,fixture,budget,report}){
  assert.equal(hash(fixture),'b738970e9a07f801dfac273640a01e6d01840f8a69f65dfdf5a64baec226272d');
  assertSourceShape(fixture);const original=readBookmarkOracle(fixture);assertBookmarkFixtureContent(original,'BODY target tail',['CELL target tail','bold','control','','','','','','']);
  const contexts=new Set(),savedPages=new WeakSet(),accelerator=process.platform==='darwin'?'Meta':'Control';
  report.cases=[];report.externalHTTP=[];report.webSockets=[];report.pageErrors=[];
  async function close(context){
    if(!context)return;let timer;
    try{await Promise.race([context.close(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Own context close timeout')),5000);})]);contexts.delete(context);}
    finally{clearTimeout(timer);}
  }
  async function open(bytes,name){
    const context=await browser.newContext({viewport:{width:1440,height:1000},locale:'en-US',serviceWorkers:'block',acceptDownloads:true});contexts.add(context);
    const origin=new URL(url).origin;
    await context.route('**/*',route=>{
      const target=new URL(route.request().url());
      if(['blob:','data:'].includes(target.protocol)||(target.origin===origin&&target.pathname.startsWith('/office/')))return route.continue();
      report.externalHTTP.push({method:route.request().method(),origin:target.origin,path:target.pathname});return route.abort('blockedbyclient');
    });
    await context.routeWebSocket('**/*',socket=>{report.webSockets.push(socket.url());socket.close({code:1008,reason:'Synthetic offline QA boundary'});});
    const page=await context.newPage();page.setDefaultTimeout(budget.timeout(20000));
    page.on('pageerror',e=>report.pageErrors.push(String(e)));
    await page.addInitScript(()=>localStorage.setItem('openaec-office-instellingen',JSON.stringify({taal:'en',thema:'light',spelling:{controleren:false,autocorrectie:false}})));
    await page.goto(url);
    assert.equal(await page.evaluate(()=>Boolean(window.__TAURI_INTERNALS__||window.__writerApis||window.__writerWarmup)),false,'Production browser without native or editor test bridge');
    await page.locator('.office input[type=file]').first().setInputFiles({name,mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',buffer:bytes});
    await page.locator('.office-tabpaneel:not([hidden]) .canvas-page canvas').first().waitFor({timeout:budget.timeout(60000)});
    await page.evaluate(()=>document.fonts.ready);
    await page.locator('.office-tabpaneel:not([hidden]) .canvas-page canvas').first().click({position:{x:200,y:100}});
    return {context,page};
  }
  async function go(page,route,target){
    await page.keyboard.press(`${accelerator}+g`);
    const d=page.getByRole('dialog',{name:'Go To',exact:true});await d.getByRole('option',{name:'Bookmark',exact:true}).click();
    const list=d.getByRole('list',{name:'Bookmarks',exact:true});
    assert.deepEqual(await list.getByRole('button').allTextContents(),['BodyTarget','CellTarget']);
    const button=list.getByRole('button',{name:target,exact:true});
    if(route==='single'){await button.click();await page.keyboard.press('Escape');}
    else if(route==='double')await button.dblclick();
    else{assert.equal(route,'number');await d.getByRole('textbox').click();await page.keyboard.press(`${accelerator}+a`);await page.keyboard.type(target==='BodyTarget'?'1':'2');await d.getByRole('button',{name:'Go To',exact:true}).click();}
    await d.waitFor({state:'hidden'});assert.equal(await page.evaluate(()=>document.activeElement?.tagName),'TEXTAREA','Actual document input must own focus');
  }
  async function history(page,name,enabled){await page.waitForFunction(({button,enabled})=>button.disabled===!enabled,{button:await page.getByRole('button',{name,exact:true}).first().elementHandle(),enabled});}
  async function save(page,label){
    const pending=page.waitForEvent('download');await page.keyboard.press(`${accelerator}+s`);
    if(!savedPages.has(page)){
      // Documented browser first-save route; native Save As behaviour is separate.
      const d=page.getByRole('dialog',{name:'Save as',exact:true});await d.getByLabel(/File name/i).fill(label);await d.getByRole('button',{name:'Save',exact:true}).click();
    }
    const download=await pending;assert.match(download.suggestedFilename(),/\.docx$/);savedPages.add(page);
    const file=path.join(output,label+'.docx');await download.saveAs(file);const bytes=await fs.readFile(file);assertSourceShape(bytes);return bytes;
  }
  try{
    for(const [route,target] of [['single','BodyTarget'],['double','BodyTarget'],['number','BodyTarget'],['double','CellTarget']]){
      budget.check();const label=`${route}-${target}`,result={route,target,passed:false};report.cases.push(result);let first,reopened;
      try{
        first=await open(fixture,label+'.docx');await go(first.page,route,target);await first.page.keyboard.type('X');await history(first.page,'Undo',true);
        await first.page.keyboard.press(`${accelerator}+z`);await history(first.page,'Redo',true);
        assertBookmarkFixtureContent(readBookmarkOracle(await save(first.page,label+'-undo')),original.body,original.cells);
        await first.page.keyboard.press(`${accelerator}+y`);await history(first.page,'Redo',false);
        const saved=await save(first.page,label+'-saved');
        const body=target==='BodyTarget'?'BODY Xtarget tail':original.body,cells=target==='CellTarget'?['CELL Xtarget tail',...original.cells.slice(1)]:original.cells;
        assertBookmarkFixtureContent(readBookmarkOracle(saved),body,cells);
        await first.page.screenshot({path:path.join(output,label+'.png'),timeout:budget.timeout(5000)});
        await close(first.context);first=null;
        reopened=await open(saved,label+'-reopened.docx');await go(reopened.page,route,target);await reopened.page.keyboard.type('R');await history(reopened.page,'Undo',true);
        const resaved=await save(reopened.page,label+'-reopened');
        assertBookmarkFixtureContent(readBookmarkOracle(resaved),target==='BodyTarget'?'BODY RXtarget tail':original.body,target==='CellTarget'?['CELL RXtarget tail',...original.cells.slice(1)]:original.cells);
        Object.assign(result,{passed:true,savedSha256:hash(saved),reopenedSha256:hash(resaved),undoRedo:true,freshContext:true,allFiveRangesAndControlsExact:true});
      }catch(e){
        const remaining=budget.expiresAt-Date.now();
        if(remaining>0)await (reopened??first)?.page.screenshot({path:path.join(output,label+'-failure.png'),timeout:Math.max(1,Math.min(2000,remaining))}).catch(()=>{});
        else result.failureObservation='Work deadline exhausted; no new input or observation';
        throw e;
      }
      finally{await close(first?.context);await close(reopened?.context);}
    }
    assert.deepEqual(report.externalHTTP,[]);assert.deepEqual(report.webSockets,[]);assert.deepEqual(report.pageErrors,[]);
  }finally{for(const context of contexts)await close(context).catch(()=>{});}
}
