/** Synthetic controller negatives, never Linux native reference evidence. */
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {qualify,seal,expectedFromSeal,names} from './references.mjs';
const historical=JSON.parse(await readFile(new URL('../../docs/tests/linux-candidate-482-20261130/reference-followup.json',import.meta.url)));
const cases=historical.cases;
const copy=v=>structuredClone(v);
function make(test){
 const end=test.sourceText.length,bounds=test.name==='start'?[0,0]:test.name==='middle'?[end-2,end-2]:test.name==='selection'?[end-2,end]:[end,end];
 const value=test.name==='punctuation'?'':test.historicalWindowsExpected;
 const state={focused:true,documentHasFocus:true,tag:'TEXTAREA',requiredTitle:'',sendDisabled:true};
 const before={...state,value:test.sourceText,start:bounds[0],end:bounds[1]};
 const after={...state,value,start:value.length,end:value.length};
 if(test.name==='start')after.start=after.end=0;
 const events=[{type:'keydown',key:'Backspace',ctrl:true,target:'TEXTAREA'},...(test.name==='start'?[]:[{type:'input',inputType:'deleteWordBackward',target:'TEXTAREA'}])];
 return qualify({name:test.name,text:test.sourceText,keys:test.navigation},before,after,events);
}
const rows=cases.map(make),identity={referenceRoute:'ordinary-native-textarea',engineWordDeleteObserved:false,preflightAlreadyObserved:true,controllerOnly:true};
const sealed=seal(rows,identity);
assert.equal(expectedFromSeal(sealed.bytes,sealed.sha256,'punctuation','woord!!!',[]),'','Empty reference is not missing or fallback');
assert.throws(()=>assert.equal('woord',expectedFromSeal(sealed.bytes,sealed.sha256,'punctuation','woord!!!',[])),'Engine mismatch remains failure');
assert.throws(()=>seal(rows.slice(0,-1),identity));
const duplicates=copy(rows);duplicates[8]=copy(duplicates[0]);assert.throws(()=>seal(duplicates,identity));
assert.throws(()=>seal(rows,{...identity,engineWordDeleteObserved:true}));
const poison=copy(rows);poison[2].expected='woord';assert.throws(()=>seal(poison,identity));
const wrongWord=copy(rows);wrongWord[0].after.value='Een mooi woor';wrongWord[0].after.start=wrongWord[0].after.end=13;wrongWord[0].expected=wrongWord[0].after.value;assert.throws(()=>seal(wrongWord,identity));
const wrongSelection=copy(rows);wrongSelection[8].before.start=0;assert.throws(()=>seal(wrongSelection,identity));
const unfocused=copy(rows);unfocused[0].after.focused=false;assert.throws(()=>seal(unfocused,identity));
const undelivered=copy(rows);undelivered[2].events=[];assert.throws(()=>seal(undelivered,identity));
assert.throws(()=>expectedFromSeal(Buffer.from(sealed.bytes.toString().replace('woord!!!','woord!!')),sealed.sha256,'punctuation','woord!!!',[]));
assert.throws(()=>expectedFromSeal(sealed.bytes,sealed.sha256,'punctuation','other fixture',[]));
assert.throws(()=>expectedFromSeal(sealed.bytes,sealed.sha256,'middle','Een mooi woord',[]));
assert.equal(rows.length,names.length);
console.log(JSON.stringify({status:'PASS synthetic reference controller only',cases:9,emptyAccepted:true,engineMismatchRejected:true,missingDuplicatePoisonTamperWrongFixtureRejected:true,hardWordSelectionAndFocusDeliveryGuards:true,noNativeRun:true}));
