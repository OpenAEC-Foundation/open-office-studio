import assert from 'node:assert/strict';
import {readFile,lstat} from 'node:fs/promises';
import {join} from 'node:path';
import {sha256} from './contract.mjs';

const label={docx:'Text',xlsx:'Spreadsheet',pptx:'Presentation'};
const newLabel={docx:'New document',xlsx:'New spreadsheet',pptx:'New presentation'};
const marker='C2DEFAULT27_EDIT';
/** Passive UI observations only; do not substitute a slide-history shortcut. */
export function assertNotesHistoryReady(state,expected){
  assert.equal(state.modalOpen,false,'Notes history requires closed Save as');
  assert.equal(state.focused,true,'Notes editor must own focus before history key');
  assert.equal(state.editable,true,'Notes editor is not editable');
  assert.equal(state.readOnly,false,'Notes editor is read-only');
  assert.equal(state.historyEnabled,true,'Notes-specific history action is disabled');
  assert.equal(state.text,expected,'Unexpected notes text before history');
}
export function assertNotesHistoryAfter(state,expected){
  assert.equal(state.focused,true,'Notes history did not retain editor focus');
  assert.equal(state.editable,true,'Notes editor stopped being editable');
  assert.equal(state.readOnly,false,'Notes editor became read-only');
  assert.equal(state.text,expected,'Notes history did not reach exact DOM target');
}
async function notesHistory(page,action,beforeText,afterText,budget,report){
  assert(['undo','redo'].includes(action));
  const label=action==='undo'?'Undo notes':'Redo notes';
  const observation={action,phase:'awaiting-preconditions',keyAttempts:0};(report.notesHistory??=[]).push(observation);
  const capture=()=>budget.work('passive notes '+action+' state',()=>page.evaluate(label=>{
    const root=document.querySelector('[data-testid="rich-notes-editor"]');
    const button=document.querySelector('[data-testid="rich-notes-pane"] button[aria-label="'+label+'"]');
    return {modalOpen:[...document.querySelectorAll('[role="dialog"][aria-modal="true"]')].some(e=>e.getClientRects().length>0),focused:!!root&&(root===document.activeElement||root.contains(document.activeElement)),editable:root?.isContentEditable===true,readOnly:root?.getAttribute('aria-readonly')==='true',historyEnabled:button instanceof HTMLButtonElement&&!button.disabled,text:root?.textContent??null,activeTag:document.activeElement?.tagName??null,activeTestId:document.activeElement?.getAttribute('data-testid')??null};
  },label),5000);
  try{
    await page.getByRole('dialog',{name:'Save as',exact:true}).waitFor({state:'hidden',timeout:budget.workTimeout(10000)});
    await page.waitForFunction(label=>{
      const root=document.querySelector('[data-testid="rich-notes-editor"]'),button=document.querySelector('[data-testid="rich-notes-pane"] button[aria-label="'+label+'"]');
      return root?.isContentEditable===true&&root.getAttribute('aria-readonly')!=='true'&&button instanceof HTMLButtonElement&&!button.disabled;
    },label,{timeout:budget.workTimeout(10000)});
    await page.getByTestId('rich-notes-editor').click({timeout:budget.workTimeout(10000)});
    observation.before=await capture();assertNotesHistoryReady(observation.before,beforeText);
    observation.phase='sending-one-key';observation.keyAttempts=1;
    await page.keyboard.press(action==='undo'?'Control+z':'Control+y');
    await page.waitForFunction(expected=>document.querySelector('[data-testid="rich-notes-editor"]')?.textContent===expected,afterText,{timeout:budget.workTimeout(10000)});
    observation.after=await capture();assertNotesHistoryAfter(observation.after,afterText);observation.phase='exact-dom-transition';
  }catch(error){observation.error=String(error);try{observation.afterFailure=await capture();}catch(snapshotError){observation.snapshotError=String(snapshotError);}throw error;}
}
async function focus(page,module){
  if(module==='docx')await page.locator('.canvas-page canvas:visible').first().click({position:{x:150,y:100}});
  else if(module==='xlsx')await page.getByTestId('xlsx-scroll').click({position:{x:100,y:100}});
  else await page.getByTestId('rich-notes-editor').click();
}
async function snapshots(page){
  return page.evaluate(async()=>{
    const db=await new Promise((ok,no)=>{const r=indexedDB.open('open-office-studio-standaardsjablonen',1);r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});
    try{
      const tx=db.transaction(['voorkeuren','kopieen']);
      const rows=await Promise.all(['voorkeuren','kopieen'].map(store=>new Promise((ok,no)=>{const r=tx.objectStore(store).getAll();r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);})));
      const copies=await Promise.all(rows[1].map(async row=>({id:row.id,module:row.soort,size:row.bytes.length,sha256:[...new Uint8Array(await crypto.subtle.digest('SHA-256',row.bytes))].map(v=>v.toString(16).padStart(2,'0')).join('')})));
      return {preferences:rows[0].sort((a,b)=>a.soort.localeCompare(b.soort)),copies:copies.sort((a,b)=>a.id.localeCompare(b.id))};
    }finally{db.close();}
  });
}
async function ready(page,module,budget){
  const testId={docx:'yrs-input',xlsx:'xlsx-scroll',pptx:'pptx-slide-canvas'}[module];
  await page.getByTestId(testId).waitFor({state:module==='docx'?'attached':'visible',timeout:budget.workTimeout(120000)});
  if(module==='docx')await page.locator('.canvas-page canvas:visible').first().waitFor({timeout:budget.workTimeout(120000)});
}
async function save(page,module,name,output,budget){
  const event=page.waitForEvent('download',{timeout:budget.workTimeout(30000)});
  await page.keyboard.press('Control+s');
  const dialog=page.getByRole('dialog',{name:'Save as',exact:true});
  const kind=await Promise.race([event.then(()=> 'download'),dialog.waitFor({timeout:budget.workTimeout(20000)}).then(()=> 'dialog')]);
  if(kind==='dialog'){
    await dialog.getByLabel(/File name/i).fill(name);
    await dialog.getByRole('button',{name:'Save',exact:true}).click();
  }
  const file=join(output,name+'.'+module);
  await lstat(file).then(()=>{throw Error('Refuse saved-file overwrite');},e=>{if(e.code!=='ENOENT')throw e;});
  await(await event).saveAs(file);
  const bytes=await readFile(file);
  return {file,sha256:sha256(bytes),bytes};
}
async function chooseFile(page,fixture,budget){
  const chooser=page.waitForEvent('filechooser',{timeout:budget.workTimeout(20000)});
  await page.getByLabel('Choose file for '+label[fixture.module],{exact:true}).click();
  await(await chooser).setFiles(fixture.file);
  await page.getByRole('status').filter({hasText:'Local default copy'}).waitFor({timeout:budget.workTimeout(20000)});
}
async function edit(page,module){
  if(module==='docx'){
    await page.locator('.canvas-page canvas:visible').first().click({position:{x:150,y:100}});
    await page.keyboard.press('Control+End');
  }else if(module==='xlsx'){
    await page.locator('.rekenblad-naamvak').fill('Z99');
    await page.locator('.rekenblad-naamvak').press('Enter');
    await page.getByTestId('xlsx-formula-input').click();
  }else await page.getByTestId('rich-notes-editor').click();
  await page.keyboard.insertText(marker);
  if(module==='xlsx')await page.keyboard.press('Enter');
}

/** Every editor mutation uses actual UI; only the named corruption setup writes own IndexedDB. */
export async function runCases({newContext,restartContext,url,output,fixtures,replacementBytes,blankBytes,report,budget,checkpoint,oracles}){
  const {assertTarget,writerBody}=oracles;
  const check=(name,actual,expected=true)=>{
    budget.workTimeout(1);assert.deepEqual(actual,expected,name);report.cases.push({name,passed:true,actual});
  };
  const start=async context=>{
    const page=await budget.work('new owned page',()=>context.newPage());page.setDefaultTimeout(budget.workTimeout(20000));page.setDefaultNavigationTimeout(budget.workTimeout(30000));
    page.on('pageerror',error=>report.pageErrors.push(String(error)));
    await page.goto(url,{timeout:budget.workTimeout(30000)});
    await page.getByRole('heading',{name:'Default templates',exact:true}).waitFor({timeout:budget.workTimeout(20000)});
    await page.waitForFunction(()=>!document.querySelector('.standaard-sjablonen button')?.disabled,undefined,{timeout:budget.workTimeout(20000)});
    assert.equal(await page.evaluate(()=>('__TAURI_INTERNALS__'in window)||!!navigator.serviceWorker?.controller),false,'No Tauri/serviceworker test injection');
    return page;
  };
  let context=await newContext('persistent'),page=await start(context);
  for(const fixture of fixtures)await chooseFile(page,fixture,budget);
  const original=await snapshots(page);
  check('three module preferences',original.preferences.map(row=>row.soort),['docx','pptx','xlsx']);
  await budget.work('close owned page',()=>page.close(),5000);context=await restartContext('persistent',context);page=await start(context);
  check('closed-context local preference persistence',await snapshots(page),original);
  await page.screenshot({path:join(output,'preferences.png'),fullPage:true,timeout:budget.workTimeout(5000)});await checkpoint('preferences-persisted');await budget.work('close owned page',()=>page.close(),5000);
  for(const fixture of fixtures){
    const module=fixture.module;page=await start(context);
    await page.getByRole('button',{name:newLabel[module],exact:false}).first().click();await ready(page,module,budget);
    check(module+' New is untitled and unsaved',await page.locator('.office-tab[aria-selected=true]').evaluate(el=>el.textContent.includes('Untitled')&&el.classList.contains('is-gewijzigd')));
    // Focus/input/save preflight is the same real operation checked below, not an API setter.
    await edit(page,module);
    const edited=await save(page,module,module+'-edited',output,budget);
    assertTarget(module,edited.bytes,fixture.bytes,marker);check(module+' exact edited target and original controls',true);
    if(module==='xlsx')await page.getByTestId('xlsx-scroll').click({position:{x:100,y:100}});
    if(module==='pptx'){
      const sourceText=oracles.presentationTargets(fixture.bytes).notesBody;assert.equal(sourceText,'','This bounded notes fixture must start empty');
      await notesHistory(page,'undo',marker,sourceText,budget,report);
    }else await page.keyboard.press('Control+z');
    const undone=await save(page,module,module+'-undo',output,budget);assertTarget(module,undone.bytes,fixture.bytes);check(module+' exact Undo target and controls',true);
    if(module==='pptx')await notesHistory(page,'redo','',marker,budget,report);
    else await page.keyboard.press('Control+y');
    const redone=await save(page,module,module+'-redo',output,budget);assertTarget(module,redone.bytes,fixture.bytes,marker);check(module+' exact Redo target and controls',true);
    check(module+' stored snapshots unchanged by editing/history/download',await snapshots(page),original);
    report.saved.push({module,edited:edited.sha256,undo:undone.sha256,redo:redone.sha256});await budget.work('close owned page',()=>page.close(),5000);
    const fresh=await newContext('fresh-'+module),freshPage=await start(fresh);
    await freshPage.locator('input[type=file]').first().setInputFiles(redone.file);await ready(freshPage,module,budget);
    await focus(freshPage,module);
    const reopened=await save(freshPage,module,module+'-fresh',output,budget);
    assertTarget(module,reopened.bytes,fixture.bytes,marker);check(module+' fresh context exact target and controls',true);
    report.saved.push({module,fresh:reopened.sha256});await budget.work('close fresh page',()=>freshPage.close(),5000);await budget.work('close fresh context',()=>fresh.close(),5000);
    page=await start(context);check(module+' original preferences still immutable',await snapshots(page),original);
    await page.getByRole('button',{name:newLabel[module],exact:false}).first().click();await ready(page,module,budget);await focus(page,module);
    const again=await save(page,module,module+'-new-again',output,budget);
    assertTarget(module,again.bytes,fixture.bytes);check(module+' subsequent New remains pristine',true);
    report.saved.push({module,subsequentNew:again.sha256});await checkpoint('module-'+module+'-complete');await budget.work('close owned page',()=>page.close(),5000);
  }
  page=await start(context);
  await page.getByLabel('Choose default for Text',{exact:true}).selectOption('bundled:memo');
  await page.getByRole('status').filter({hasText:'Local default copy'}).waitFor({timeout:budget.workTimeout(20000)});
  const replaced=await snapshots(page);
  check('replace leaves other modules untouched',replaced.copies.filter(row=>row.module!=='docx'),original.copies.filter(row=>row.module!=='docx'));
  check('replacement is a new snapshot',replaced.preferences.find(row=>row.soort==='docx').id!==original.preferences.find(row=>row.soort==='docx').id);
  await page.getByRole('button',{name:'New document',exact:false}).first().click();await ready(page,'docx',budget);await focus(page,'docx');
  const replacement=await save(page,'docx','replacement-copy',output,budget);
  check('New uses replacement template body',writerBody(replacement.bytes),writerBody(replacementBytes));
  check('replacement snapshot remains unchanged after New',await snapshots(page),replaced);
  await budget.work('close owned page',()=>page.close(),5000);page=await start(context);
  await page.getByLabel('Clear default for Text',{exact:true}).click();
  await page.getByRole('status').filter({hasText:'built-in blank template again'}).waitFor({timeout:budget.workTimeout(20000)});
  check('clear removes only Writer default',(await snapshots(page)).preferences.map(row=>row.soort),['pptx','xlsx']);
  await page.getByRole('button',{name:'New document',exact:false}).first().click();await ready(page,'docx',budget);
  await page.locator('.canvas-page canvas:visible').first().click({position:{x:150,y:100}});await page.keyboard.insertText('C2DEFAULT27_BLANK');
  const blank=await save(page,'docx','cleared-blank',output,budget);assertTarget('docx',blank.bytes,blankBytes,'C2DEFAULT27_BLANK');check('clear then New produces exact editable blank',true);await budget.work('close owned page',()=>page.close(),5000);
  page=await start(context);await chooseFile(page,fixtures[0],budget);
  report.negativeSetup.push('QA only: replace own Writer snapshot bytes in IndexedDB with [1,2]; never modifies editor/source/output package');
  await page.evaluate(async()=>{
    const db=await new Promise((ok,no)=>{const request=indexedDB.open('open-office-studio-standaardsjablonen');request.onsuccess=()=>ok(request.result);request.onerror=()=>no(request.error);});
    try{await new Promise((ok,no)=>{const tx=db.transaction(['voorkeuren','kopieen'],'readwrite'),get=tx.objectStore('voorkeuren').get('docx');get.onsuccess=()=>tx.objectStore('kopieen').put({id:get.result.id,soort:'docx',bytes:new Uint8Array([1,2])});tx.oncomplete=ok;tx.onabort=()=>no(tx.error);});}finally{db.close();}
  });
  await page.getByRole('button',{name:'New document',exact:false}).first().click();
  await page.getByText('The saved default template is invalid or belongs to another module. Opened a blank document.',{exact:true}).waitFor({timeout:budget.workTimeout(20000)});
  await ready(page,'docx',budget);await page.locator('.canvas-page canvas:visible').first().click({position:{x:150,y:100}});await page.keyboard.insertText('C2DEFAULT27_FALLBACK');
  const fallback=await save(page,'docx','corrupt-blank',output,budget);assertTarget('docx',fallback.bytes,blankBytes,'C2DEFAULT27_FALLBACK');check('corrupt snapshot visible exact editable blank fallback',true);
  check('Writer negative setup leaves other defaults unchanged',(await snapshots(page)).copies.filter(row=>row.module!=='docx'),original.copies.filter(row=>row.module!=='docx'));
  for(const fixture of fixtures)check(fixture.module+' source file remains byte-identical',sha256(await readFile(fixture.file)),fixture.sha256);
  check('no page JS errors',report.pageErrors,[]);await budget.work('close owned page',()=>page.close(),5000);await budget.work('close main context',()=>context.close(),5000);
}
