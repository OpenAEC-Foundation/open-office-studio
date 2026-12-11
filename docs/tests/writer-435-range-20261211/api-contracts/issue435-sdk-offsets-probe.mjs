import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {preloadEditWasm} from '../../node_modules/@betteroffice/docx/dist/wasm-edit.mjs';
import {createYrsSession} from '@betteroffice/docx/yrs';
const digest=b=>createHash('sha256').update(b).digest('hex');
const output=path.resolve('.local/issue435-sdk-offsets/report.json');
const wasm=await fs.readFile('vendor/tekstengine/docx_edit_bg.wasm'),fixture=await fs.readFile('public/templates/nieuw.docx');
const report={scope:'Bounded YrsLoc/readParagraphs offset contract only',created:new Date().toISOString(),node:process.version,source:'88aa98cb8f118a5786a148093aa59114daa11e49',wasmSha256:digest(wasm),fixtureSha256:digest(fixture),snapshots:[],operations:[],errors:[]};
let s;
const loc=(paraId,offset)=>({story:'body',paraId,offset});
function snapshot(label){report.snapshots.push({label,selection:s.selection(),raw:s.paragraphs('body').map(p=>({...p,utf16Length:p.text.length})),accepted:s.readParagraphs({story:'body',view:'accepted'}),original:s.readParagraphs({story:'body',view:'original'})});}
try{
  await preloadEditWasm(wasm);s=await createYrsSession();s.openDocx(fixture,true);
  const p0=s.paragraphs('body')[0].paraId;
  report.operations.push({op:'insertText',at:loc(p0,0),text:'A😀BC',receipt:s.insertText(loc(p0,0),'A😀BC')});
  s.setSelection(loc(p0,5));snapshot('emoji one paragraph');
  report.operations.push({op:'insertLineBreak',at:loc(p0,3),receipt:s.insertLineBreak(loc(p0,3))});
  s.setSelection(loc(p0,6));snapshot('soft break plus emoji');
  const split=s.splitParagraph(loc(p0,6));report.operations.push({op:'splitParagraph',at:loc(p0,6),receipt:split});
  const p1=split.secondParaId;
  report.operations.push({op:'insertText',at:loc(p1,0),text:'D🧪EF',receipt:s.insertText(loc(p1,0),'D🧪EF')});
  s.setSelection(loc(p1,5));snapshot('two paragraphs with emoji');
  const range={story:'body',start:{paraId:p1,offset:1},end:{paraId:p1,offset:3}},author={name:'Synthetic contract probe',date:'2026-12-11T08:45:00.000Z'};
  report.operations.push({op:'tracked delete emoji',range,author,receipt:s.deleteRange(range,author)});
  snapshot('after tracked deletion before explicit selection');
  s.setSelection(loc(p1,5));snapshot('explicit raw end5 after tracked deletion');
  report.completed=true;
}catch(e){report.completed=false;report.errors.push(String(e.stack??e));}
finally{try{s?.destroy();report.sessionDestroyed=true}catch(e){report.errors.push(String(e))}await fs.mkdir(path.dirname(output),{recursive:true});await fs.writeFile(output,JSON.stringify(report,null,2)+'\n');}
console.log(JSON.stringify({output,completed:report.completed,snapshots:report.snapshots.map(s=>({label:s.label,head:s.selection?.head,raw:s.raw.map(p=>({text:p.text,length:p.utf16Length})),accepted:s.accepted,original:s.original})),errors:report.errors,sha256:digest(await fs.readFile(output))},null,2));
