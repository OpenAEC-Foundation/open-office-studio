import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {preloadEditWasm} from '../../node_modules/@betteroffice/docx/dist/wasm-edit.mjs';
import {createYrsSession} from '@betteroffice/docx/yrs';
const root=process.cwd(), output=path.resolve('.local/issue435-sdk-contract/report.json');
const digest=b=>createHash('sha256').update(b).digest('hex');
const wasm=await fs.readFile('vendor/tekstengine/docx_edit_bg.wasm');
const fixture=await fs.readFile('public/templates/nieuw.docx');
const report={scope:'Node/WASM API contract only; no application-cause or acceptance claim',created:new Date().toISOString(),node:process.version,root,wasmSha256:digest(wasm),fixtureSha256:digest(fixture),events:[],states:[],errors:[]};
let s,off,stage='setup',callbackDepth=0,anchors;
function value(fn){try{return {ok:true,value:fn()}}catch(e){return {ok:false,error:String(e.stack??e)}}}
function state(label){report.states.push({label,paragraphs:value(()=>s.paragraphs('body')),selection:value(()=>s.selection()),resolved:anchors?{start:value(()=>s.resolveStickyPosition(anchors.start)),end:value(()=>s.resolveStickyPosition(anchors.end))}:null});}
try{
  await preloadEditWasm(wasm);s=await createYrsSession();s.openDocx(fixture,true);
  const paraId=s.paragraphs('body')[0].paraId,loc=offset=>({story:'body',paraId,offset});
  s.setSelection(loc(0));
  off=s.onUpdate((update,origin)=>{
    callbackDepth++;const event={stage,origin,depth:callbackDepth,updateBytes:update.length,paragraphs:value(()=>s.paragraphs('body')),selection:value(()=>s.selection())};
    event.selectionAnchor=value(()=>{const sel=s.selection();return sel?s.encodeStickyPosition(sel.head):null});
    if(stage==='insertPayload'){
      event.startAnchor=value(()=>s.encodeStickyPosition(loc(9)));event.endAnchor=value(()=>s.encodeStickyPosition(loc(25)));
      if(event.startAnchor.ok&&event.endAnchor.ok){anchors={start:event.startAnchor.value,end:event.endAnchor.value};}
    }
    report.events.push(event);callbackDepth--;
  });
  stage='insertPrefix';s.insertText(loc(0),'CONTROL: ');state('after insertPrefix before explicit setSelection');
  stage='setSelection9';s.setSelection(loc(9));state('after setSelection9');
  stage='insertPayload';s.insertText(loc(9),'BOLD ITALIC tail');state('after insertPayload before explicit setSelection');
  stage='setSelection25';s.setSelection(loc(25));state('after setSelection25');
  stage='insertLaterX';s.insertText(loc(25),'X');state('after later X before explicit selection');
  stage='setSelection26';s.setSelection(loc(26));state('after setSelection26');
  report.completed=true;
}catch(e){report.completed=false;report.errors.push(String(e.stack??e));}
finally{try{off?.();report.unsubscribed=true}catch(e){report.errors.push(String(e))}try{s?.destroy();report.sessionDestroyed=true}catch(e){report.errors.push(String(e))}await fs.mkdir(path.dirname(output),{recursive:true});await fs.writeFile(output,JSON.stringify(report,null,2)+'\n');}
console.log(JSON.stringify({output,completed:report.completed,events:report.events.map(e=>({stage:e.stage,paragraphs:e.paragraphs.ok,selection:e.selection,selectionAnchor:e.selectionAnchor.ok,startAnchor:e.startAnchor?.ok,endAnchor:e.endAnchor?.ok})),errors:report.errors,sha256:digest(await fs.readFile(output))},null,2));
