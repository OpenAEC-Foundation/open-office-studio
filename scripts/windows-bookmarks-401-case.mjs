/** Actual native Go To/input/save/fullquit/reopen; read-only independent XML oracle. */
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {unzipSync,strFromU8} from 'fflate';
import {DOMParser} from '@xmldom/xmldom';
import {createInteractionBudget} from './windows-saveas-budget-20261130.mjs';
import {readBookmarkOracle,markerInsertion,assertBookmarkFixtureIntegrity,assertBookmarkFixtureContent} from './windows-bookmarks-oracle-20261130.mjs';

export async function testNativeBookmark401(c) {
  const source=await readFile('docs/tests/bookmarks-401-20261130/source.docx');
  const initial=readBookmarkOracle(source);
  assert.equal(initial.sha256,'b738970e9a07f801dfac273640a01e6d01840f8a69f65dfdf5a64baec226272d');
  assert.equal(initial.body,'BODY target tail');assert.equal(initial.bodyMark.start,5);assert.equal(initial.cellMark.start,5);
  const file=join(c.out,'Bookmark401 native.docx');await writeFile(file,source,{flag:'wx'});
  const evidence=c.report.bookmark401={status:'running',sourceFixtureSha256:initial.sha256,profileBinding:c.profileBinding,steps:[],routes:[],sourcePlan:{bodyRoutes:['single+Escape','double','number'],cellRoute:'double',normalProcessLifetimes:3,markers:['P','X','Z','R'],maxInteractionMs:600000}};
  const budget=createInteractionBudget(600000,{onExpire:c.abortInteraction});c.setInteractionBudget(budget);
  evidence.interactionDeadline=budget.expiresAt;
  let page;
  async function disk() {
    const bytes=await readFile(file),value=readBookmarkOracle(bytes);
    const ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    const doc=new DOMParser().parseFromString(strFromU8(unzipSync(bytes)['word/document.xml']),'application/xml');
    assert.equal(doc.getElementsByTagNameNS(ns,'tbl').length,1);assert.equal(doc.getElementsByTagNameNS(ns,'tr').length,3);
    assert.equal(doc.getElementsByTagNameNS(ns,'p').length,10);
    const cells=Array.from(doc.getElementsByTagNameNS(ns,'tc'));assert.equal(cells.length,9);
    assert(Array.from(cells[1].getElementsByTagNameNS(ns,'b')).some(n=>!['0','false','off'].includes(n.getAttributeNS(ns,'val'))));
    assert.equal(doc.getElementsByTagNameNS(ns,'bookmarkStart').length,5);assert.equal(doc.getElementsByTagNameNS(ns,'bookmarkEnd').length,5);
    assertBookmarkFixtureIntegrity(value);
    return value;
  }
  async function focusReady(){await page.waitForFunction(()=>document.activeElement?.matches('.paged-editor__yrs-input'));}
  async function canvasFocus(){await page.locator('.canvas-page canvas').first().click({position:{x:200,y:100}});await focusReady();}
  async function historyEnabled(name,enabled) {
    const button=await page.getByRole('button',{name,exact:true}).first().elementHandle();
    await page.waitForFunction(({button,enabled})=>button.disabled===!enabled,{button,enabled});
  }
  async function go(target,route='double') {
    await focusReady();await page.keyboard.press('Control+g');
    const d=page.getByRole('dialog',{name:'Go To',exact:true});await d.getByRole('option',{name:'Bookmark',exact:true}).click();
    await c.waitFor(async()=>await d.locator('.tw-ganaar-lijst button').count()===2,'Exactly two visible user bookmarks');
    assert.deepEqual(await d.locator('.tw-ganaar-lijst button').allTextContents(),['BodyTarget','CellTarget']);
    const button=d.getByRole('button',{name:target,exact:true});
    if(route==='single'){await button.click();await page.keyboard.press('Escape');}
    else if(route==='double')await button.dblclick();
    else {assert.equal(route,'number');await d.getByRole('textbox').click();await page.keyboard.press('Control+a');await page.keyboard.type(target==='BodyTarget'?'1':'2');await d.getByRole('button',{name:'Go To',exact:true}).click();}
    await d.waitFor({state:'hidden'});await focusReady();
  }
  async function save(body,cells=initial.cells) {
    await focusReady();await page.keyboard.press('Control+s');
    const end=Math.min(Date.now()+20000,budget.expiresAt);let parseError;
    while(Date.now()<end){
      budget.check();
      assert.equal(await page.getByRole('dialog',{name:'Save as',exact:true}).count(),0,'Unexpected Save As: do not autofill or substitute another save route');
      // A file being replaced can briefly be unavailable or incomplete.
      let current;try{current=await disk();}catch(e){parseError=String(e);}
      if(current?.body===body&&JSON.stringify(current.cells)===JSON.stringify(cells)&&!/[•●]/.test(await page.title())){assertBookmarkFixtureContent(current,body,cells);return current;}
      await page.waitForTimeout(100);
    }
    throw Error(`Exact DOCX bytes were not persisted by direct Ctrl+S${parseError?`: ${parseError}`:''}`);
  }
  async function type(marker){await focusReady();await page.keyboard.type(marker);await historyEnabled('Undo',true);}
  async function beforeTargetOffsetOne(text){
    // The fixture is one short line. Start from End to avoid the raw table
    // embed at Home; put the existing preflight edit strictly after character1,
    // away from the three collapsed internal anchors at visible offset0.
    await page.keyboard.press('End');
    for(let i=0;i<text.length-1;i++)await page.keyboard.press('ArrowLeft');
  }
  async function undo(body,cells=initial.cells){await page.keyboard.press('Control+z');await historyEnabled('Redo',true);return save(body,cells);}
  async function redo(body,cells=initial.cells){await page.keyboard.press('Control+y');await historyEnabled('Redo',false);return save(body,cells);}
  async function preserve(name){const bytes=await readFile(file);await writeFile(join(c.out,`${name}.docx`),bytes,{flag:'wx'});await page.screenshot({path:join(c.out,`${name}.png`),timeout:budget.timeout(5000)});return readBookmarkOracle(bytes);}
  try {return await budget.run(async()=>{
    // First owned lifetime: actual focus/shortcut/direct-save preflight.
    evidence.firstPid=await c.startApplication(c.exe,c.port,file,true,'owner-observed');page=c.getPage();await canvasFocus();
    await go('BodyTarget');await beforeTargetOffsetOne(initial.body);await type('P');const preflight=await save('BPODY target tail');
    assert.equal(preflight.bodyMark.start,6);
    await c.closeApplication();const closed=await disk();assert.equal(closed.body,'BPODY target tail');
    evidence.closedPreflightSha256=closed.sha256;
    // Second lifetime is independently checked by the wrapper's CIM/PID guard.
    evidence.secondPid=await c.startApplication(c.exe,c.port,file,true,'owner-observed');page=c.getPage();await canvasFocus();
    assert.equal((await disk()).sha256,closed.sha256,'Fresh native reopen must preserve closed producer bytes');
    await go('BodyTarget');await beforeTargetOffsetOne('BPODY target tail');await page.keyboard.press('Delete');await historyEnabled('Undo',true);await save(initial.body);
    evidence.steps.push({name:'Correct native focus, Ctrl+G, direct Ctrl+S, normal full exit and new-PID reopening confirmed; preflight prefix removed through keyboard',passed:true});
    for(const route of ['single','double','number']) {
      const before=await disk();assert.equal(before.bodyMark.start,5);
      await go('BodyTarget',route);await type('X');const inserted=await save('BODY Xtarget tail');
      assert.equal(markerInsertion(before,inserted,'body','X').passed,true);
      await undo(initial.body);await redo('BODY Xtarget tail');
      const proof=await preserve(`body-${route}`);
      await undo(initial.body);
      evidence.routes.push({target:'BodyTarget',route,passed:true,actualOffset:5,expectedOffset:5,savedSha256:proof.sha256,undoRedoExact:true});
    }
    const beforeCell=await disk();await go('CellTarget');await type('X');
    const changed=['CELL Xtarget tail',...initial.cells.slice(1)];const cell=await save(initial.body,changed);
    assert.equal(markerInsertion(beforeCell,cell,'cell','X').passed,true);
    await undo(initial.body);await redo(initial.body,changed);await preserve('cell-double');await undo(initial.body);
    evidence.routes.push({target:'CellTarget',route:'double',passed:true,actualOffset:5,expectedOffset:5,undoRedoExact:true});
    // A one-character edit before the target must update the saved/live offset.
    await go('BodyTarget');await beforeTargetOffsetOne(initial.body);await type('Z');let shifted=await save('BZODY target tail');assert.equal(shifted.bodyMark.start,6);
    await go('BodyTarget');await type('X');const live=await save('BZODY Xtarget tail');assert.equal(markerInsertion(shifted,live,'body','X').passed,true);
    shifted=await undo('BZODY target tail');assert.equal(shifted.bodyMark.start,6);
    await c.closeApplication();const beforeReopen=await disk();assert.equal(beforeReopen.body,'BZODY target tail');
    evidence.beforeFinalReopen=beforeReopen;
    evidence.thirdPid=await c.startApplication(c.exe,c.port,file,true,'owner-observed');page=c.getPage();await canvasFocus();
    const reopened=await disk();assert.equal(reopened.sha256,beforeReopen.sha256);assert.deepEqual(reopened.bookmarks,beforeReopen.bookmarks);
    assert.equal(reopened.body.slice(reopened.bodyMark.start,reopened.bodyMark.end),'target');
    await go('BodyTarget','number');await type('R');const persisted=await save('BZODY Rtarget tail');assert.equal(markerInsertion(reopened,persisted,'body','R').passed,true);
    evidence.afterReopenInsertion=await preserve('fresh-process-reopened');
    await undo('BZODY target tail');
    await c.closeApplication();evidence.final=await disk();
    assert.equal(evidence.final.body,'BZODY target tail');assert.deepEqual(evidence.final.cells,initial.cells);
    evidence.steps.push({name:'Live offset5→6, independent saved bookmark range, full normal quit/newPID reopen and real numbered navigation/type/Undo/resave exact',passed:true});
    evidence.status='passed';return {status:'passed'};
  });}finally{budget.dispose();}
}
