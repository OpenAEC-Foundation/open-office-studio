/** Plain native-field observations only. Engine values cannot create expectations. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
export const names=['word','spaces','punctuation','dutch','combining','emoji','middle','start','selection'];
const fixed={word:['Een mooi ',9],start:['Een mooi woord',0],selection:['Een mooi woo',12]};
const digest=b=>createHash('sha256').update(b).digest('hex');
export function qualify(test,before,after,events){
 assert(names.includes(test.name));assert.equal(before.value,test.text);
 for(const state of [before,after]){
  assert(state.focused&&state.documentHasFocus&&state.tag==='TEXTAREA');
  assert.equal(state.requiredTitle,'');assert.equal(state.sendDisabled,true);
  assert(Number.isInteger(state.start)&&Number.isInteger(state.end)&&state.start>=0&&state.end>=state.start&&state.end<=state.value.length);
 }
 const end=test.text.length;
 const selection=test.name==='start'?[0,0]:test.name==='middle'?[end-2,end-2]:test.name==='selection'?[end-2,end]:[end,end];
 assert.deepEqual([before.start,before.end],selection,'Actual native reference caret/selection setup');
 assert(events.some(e=>e.type==='keydown'&&e.key==='Backspace'&&e.ctrl===true&&e.target==='TEXTAREA'),'Actual native word-delete key delivery');
 assert.equal(after.start,after.end,'Native reference selection collapses');
 if(test.name!=='start')assert(events.some(e=>e.type==='input'&&typeof e.inputType==='string'&&e.target==='TEXTAREA'),'Actual native input event required');
 if(Object.hasOwn(fixed,test.name)){assert.equal(after.value,fixed[test.name][0],'Independent fixed ASCII control');assert.equal(after.start,fixed[test.name][1]);}
 if(test.name==='middle')assert(after.value.endsWith('rd'),'Untouched source suffix');
 return {name:test.name,sourceText:test.text,navigation:test.keys,before,after,events,expected:after.value,kind:'ordinary-native-field-reference',capturedAt:new Date().toISOString()};
}
export function seal(rows,identity){
 assert.equal(rows.length,names.length);assert.deepEqual([...rows.map(x=>x.name)].sort(),[...names].sort());
 assert.equal(identity.referenceRoute,'ordinary-native-textarea');assert.equal(identity.preflightAlreadyObserved,true);assert.equal(identity.engineWordDeleteObserved,false,'References must precede product word-delete results; necessary type/save preflight is already observed');
 for(const row of rows){
  assert.equal(row.kind,'ordinary-native-field-reference');assert(Object.hasOwn(row,'expected')&&typeof row.expected==='string');
  qualify({name:row.name,text:row.sourceText,keys:row.navigation},row.before,row.after,row.events);
  assert.equal(row.expected,row.after.value,'Expectation is exactly the ordinary native-field observation');
 }
 const value={schemaVersion:1,identity,sealedAt:new Date().toISOString(),references:rows};
 const bytes=Buffer.from(JSON.stringify(value,null,2)+'\n');return {bytes,sha256:digest(bytes)};
}
export function expectedFromSeal(bytes,sha256,name,sourceText,navigation){
 assert.equal(digest(bytes),sha256,'Reference seal must remain immutable');
 const value=JSON.parse(bytes);assert.equal(value.references.length,names.length);
 assert.equal(value.identity.referenceRoute,'ordinary-native-textarea');assert.equal(value.identity.preflightAlreadyObserved,true);assert.equal(value.identity.engineWordDeleteObserved,false);
 assert.deepEqual([...value.references.map(x=>x.name)].sort(),[...names].sort());
 const rows=value.references.filter(x=>x.name===name);assert.equal(rows.length,1,'Missing or duplicate reference');
 const row=rows[0];assert.equal(row.sourceText,sourceText);assert.deepEqual(row.navigation,navigation);
 assert.equal(row.kind,'ordinary-native-field-reference');assert(Object.hasOwn(row,'expected')&&typeof row.expected==='string');
 return row.expected; // Empty string is valid; never use truthiness or fallback.
}
