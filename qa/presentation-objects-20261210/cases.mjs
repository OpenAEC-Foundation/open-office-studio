import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { sha } from './oracle.mjs';
import { keyboardPolicy, validateBrowserPlatform } from './authority.mjs';
import { legacyTextFocus, textSelectionKeys } from './legacy-focus.mjs';
import { selectSlideReference } from './reference-select.mjs';

/** Host-only boundary mock. No document/model/API mutation and no OS clipboard. */
export function clipboardSandbox(){
  if('__TAURI_INTERNALS__' in window)throw Error('Native route forbidden');
  const contents=new Map(),events=[];
  const clipboard={
    async writeText(text){contents.clear();contents.set('text/plain',new Blob([String(text)],{type:'text/plain'}));events.push({op:'writeText',length:String(text).length});},
    async readText(){events.push({op:'readText'});return await contents.get('text/plain')?.text()??'';},
    async write(items){contents.clear();if(items.length!==1)throw Error('Clipboard mock requires exactly one item');for(const type of items[0].types)contents.set(type,await items[0].getType(type));events.push({op:'write',types:[...contents.keys()]});},
    async read(){events.push({op:'read'});return contents.size?[new ClipboardItem(Object.fromEntries(contents))]:[];},
  };
  Object.defineProperty(navigator,'clipboard',{value:clipboard,configurable:true});
  // Never let an unexpected browser default clipboard action reach the host.
  for(const name of ['copy','cut'])window.addEventListener(name,e=>{if(e.isTrusted){e.preventDefault();events.push({op:'blocked-native-default',type:name});}},true);
  const exec=document.execCommand.bind(document);document.execCommand=(command,...args)=>{if(/^(copy|cut|paste)$/i.test(command))throw Error('OS clipboard command forbidden');return exec(command,...args);};
  Object.defineProperty(window,'__qaClipboardReadOnly',{value:async()=>({events:[...events],text:await contents.get('text/plain')?.text()??'',types:[...contents.keys()]})});
}

export async function runCases({browser,origin,route,fixture,replacement,out,oracle,report,deadline,hostPlatform}){
  let context,page,counter=0;const artifacts=[],keys=keyboardPolicy(hostPlatform);
  const bounded=()=>{assert(Date.now()<deadline,'Work deadline exceeded');};
  const record=(name,detail={})=>{bounded();report.cases.push({name,passed:true,...detail});};
  const equalObjects=(a,b)=>assert.deepEqual(a.slides.map(s=>s.objects),b.slides.map(s=>s.objects));
  const ready=async()=>{await page.getByTestId('pptx-slide-canvas').waitFor({state:'visible',timeout:45000});await page.locator('.office-presentatie [role="application"]').waitFor();};
  const tab=async(name)=>{bounded();await page.getByRole('tab',{name,exact:true}).filter({visible:true}).click();};
  const canvas=()=>page.getByTestId('pptx-slide-canvas');
  const focusBlank=async()=>{await canvas().click({position:{x:12,y:12}});assert(await page.evaluate(()=>!!document.activeElement?.closest('.office-presentatie')&&!document.activeElement?.closest('[role="dialog"]')),'Canvas focus precondition');};
  const fresh=async(bytes,name)=>{bounded();if(context){await context.close();report.closedContexts++;}context=await browser.newContext({viewport:{width:1500,height:1050},acceptDownloads:true,serviceWorkers:'block'});report.createdContexts++;await context.addInitScript(clipboardSandbox);await context.addInitScript(()=>localStorage.setItem('openaec-office-instellingen',JSON.stringify({taal:'en',thema:'light',spelling:{controleren:false,autocorrectie:false}})));page=await context.newPage();page.setDefaultTimeout(15000);page.on('pageerror',e=>report.errors.push(String(e)));await page.goto(origin+route,{waitUntil:'domcontentloaded'});const observation=await page.evaluate(()=>({platform:navigator.platform,userAgent:navigator.userAgent,tauri:'__TAURI_INTERNALS__'in window}));validateBrowserPlatform(hostPlatform,observation);report.browserPlatforms??=[];report.browserPlatforms.push(observation);await page.locator('input[type=file]').first().setInputFiles({name,mimeType:'application/vnd.openxmlformats-officedocument.presentationml.presentation',buffer:Buffer.from(bytes)});await ready();};
  async function save(label){
    bounded();const name=String(++counter).padStart(2,'0')+'-'+label,event=page.waitForEvent('download',{timeout:25000});await page.keyboard.press('ControlOrMeta+s');
    const dialog=page.getByRole('dialog',{name:'Save as',exact:true});
    // Both documented browser save routes are accepted, but only a real download is evidence.
    const route=await Promise.race([event.then(()=> 'download'),dialog.waitFor({state:'visible',timeout:15000}).then(()=> 'dialog')]);
    if(route==='dialog'){await dialog.getByLabel(/File name/i).fill(name);await dialog.getByRole('button',{name:'Save',exact:true}).click();await dialog.waitFor({state:'hidden'});}
    const download=await event;assert.equal(await download.failure(),null);const file=path.join(out,name+'.pptx');await download.saveAs(file);const bytes=await fs.readFile(file),inspection=oracle.inspect(bytes);artifacts.push({file:path.basename(file),size:bytes.length,sha256:sha(bytes),inspection});return {bytes,inspection};
  }
  const checkpoint=async(label,expected)=>{const a=await save(label);equalObjects(a.inspection,expected);record(label,{sha256:sha(a.bytes)});return a;};
  const reimport=async(label,state)=>{await fresh(state.bytes,label+'.pptx');const again=await checkpoint(label+'-fresh-reimport',state.inspection);record(label+' fresh browser context and downloaded PPTX preserve drawing/media');return again;};
  async function selectTextA(mode='all'){
    const b=await canvas().boundingBox();assert(b&&b.width>300);const x=b.width*1600000/12191999,y=b.height*950000/6858000;await canvas().dblclick({position:{x,y}});
    report.focusObservations??=[];
    try{await page.waitForFunction(legacyTextFocus,{readyOnly:true},{timeout:2000});}
    finally{report.focusObservations.push(await page.evaluate(legacyTextFocus,{}));}
    for(const key of textSelectionKeys(mode,keys))await page.keyboard.press(key);
  }
  const dialog=async(title)=>{await tab('Arrange');await page.getByRole('button',{name:title,exact:true}).click();const d=page.getByRole('dialog',{name:title,exact:true});await d.waitFor();return d;};
  const pick=async(d,names)=>{for(const box of await d.getByRole('checkbox').all())if(await box.isChecked())await box.uncheck();for(const name of names)await d.getByRole('checkbox',{name,exact:true}).check();};
  const close=async d=>{await d.getByRole('button',{name:'Close',exact:true}).last().click();await d.waitFor({state:'hidden'});};
  const applyReload=async(d,button='Apply')=>{const before=await canvas().elementHandle();assert(before);try{await d.getByRole('button',{name:button,exact:true}).click();await d.waitFor({state:'hidden'});await page.waitForFunction(el=>!el.isConnected,before,{timeout:20000});await ready();}finally{await before.dispose();}};
  async function history(label,key,expected){await focusBlank();await page.keyboard.press(key);return checkpoint(label,expected);}
  try{
    const source=oracle.inspect(fixture);await fresh(fixture,'Object-fixture.pptx');const baseline=await checkpoint('preflight-import-save',source);await reimport('preflight',baseline);
    await selectTextA('end');await page.keyboard.press('Q');const edited=structuredClone(source);oracle.byName(edited.slides[0],'Shape A').text='ALPHA BRAVOQ';oracle.byName(edited.slides[0],'Shape A').bold=Array.from('ALPHA BRAVOQ',()=>true);
    // The full target XML text and the four unedited drawing/media controls are mandatory.
    const e=await checkpoint('preflight-real-pointer-keyboard-edit',edited);await selectTextA('end');await page.keyboard.press('ControlOrMeta+z');await checkpoint('preflight-undo',source);await selectTextA('end');await page.keyboard.press('ControlOrMeta+y');await checkpoint('preflight-redo',edited);await reimport('preflight-edited',e);
    // A separate fresh fixture keeps text history independent of structural reload actions.
    await fresh(fixture,'Alignment.pptx');let d=await dialog('Objects and position');await pick(d,['Shape A','Shape B','Shape C']);await d.getByRole('button',{name:'Left',exact:true}).click();await d.getByRole('status').filter({hasText:'applied'}).waitFor();await close(d);
    const aligned=structuredClone(source);for(const n of ['Shape A','Shape B','Shape C'])oracle.byName(aligned.slides[0],n).rect.x=600000;
    const alignment=await checkpoint('three-object-left-align',aligned);await history('alignment-one-step-undo','ControlOrMeta+z',source);await history('alignment-redo','ControlOrMeta+y',aligned);await reimport('alignment',alignment);
    await fresh(fixture,'Distribution.pptx');d=await dialog('Objects and position');await pick(d,['Shape A','Shape B','Shape C']);await d.getByRole('button',{name:'Equal horizontal spacing',exact:true}).click();await d.getByRole('status').filter({hasText:'applied'}).waitFor();await close(d);const distributed=structuredClone(source);oracle.byName(distributed.slides[0],'Shape B').rect.x=3550000;const dist=await checkpoint('three-unequal-widths-equal-spacing',distributed);await history('distribution-one-step-undo','ControlOrMeta+z',source);await history('distribution-redo','ControlOrMeta+y',distributed);await reimport('distribution',dist);
    await fresh(fixture,'Slide-relative.pptx');d=await dialog('Objects and position');await pick(d,['Image Red']);const reference=await selectSlideReference(d);report.referenceObservations??=[];report.referenceObservations.push(reference);await d.getByRole('button',{name:'Center',exact:true}).click();await d.getByRole('status').filter({hasText:'applied'}).waitFor();await close(d);const centered=structuredClone(source);oracle.byName(centered.slides[0],'Image Red').rect.x=5196000;const center=await checkpoint('single-image-slide-relative-center',centered);await history('slide-relative-one-step-undo','ControlOrMeta+z',source);await history('slide-relative-redo','ControlOrMeta+y',centered);await reimport('slide-relative',center);
    await fresh(fixture,'Grouping.pptx');d=await dialog('Group objects');assert.equal(await d.getByRole('button',{name:'Apply',exact:true}).isEnabled(),false);await pick(d,['Shape A','Shape B']);await d.getByLabel('Group name',{exact:true}).fill('QA pair');await d.getByRole('button',{name:'Cancel',exact:true}).click();await checkpoint('group-cancel-unchanged',source);
    d=await dialog('Group objects');await pick(d,['Shape A','Shape B']);await d.getByLabel('Group name',{exact:true}).fill('QA pair');await applyReload(d);
    const grouped=structuredClone(source),members=grouped.slides[0].objects.splice(0,2);grouped.slides[0].objects.unshift({kind:'grpSp',name:'QA pair',rect:{x:600000,y:500000,width:4800000,height:2100000,rotation:0},children:members});
    const g=await checkpoint('group-exact-two-members-controls-preserved',grouped);await reimport('group',g);d=await dialog('Ungroup');await d.getByRole('radio',{name:'QA pair',exact:true}).check();await applyReload(d);const ungrouped=await checkpoint('ungroup-member-position-media-preserved',source);await reimport('ungroup',ungrouped);
    await fresh(fixture,'Pictures.pptx');await tab('Shape Format');await page.getByRole('button',{name:'Edit picture',exact:true}).click();d=page.getByRole('dialog',{name:'Edit picture',exact:true});await d.getByLabel('Picture',{exact:true}).selectOption({label:'Image Red'});await d.getByLabel('Left (%)',{exact:true}).fill('10');await d.getByLabel('Top (%)',{exact:true}).fill('20');await d.getByLabel('Transparency (%)',{exact:true}).fill('25');await d.screenshot({path:path.join(out,'picture-dialog.png')});await d.getByRole('button',{name:'Cancel',exact:true}).click();await checkpoint('picture-cancel-unchanged',source);
    await page.getByRole('button',{name:'Edit picture',exact:true}).click();d=page.getByRole('dialog',{name:'Edit picture',exact:true});await d.getByLabel('Picture',{exact:true}).selectOption({label:'Image Red'});await d.getByLabel('Left (%)',{exact:true}).fill('10');await d.getByLabel('Top (%)',{exact:true}).fill('20');await d.getByLabel('Transparency (%)',{exact:true}).fill('25');await applyReload(d);
    const cropped=structuredClone(source),red=oracle.byName(cropped.slides[0],'Image Red');red.crop={l:10000,t:20000,r:0,b:0};red.alpha=75000;const crop=await checkpoint('image-crop-alpha-only-target',cropped);await reimport('image-crop',crop);
    await tab('Shape Format');await page.getByRole('button',{name:'Edit picture',exact:true}).click();d=page.getByRole('dialog',{name:'Edit picture',exact:true});await d.getByLabel('Picture',{exact:true}).selectOption({label:'Image Red'});await d.getByLabel('Replace picture (PNG/JPEG, up to 20 MB)',{exact:true}).setInputFiles({name:'green.png',mimeType:'image/png',buffer:replacement});await applyReload(d);const replaced=structuredClone(cropped);oracle.byName(replaced.slides[0],'Image Red').mediaSha256=sha(replacement);oracle.byName(replaced.slides[0],'Image Red').mediaSize=replacement.length;const rp=await checkpoint('image-replace-target-blue-unchanged',replaced);await reimport('image-replace',rp);
    await fresh(fixture,'Text-clipboard.pptx');await selectTextA();await page.keyboard.press('ControlOrMeta+x');const cut=structuredClone(source);oracle.byName(cut.slides[0],'Shape A').text='';oracle.byName(cut.slides[0],'Shape A').bold=[];const cutResult=await save('text-in-shape-cut');assert.equal(oracle.byName(cutResult.inspection.slides[0],'Shape A').text,'');for(const name of ['Shape B','Shape C','Image Red','Image Blue'])assert.deepEqual(oracle.byName(cutResult.inspection.slides[0],name),oracle.byName(source.slides[0],name));const clipboard=await page.evaluate(()=>window.__qaClipboardReadOnly());assert.equal(clipboard.text,'ALPHA BRAVO');assert(clipboard.events.some(e=>['write','writeText'].includes(e.op)));record('text-in-shape-CtrlX-page-local-clipboard',{clipboard});
    await selectTextA();await page.keyboard.press('ControlOrMeta+z');await checkpoint('text-cut-undo',source);await selectTextA();await page.keyboard.press('ControlOrMeta+y');const cutAgain=await save('text-cut-redo');assert.equal(oracle.byName(cutAgain.inspection.slides[0],'Shape A').text,'');record('text-cut-redo');await selectTextA();await page.keyboard.press('ControlOrMeta+Shift+v');const pasted=await save('paste-as-text-from-mocked-clipboard');assert.equal(oracle.byName(pasted.inspection.slides[0],'Shape A').text,'ALPHA BRAVO');for(const name of ['Shape B','Shape C','Image Red','Image Blue'])assert.deepEqual(oracle.byName(pasted.inspection.slides[0],name),oracle.byName(source.slides[0],name));record('text-only-paste-keyboard-not-object-paste');await reimport('text-cut-paste',pasted);
    await fresh(fixture,'Slide-copy.pptx');await tab('Slide');await page.getByRole('button',{name:'Copy slides',exact:true}).click();await page.waitForFunction(async()=> (await window.__qaClipboardReadOnly()).text.length>100);const slideClipboard=await page.evaluate(()=>window.__qaClipboardReadOnly());assert(slideClipboard.text.length>100);await page.getByRole('button',{name:'Paste slides',exact:true}).click();d=page.getByRole('dialog',{name:'Reuse slides',exact:true});await applyReload(d,'Insert slides');const copied=await save('explicit-copy-paste-slides');assert.equal(copied.inspection.slides.length,2);for(const slide of copied.inspection.slides)assert.deepEqual(slide.objects,source.slides[0].objects);record('explicit-slide-copy-paste-preserves-two-images-and-three-shapes');await reimport('copied-slides',copied);
    await page.screenshot({path:path.join(out,'final-slide.png')});assert.deepEqual(report.errors,[]);record('source-fixture-unchanged',{sha256:sha(fixture)});
    report.unproved=['Selected whole-object cut/paste: no qualified product route or runtime acceptance in this case set.','Group/image reload clears history by documented contract; no undo-across-reload claim.','Native Windows/Linux/macOS and OS clipboard/interapplication transfer.'];
  }catch(error){if(page&&!page.isClosed()){await page.screenshot({path:path.join(out,'failure.png')}).catch(()=>{});await fs.writeFile(path.join(out,'failure-dom.txt'),await page.locator('body').innerText().catch(()=>''));}throw error;}
  finally{if(context){await context.close();report.closedContexts++;}await fs.writeFile(path.join(out,'drawing-audit.json'),JSON.stringify(artifacts,null,2));}
}
