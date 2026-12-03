/** Synthetic-only observational QA. No application state/input setters. */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
const hash=b=>createHash('sha256').update(b).digest('hex');
export const descriptionSelector='form.office-feedback-form > label:has(> textarea) > textarea';
export async function descriptionField(dialog){
  const field=dialog.locator(descriptionSelector);assert.equal(await field.count(),1,'Exactly one source-bound Description textarea');
  const contract=await field.evaluate(e=>({tag:e.tagName,rows:e.rows,maxLength:e.maxLength,readOnly:e.readOnly,disabled:e.disabled,labels:Array.from(e.labels??[]).map(l=>Array.from(l.childNodes).filter(n=>n.nodeType===Node.TEXT_NODE).map(n=>n.textContent).join('').replace(/\s+/g,' ').trim())}));
  assert.deepEqual(contract,{tag:'TEXTAREA',rows:5,maxLength:5000,readOnly:false,disabled:false,labels:['Description']});
  assert(await field.isVisible(),'Description must be visible');assert(await field.isEnabled(),'Description must be enabled');return field;
}
/** Runs in the new blank document before app load; keeps only synthetic events. */
export function installKeyObserver(){
  const records=[];Object.defineProperty(window,'__OOS_DB_QA_KEYS',{value:records,configurable:true});
  const describe=e=>e instanceof Element?{tag:e.tagName,type:e.getAttribute('type'),id:e.id,ariaLabel:e.getAttribute('aria-label'),value:'value' in e?e.value:null,start:'selectionStart' in e?e.selectionStart:null,end:'selectionEnd' in e?e.selectionEnd:null}:null;
  for(const type of ['keydown','keyup','beforeinput','input','focusin','focusout'])window.addEventListener(type,event=>{
    const record={type,key:'key' in event?event.key:null,code:'code' in event?event.code:null,ctrl:!!event.ctrlKey,meta:!!event.metaKey,alt:!!event.altKey,shift:!!event.shiftKey,inputType:'inputType' in event?event.inputType:null,defaultPreventedAtCapture:event.defaultPrevented,target:describe(event.target),activeAtCapture:describe(document.activeElement),time:performance.now()};records.push(record);if(records.length>300)records.shift();
    queueMicrotask(()=>{record.defaultPreventedAfterDispatch=event.defaultPrevented;record.activeAfterDispatch=describe(document.activeElement);});
  },true);
}
export async function checkpoint(page,request,report,label){
  assert.equal(request.syntheticDataOnly,true);assert(/^[a-z0-9-]+$/.test(label));
  const dialog=page.getByRole('dialog',{name:'Send feedback',exact:true});
  const result={label,utc:new Date().toISOString(),url:page.url(),exactNamedDialogCount:await dialog.count(),legacyExactDescriptionCount:await dialog.getByLabel('Description',{exact:true}).count(),fixedDescriptionCount:await dialog.locator(descriptionSelector).count()};
  result.dom=await page.evaluate(()=>{
    const field=e=>({tag:e.tagName,type:e.getAttribute('type'),id:e.id,name:e.getAttribute('name'),value:'value' in e?e.value:null,textContent:e.textContent,disabled:'disabled' in e?e.disabled:null,readOnly:'readOnly' in e?e.readOnly:null,hidden:e.hidden,inertAncestor:!!e.closest('[inert]'),ariaLabel:e.getAttribute('aria-label'),ariaLabelledby:e.getAttribute('aria-labelledby'),labels:Array.from(e.labels??[]).map(l=>({textContent:l.textContent,outerHTML:l.outerHTML})),selectionStart:'selectionStart' in e?e.selectionStart:null,selectionEnd:'selectionEnd' in e?e.selectionEnd:null});
    return {dialogs:Array.from(document.querySelectorAll('[role="dialog"]')).map(d=>({outerHTML:d.outerHTML,visibility:getComputedStyle(d).visibility,display:getComputedStyle(d).display,rect:{width:d.getBoundingClientRect().width,height:d.getBoundingClientRect().height},fields:Array.from(d.querySelectorAll('input,textarea,select,button')).map(field)})),activeElement:document.activeElement?field(document.activeElement):null,keyEvents:window.__OOS_DB_QA_KEYS??null};
  });
  const bytes=Buffer.from(JSON.stringify(result,null,2)+'\n'),file=path.join(request.output,'checkpoint-'+label+'.json');await fs.writeFile(file,bytes,{flag:'wx'});(report.diagnosticCheckpoints??=[]).push({label,file,sha256:hash(bytes)});return result;
}
export async function retainFailureEvidence(page,request,report){
  assert.equal(request.syntheticDataOnly,true);if(!page||page.isClosed()){report.failureEvidence={unavailable:'Own page absent/closed'};return;}
  report.failureEvidence={};
  try{await checkpoint(page,request,report,'failure-before-cleanup');}catch(error){report.failureEvidence.checkpointError=String(error);}
  try{const bytes=Buffer.from(await page.content());const file=path.join(request.output,'failure-before-cleanup.html');await fs.writeFile(file,bytes,{flag:'wx'});report.failureEvidence.dom={file,sha256:hash(bytes)};}catch(error){report.failureEvidence.domError=String(error);}
  try{const bytes=await page.screenshot({timeout:2000,fullPage:true});const file=path.join(request.output,'failure-before-cleanup.png');await fs.writeFile(file,bytes,{flag:'wx'});report.failureEvidence.png={file,sha256:hash(bytes)};}catch(error){report.failureEvidence.pngError=String(error);}
}
