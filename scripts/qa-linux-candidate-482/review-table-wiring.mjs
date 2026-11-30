/** Execute exact native table adapter against offline doubles only. No launch/host/network. */
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {tableCaretSteps,qualifyGoTo,observeGoTo} from './table-caret.mjs';
import {SavedXmlMismatch} from './isolation.mjs';
const native=(await readFile(new URL('./native.mjs',import.meta.url),'utf8')).replace(/\r\n/g,'\n');
const start=native.indexOf('async function qualifyNativeTableCaret(item){'),end=native.indexOf('\ntry{',start);assert(start>0&&end>start);const code=native.slice(start,end);
const fixture=await readFile(new URL('./fixtures/table398-original.docx',import.meta.url)),sha=b=>createHash('sha256').update(b).digest('hex');
const paths=['src/tekst/zoeken/ZoekPaneel.tsx','src/tekst/zoeken/ganaar.ts','src/werkruimte/Dialoog.tsx','src/i18n/locales/en/writer.json'];
const choice={visible:true,title:'Go To',options:Array.from({length:8},(_,i)=>({text:i===4?'Table':'Other',selected:i===4?'true':'false'})),targets:['Table 1: 1 × 1 — Een mooi woord'],number:'1',goEnabled:true};
function testContext(bad){
 const events=[],records=[],config={candidateLabel:bad==='C2'?'C2':'C3',tableCaretProbe:{enabled:bad!=='disabled',uiSourceInputs:paths.map(path=>({path,sha256:sha(Buffer.from(path))}))}};
 const context=vm.createContext({assert,sha,config,sourceDir:'/candidate-source',here:'/own-qa',join,tableCaretSteps,qualifyGoTo,
  readFile:async path=>path==='original.docx'?(bad==='fixture'?Buffer.from('wrong input'):fixture):(bad==='source'?Buffer.from('changed source'):Buffer.from(paths.find(p=>path.replace(/\\/g,'/').endsWith(p)))),
  press:async(...keys)=>events.push(['key',...keys]),type:async text=>events.push(['type',text]),click:async css=>events.push(['click',css]),
  probe:async()=>({documentHasFocus:true,active:{testid:'yrs-input',connected:true,readOnly:false}}),
  evaluate:async script=>script===observeGoTo?choice:true,wait:async check=>check(),
  save:async(name)=>{events.push(['save',name]);if(bad==='markerSave'&&name.endsWith('-Q')||bad==='restoreSave'&&name.endsWith('-undo'))throw new SavedXmlMismatch({name});return name;},
  execFileSync:(_command,args)=>{const phase=args.at(-1);events.push(['oracle',phase]);return JSON.stringify({qualified:true,structuralZipXmlValidated:true,phase,table:1,row:1,cell:bad==='wrongCell'?2:1,offset:14,actual:phase==='marker'?'Een mooi woordQ':'Een mooi woord',fixtureSha256:sha(fixture),sha256:'a'.repeat(64)});},
  writeFile:async()=>{},record:v=>records.push(v)
 });vm.runInContext('config=JSON.parse(JSON.stringify(config))',context);return {events,records,run:()=>vm.runInContext(code+`;qualifyNativeTableCaret({input:'original.docx',sha256:'${sha(fixture)}'})`,context)};
}
const positive=testContext();await positive.run();assert(positive.records.some(v=>v.tableCaretQualification));assert.equal(positive.events.filter(v=>v[0]==='type'&&v[1]==='Q').length,1);
for(const bad of ['C2','disabled','fixture','source','wrongCell','markerSave','restoreSave']){
 const t=testContext(bad);await assert.rejects(t.run(),e=>['wrongCell','markerSave','restoreSave'].includes(bad)?e.message==='STOP: table caret positive control not qualified'&&!(e instanceof SavedXmlMismatch):true,bad);
 assert(!t.records.some(v=>v.tableCaretQualification),bad+' cannot claim table position');
 assert(!t.events.some(v=>v[0]==='key'&&v[1]==='\uE003'),bad+' cannot issue delete');
 if(['C2','disabled','fixture','source'].includes(bad))assert.equal(t.events.length,0,bad+' must stop before UI');
}
assert(native.indexOf('if(kind===\'writer\'&&item.name===\'table\')await qualifyNativeTableCaret(item);')<native.indexOf("if(item.name==='history')"));
console.log(JSON.stringify({status:'PASS offline exact native table adapter',pendingC3NeverC2:true,wrongFixtureSourceCellAndUnprovenSaveStop:true,noIsolatableMarkerMismatch:true,oneQSaveUndoRestoreBeforeDelete:true,nativeExecuted:false}));
