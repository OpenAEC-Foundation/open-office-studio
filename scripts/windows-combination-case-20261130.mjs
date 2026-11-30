/** Real input only; no feedback submit, engine setter, route stub or SaveAs autofill. */
import assert from 'node:assert/strict';
import {readFile,writeFile}from'node:fs/promises';
import{join}from'node:path';
import{setTimeout as delay}from'node:timers/promises';
import{createHash}from'node:crypto';
import{unzipSync,strFromU8}from'fflate';
import{DOMParser}from'@xmldom/xmldom';
import{createInteractionBudget}from'./windows-combination-budget-20261130.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main',A='http://schemas.openxmlformats.org/drawingml/2006/main',P='http://schemas.openxmlformats.org/presentationml/2006/main';
export function inspectDocument(bytes,kind,oracle){
 const parts=unzipSync(bytes),part=kind==='docx'?'word/document.xml':'ppt/slides/slide1.xml',xml=strFromU8(parts[part]);const doc=new DOMParser().parseFromString(xml,'application/xml');assert.equal(doc.getElementsByTagName('parsererror').length,0);
 const result={sha256:sha(bytes),xmlSha256:sha(Buffer.from(xml)),part,bytes:bytes.length};
 if(kind==='docx')return{...result,text:[...doc.getElementsByTagNameNS(W,'t')].map(n=>n.textContent).join('')};
 assert(oracle?.targetShapeId&&oracle.targetShapeName,'Explicit fixture title identity is mandatory');
 const trees=doc.getElementsByTagNameNS(P,'spTree');assert.equal(trees.length,1);
 const shapes=[...trees[0].childNodes].filter(n=>n.nodeType===1&&n.namespaceURI===P&&['sp','pic','graphicFrame','cxnSp','grpSp'].includes(n.localName)).map(n=>{const props=n.getElementsByTagNameNS(P,'cNvPr');assert(props.length>0);return{type:n.localName,id:props[0].getAttribute('id'),name:props[0].getAttribute('name'),text:[...n.getElementsByTagNameNS(A,'t')].map(t=>t.textContent).join(''),paragraphs:n.getElementsByTagNameNS(A,'p').length};});
 const target=shapes.filter(n=>n.type==='sp'&&n.id===oracle.targetShapeId&&n.name===oracle.targetShapeName);assert.equal(target.length,1,'Exactly the identified title shape must exist');
 return{...result,text:target[0].text,titleParagraphs:target[0].paragraphs,drawingIdentity:shapes.map(({type,id,name})=>({type,id,name})),controlShapes:shapes.filter(n=>n!==target[0])};
}
export function assertPresentationControls(snapshot,oracle){assert.deepEqual(snapshot.drawingIdentity,oracle.drawingIdentity,'Drawing identity/count/order must be retained');assert.equal(snapshot.titleParagraphs,oracle.titleParagraphs);assert.deepEqual(snapshot.controlShapes,oracle.controlShapes,'Unedited control shapes must retain identity/text/paragraphs');}
export async function testCombination(c){
 const plan=JSON.parse(await readFile('docs/tests/windows-combination-20261130/plan.json'));assert.equal(c.report.identity.applicationCommit,plan.candidate);
 const budget=createInteractionBudget(plan.maxInteractionMs,{onExpire:c.abortInteraction});c.setInteractionBudget(budget);
 const evidence=c.report.combination={status:'running',plan,steps:[],fixtures:[],pids:[],feedbackSend:false};
 let page,currentPath,kind;const check=()=>budget.check();
 async function snapshot(){const value=inspectDocument(await readFile(currentPath),kind,plan.presentationOracle);if(kind==='pptx')assertPresentationControls(value,plan.presentationOracle);return value;}
 async function open(path,type){check();kind=type;currentPath=path;const pid=await c.startApplication(c.exe,c.port,path,type==='pptx'?'pptx':false);page=c.getPage();evidence.pids.push(pid);return pid;}
 async function focus(){check();if(kind==='docx'){await page.locator('.canvas-page canvas:visible').first().click({position:{x:150,y:100}});await page.waitForFunction(()=>document.activeElement?.matches('.paged-editor__yrs-input'));await page.keyboard.press('Control+End');}
 else{const canvas=page.getByTestId('pptx-slide-canvas');const r=await canvas.boundingBox();assert(r);await canvas.dblclick({position:{x:r.width*.29,y:r.height*.42}});await page.keyboard.press('End');assert.equal(await page.evaluate(()=>!!document.activeElement?.closest('[role=application]')),true,'Actual presentation application must have keyboard focus');}}
 async function preserve(label){check();await writeFile(join(c.out,label+'.'+kind),await readFile(currentPath),{flag:'wx'});await page.screenshot({path:join(c.out,label+'.png'),timeout:budget.timeout(5000)});}
 async function saved(label,expected){check();await page.keyboard.press('Control+s');const end=Math.min(budget.expiresAt,Date.now()+30000);while(Date.now()<end){check();if(await page.getByRole('dialog',{name:'Save as',exact:true}).count()){await preserve(label+'-unexpected-saveas');throw new Error('UNEXPECTED_SAVEAS_NO_AUTOFILL_OR_ALTERNATE_SAVE');}const result=await snapshot();if(result.text===expected&&!/[•●]/.test(await page.title())){evidence.steps.push({name:label,passed:true,...result});await writeFile(join(c.out,label+'.'+kind),await readFile(currentPath),{flag:'wx'});return result;}await delay(150);}throw new Error('Save terminal did not match independent '+kind+' text: '+label);}
 async function normalClose(){check();await c.closeApplication();const s=await snapshot();evidence.steps.push({name:kind+' normal full quit / closed-file snapshot',passed:true,...s});return s;}
 async function feedbackNoSend(){check();c.assertFeedbackGuard();const before=await snapshot();const trigger=page.getByRole('button',{name:'Send feedback',exact:true});await trigger.click();const d=page.getByRole('dialog',{name:'Send feedback',exact:true});const send=d.getByRole('button',{name:'Send feedback',exact:true});assert.equal(await send.isEnabled(),false);assert.equal(await d.locator('input[type=file]').count(),0);assert.equal(await d.getByRole('link').count(),0);assert((await d.innerText()).includes('private review inbox'));const field=d.getByLabel('Title',{exact:true});assert.equal(await field.inputValue(),'');assert.equal(await d.getByLabel('Name (optional)',{exact:true}).inputValue(),'');assert.equal(await d.getByLabel('Email (optional)',{exact:true}).inputValue(),'');await field.click();await page.keyboard.type('Een mooi woord');await page.keyboard.press('Control+Backspace');assert.equal(await field.inputValue(),'Een mooi ');assert.equal(await send.isEnabled(),false);await d.getByRole('button',{name:'Cancel',exact:true}).click();assert.equal(await trigger.evaluate(n=>n===document.activeElement),true);assert.deepEqual(await snapshot(),before);evidence.steps.push({name:kind+' feedback empty-disabled/private-copy/native input/cancel/document isolation; NO submit',passed:true});}
 try{return await budget.run(async()=>{
  for(const [i,fixture]of plan.fixtures.entries()){
   const bytes=await readFile(fixture.path);assert.equal(sha(bytes),fixture.sha256);kind=i===0?'docx':'pptx';const type=kind;const path=join(c.out,'Combination '+(type==='docx'?'Writer.docx':'Presentation.pptx'));await writeFile(path,bytes,{flag:'wx'});evidence.fixtures.push({path:fixture.path,sha256:sha(bytes)});await open(path,type);assert.equal((await snapshot()).text,fixture.original);
   // Qualify focus, real input, actual CtrlS, full quit and a different native PID first.
   await focus();await page.keyboard.type('!');await saved(type+'-preflight',fixture.original+'!');const closed=await normalClose();await open(path,type);assert.equal((await snapshot()).sha256,closed.sha256);await focus();await page.keyboard.press('Backspace');await saved(type+'-ordinary-backspace',fixture.original);
   if(type==='docx'){
    await page.keyboard.press('Control+f');const pane=page.getByRole('search',{name:'Find and Replace',exact:true});const q=pane.getByRole('searchbox',{name:'Find what',exact:true});await q.click();await page.keyboard.type('Een mooi woord');await page.keyboard.press('Control+Backspace');assert.equal(await q.inputValue(),'Een mooi ');await page.keyboard.press('Control+z');assert.equal(await q.inputValue(),'Een mooi woord');await page.keyboard.press('Escape');await pane.waitFor({state:'hidden'});await focus();await saved('writer-pane-input-isolation',fixture.original);
   }
   await feedbackNoSend();await focus();await page.keyboard.press('Control+Backspace');await saved(type+'-word-delete',plan.expectedWordDeleted);await page.keyboard.press('Control+z');await saved(type+'-word-undo',fixture.original);await page.keyboard.press('Control+y');await saved(type+'-word-redo',plan.expectedWordDeleted);const finalClosed=await normalClose();await open(path,type);assert.equal((await snapshot()).sha256,finalClosed.sha256);assert.equal((await snapshot()).text,plan.expectedWordDeleted);await focus();await page.keyboard.type('nieuw');await saved(type+'-fresh-input','Een mooi nieuw');await page.keyboard.press('Control+z');await saved(type+'-fresh-undo',plan.expectedWordDeleted);await preserve(type+'-fresh-visible');await normalClose();
  }
  evidence.status='passed';return{status:'passed'};
 });}finally{budget.dispose();}
}
