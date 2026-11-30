/** Pure controller negatives only. No UI, native app, clipboard, launch or host. */
import assert from 'node:assert/strict';
import {tableCaretSteps,runTableCaretProbe,qualifyGoTo,qualifySaved} from './table-caret.mjs';
const saved={qualified:true,structuralZipXmlValidated:true,table:1,row:1,cell:1,offset:14,fixtureSha256:'c32de032ca5ba726e9092a6d5fe52342fea9af6136cbbab20c5c023c1fdaf690',sha256:'a'.repeat(64)};
const choice={visible:true,title:'Go To',options:Array.from({length:8},(_,i)=>({text:i===4?'Table':'Other',selected:i===4?'true':'false'})),targets:['Table 1: 1 × 1 — Een mooi woord'],number:'1',goEnabled:true};
const focused={documentHasFocus:true,active:{testid:'yrs-input',connected:true,readOnly:false}};
function fixture(bad){const events=[];return {events,ui:{
 sourceUnchanged:async()=>{events.push('source');},press:async(key,modifier)=>events.push(['key',key,modifier]),type:async text=>events.push(['type',text]),click:async css=>events.push(['click',css]),
 waitForDialog:async()=>events.push('dialog'),waitForTableChoice:async()=>bad==='wrongTable'?{...choice,targets:['Table 2: 1 × 1 — Een mooi woord']}:choice,observe:async()=>choice,waitForDialogClosed:async()=>events.push('closed'),probe:async()=>bad==='focus'?{...focused,documentHasFocus:false}:focused,
 saveCheckpoint:async(name,text)=>{events.push(['save',name,text]);return name;},inspectTable:async(_path,phase)=>{events.push(['oracle',phase]);if(bad===phase)throw Error('independent '+phase+' mismatch');return {...saved,phase,actual:phase==='marker'?'Een mooi woordQ':'Een mooi woord'};}
 }};}
await assert.rejects(runTableCaretProbe({}),/BLOCKED: disabled/);
const ok=fixture();const result=await tableCaretSteps(ok.ui);assert.equal(result.wordDeletePerformed,false);assert(ok.events.findIndex(v=>Array.isArray(v)&&v[0]==='oracle'&&v[1]==='marker')<ok.events.findIndex(v=>Array.isArray(v)&&v[0]==='key'&&v[1]==='z'));
assert.equal(ok.events.filter(v=>Array.isArray(v)&&v[0]==='type'&&v[1]==='Q').length,1);
for(const bad of ['wrongTable','focus','marker','restored']){const test=fixture(bad);await assert.rejects(tableCaretSteps(test.ui),undefined,bad);if(bad==='marker')assert(!test.events.some(v=>Array.isArray(v)&&v[0]==='key'&&v[1]==='z'),'No continuation from unproven marker');}
for(const change of [{goEnabled:false},{number:'2'},{targets:[]},{options:choice.options.map(o=>({...o,selected:'false'}))}])assert.throws(()=>qualifyGoTo({...choice,...change},true));
for(const change of [{cell:2},{offset:0},{phase:'restored'},{sha256:''},{fixtureSha256:'b'.repeat(64)},{structuralZipXmlValidated:false}])assert.throws(()=>qualifySaved({...saved,phase:'marker',actual:'Een mooi woordQ',...change},'marker'));
assert(!ok.events.some(v=>Array.isArray(v)&&v[0]==='key'&&v[1]==='\uE003'),'Probe never issues Backspace');
console.log(JSON.stringify({status:'PASS pure table controller only',disabledEntry:true,wrongTargetFocusMarkerRestoreReject:true,oneQOnly:true,undoAfterIndependentMarker:true,noWordDelete:true,nativeExecuted:false}));
