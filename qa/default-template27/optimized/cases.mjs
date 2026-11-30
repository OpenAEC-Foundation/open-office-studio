import assert from 'node:assert/strict';
import {readFile,lstat} from 'node:fs/promises';
import {join} from 'node:path';
import {unzipSync,strFromU8} from 'fflate';
import {DOMParser} from '@xmldom/xmldom';
import {sha256} from './contract.mjs';

const label={docx:'Text',xlsx:'Spreadsheet',pptx:'Presentation'};
const newLabel={docx:'New document',xlsx:'New spreadsheet',pptx:'New presentation'};
const marker='C2DEFAULT27_EDIT';
function contents(bytes){
  return Object.entries(unzipSync(bytes)).filter(([name])=>name.endsWith('.xml')).map(([,part])=>{
    const xml=strFromU8(part),doc=new DOMParser().parseFromString(xml,'application/xml');
    return xml+'\n'+[...doc.getElementsByTagName('*')].filter(e=>e.localName==='t').map(e=>e.textContent).join('');
  }).join('\n');
}
function bodyText(bytes){
  const xml=strFromU8(unzipSync(bytes)['word/document.xml']);
  const doc=new DOMParser().parseFromString(xml,'application/xml');
  return [...doc.getElementsByTagNameNS('http://schemas.openxmlformats.org/wordprocessingml/2006/main','t')].map(node=>node.textContent).join('');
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
async function ready(page,module){
  const testId={docx:'yrs-input',xlsx:'xlsx-scroll',pptx:'pptx-slide-canvas'}[module];
  await page.getByTestId(testId).waitFor({state:module==='docx'?'attached':'visible',timeout:120000});
  if(module==='docx')await page.locator('.canvas-page canvas:visible').first().waitFor({timeout:120000});
}
async function save(page,module,name,output){
  const event=page.waitForEvent('download',{timeout:30000});
  await page.keyboard.press('Control+s');
  const dialog=page.getByRole('dialog',{name:'Save as',exact:true});
  const kind=await Promise.race([event.then(()=> 'download'),dialog.waitFor({timeout:20000}).then(()=> 'dialog')]);
  if(kind==='dialog'){
    await dialog.getByLabel(/File name/i).fill(name);
    await dialog.getByRole('button',{name:'Save',exact:true}).click();
  }
  const file=join(output,name+'.'+module);
  await lstat(file).then(()=>{throw Error('Refuse saved-file overwrite');},e=>{if(e.code!=='ENOENT')throw e;});
  await(await event).saveAs(file);
  const bytes=await readFile(file);
  return {file,sha256:sha256(bytes),text:contents(bytes)};
}
async function chooseFile(page,fixture){
  const chooser=page.waitForEvent('filechooser');
  await page.getByLabel('Choose file for '+label[fixture.module],{exact:true}).click();
  await(await chooser).setFiles(fixture.file);
  await page.getByRole('status').filter({hasText:'Local default copy'}).waitFor();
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
export async function runCases({newContext,restartContext,url,output,fixtures,replacementBytes,report}){
  const check=(name,actual,expected=true)=>{
    assert.deepEqual(actual,expected,name);report.cases.push({name,passed:true,actual});
  };
  const start=async context=>{
    const page=await context.newPage();page.setDefaultTimeout(20000);
    page.on('pageerror',error=>report.pageErrors.push(String(error)));
    await page.goto(url);
    await page.getByRole('heading',{name:'Default templates',exact:true}).waitFor();
    await page.waitForFunction(()=>!document.querySelector('.standaard-sjablonen button')?.disabled);
    assert.equal(await page.evaluate(()=>('__TAURI_INTERNALS__'in window)||!!navigator.serviceWorker?.controller),false,'No Tauri/serviceworker test injection');
    return page;
  };
  let context=await newContext('persistent'),page=await start(context);
  for(const fixture of fixtures)await chooseFile(page,fixture);
  const original=await snapshots(page);
  check('three module preferences',original.preferences.map(row=>row.soort),['docx','pptx','xlsx']);
  await page.close();context=await restartContext('persistent',context);page=await start(context);
  check('closed-context local preference persistence',await snapshots(page),original);
  await page.screenshot({path:join(output,'preferences.png'),fullPage:true});await page.close();
  for(const fixture of fixtures){
    const module=fixture.module;page=await start(context);
    await page.getByRole('button',{name:newLabel[module],exact:false}).first().click();await ready(page,module);
    check(module+' New is untitled and unsaved',await page.locator('.office-tab[aria-selected=true]').evaluate(el=>el.textContent.includes('Untitled')&&el.classList.contains('is-gewijzigd')));
    // Focus/input/save preflight is the same real operation checked below, not an API setter.
    await edit(page,module);
    const edited=await save(page,module,module+'-edited',output);
    check(module+' chosen source plus actual edit',edited.text.includes('TEMPLATE27_SOURCE')&&edited.text.includes(marker));
    if(module==='xlsx')await page.getByTestId('xlsx-scroll').click({position:{x:100,y:100}});
    await page.keyboard.press('Control+z');
    const undone=await save(page,module,module+'-undo',output);check(module+' Undo',!undone.text.includes(marker));
    await page.keyboard.press('Control+y');
    const redone=await save(page,module,module+'-redo',output);check(module+' Redo',redone.text.includes(marker));
    check(module+' stored snapshots unchanged by editing/history/download',await snapshots(page),original);
    report.saved.push({module,edited:edited.sha256,undo:undone.sha256,redo:redone.sha256});await page.close();
    const fresh=await newContext('fresh-'+module),freshPage=await start(fresh);
    await freshPage.locator('input[type=file]').first().setInputFiles(redone.file);await ready(freshPage,module);
    await focus(freshPage,module);
    const reopened=await save(freshPage,module,module+'-fresh',output);
    check(module+' fresh context saved document content',reopened.text.includes(marker)&&reopened.text.includes('TEMPLATE27_SOURCE'));
    report.saved.push({module,fresh:reopened.sha256});await freshPage.close();await fresh.close();
    page=await start(context);check(module+' original preferences still immutable',await snapshots(page),original);
    await page.getByRole('button',{name:newLabel[module],exact:false}).first().click();await ready(page,module);await focus(page,module);
    const again=await save(page,module,module+'-new-again',output);
    check(module+' subsequent New remains pristine',again.text.includes('TEMPLATE27_SOURCE')&&!again.text.includes(marker));
    report.saved.push({module,subsequentNew:again.sha256});await page.close();
  }
  page=await start(context);
  await page.getByLabel('Choose default for Text',{exact:true}).selectOption('bundled:memo');
  await page.getByRole('status').filter({hasText:'Local default copy'}).waitFor();
  const replaced=await snapshots(page);
  check('replace leaves other modules untouched',replaced.copies.filter(row=>row.module!=='docx'),original.copies.filter(row=>row.module!=='docx'));
  check('replacement is a new snapshot',replaced.preferences.find(row=>row.soort==='docx').id!==original.preferences.find(row=>row.soort==='docx').id);
  await page.getByRole('button',{name:'New document',exact:false}).first().click();await ready(page,'docx');await focus(page,'docx');
  const replacement=await save(page,'docx','replacement-copy',output);
  check('New uses replacement template body',bodyText(await readFile(replacement.file)),bodyText(replacementBytes));
  check('replacement snapshot remains unchanged after New',await snapshots(page),replaced);
  await page.close();page=await start(context);
  await page.getByLabel('Clear default for Text',{exact:true}).click();
  await page.getByRole('status').filter({hasText:'built-in blank template again'}).waitFor();
  check('clear removes only Writer default',(await snapshots(page)).preferences.map(row=>row.soort),['pptx','xlsx']);
  await page.getByRole('button',{name:'New document',exact:false}).first().click();await ready(page,'docx');
  await page.locator('.canvas-page canvas:visible').first().click({position:{x:150,y:100}});await page.keyboard.insertText('C2DEFAULT27_BLANK');
  const blank=await save(page,'docx','cleared-blank',output);check('clear then New produces editable blank',!blank.text.includes('TEMPLATE27_SOURCE')&&blank.text.includes('C2DEFAULT27_BLANK'));await page.close();
  page=await start(context);await chooseFile(page,fixtures[0]);
  report.negativeSetup.push('QA only: replace own Writer snapshot bytes in IndexedDB with [1,2]; never modifies editor/source/output package');
  await page.evaluate(async()=>{
    const db=await new Promise((ok,no)=>{const request=indexedDB.open('open-office-studio-standaardsjablonen');request.onsuccess=()=>ok(request.result);request.onerror=()=>no(request.error);});
    try{await new Promise((ok,no)=>{const tx=db.transaction(['voorkeuren','kopieen'],'readwrite'),get=tx.objectStore('voorkeuren').get('docx');get.onsuccess=()=>tx.objectStore('kopieen').put({id:get.result.id,soort:'docx',bytes:new Uint8Array([1,2])});tx.oncomplete=ok;tx.onabort=()=>no(tx.error);});}finally{db.close();}
  });
  await page.getByRole('button',{name:'New document',exact:false}).first().click();
  await page.getByText('The saved default template is invalid or belongs to another module. Opened a blank document.',{exact:true}).waitFor();
  await ready(page,'docx');await page.locator('.canvas-page canvas:visible').first().click({position:{x:150,y:100}});await page.keyboard.insertText('C2DEFAULT27_FALLBACK');
  const fallback=await save(page,'docx','corrupt-blank',output);check('corrupt snapshot visible editable blank fallback',!fallback.text.includes('TEMPLATE27_SOURCE')&&fallback.text.includes('C2DEFAULT27_FALLBACK'));
  check('Writer negative setup leaves other defaults unchanged',(await snapshots(page)).copies.filter(row=>row.module!=='docx'),original.copies.filter(row=>row.module!=='docx'));
  for(const fixture of fixtures)check(fixture.module+' source file remains byte-identical',sha256(await readFile(fixture.file)),fixture.sha256);
  check('no page JS errors',report.pageErrors,[]);await page.close();await context.close();
}
