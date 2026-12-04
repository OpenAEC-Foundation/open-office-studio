/** Pure real-route contract checks. Never starts an app or native session. */
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {qualifyPointer,pointerActions,pointerProbe,recordPointer} from './pointer.mjs';
const before={address:'H1',nameBox:'H1',documentHasFocus:true,gridConnected:true,gridRole:'grid',mirror:{id:'real-grid-b0-r0-k7',connected:true,selected:'true',bounds:{x:500,y:200,width:80,height:20},opacity:'0',pointerEvents:'none'},point:{x:540,y:210},viewport:{width:1440,height:950},hit:{tag:'CANVAS',isMirror:false,directGridCanvas:true,visible:true,bounds:{x:35,y:200,width:1380,height:700}},focus:{gridOrIntendedCell:false,tag:'INPUT',id:''},events:[]};
const after=()=>({...structuredClone(before),focus:{gridOrIntendedCell:true,tag:'SPAN',id:before.mirror.id},events:['mousedown','mouseup','click'].map(type=>({type,trusted:true,button:0,x:540,y:210,target:'CANVAS',inGrid:true}))});
assert.deepEqual(qualifyPointer(before,'H1'),before.point,'Hidden mirror supplies coordinates only; topmost actual canvas receives pointer');
assert.deepEqual(qualifyPointer(after(),'H1',{afterClick:true}),before.point);
const mutate=(base,change)=>{const copy=structuredClone(base);change(copy);return copy;};
const invalidBefore={
 wrongAddress:p=>p.address='A1',wrongSelectedCell:p=>p.nameBox='I1',unselected:p=>p.mirror.selected='false',disconnected:p=>p.gridConnected=false,
 noDocumentFocus:p=>p.documentHasFocus=false,nonGrid:p=>p.gridRole='group',missingIdentity:p=>p.mirror.id='',emptyCellRect:p=>p.mirror.bounds.width=0,
 intercepted:p=>p.hit.tag='BUTTON',hiddenMirrorTarget:p=>{p.hit.tag='SPAN';p.hit.isMirror=true;},foreignCanvas:p=>p.hit.directGridCanvas=false,
 hiddenCanvas:p=>p.hit.visible=false,outsideViewport:p=>p.point.x=1500,outsideCell:p=>p.point.x=400,outsideCanvas:p=>p.hit.bounds.x=600,nonInteger:p=>p.point.x=540.5,
};
for(const [name,change]of Object.entries(invalidBefore))assert.throws(()=>qualifyPointer(mutate(before,change),'H1'),undefined,name);
const invalidAfter={
 wrongFocus:p=>p.focus.gridOrIntendedCell=false,noPointerDelivery:p=>p.events=[],untrusted:p=>p.events[0].trusted=false,
 wrongPointerTarget:p=>p.events[0].target='SPAN',otherGrid:p=>p.events[1].inGrid=false,wrongCoordinates:p=>p.events[2].x=545,
 wrongButton:p=>p.events[0].button=2,reordered:p=>p.events.reverse(),
};
for(const [name,change]of Object.entries(invalidAfter))assert.throws(()=>qualifyPointer(mutate(after(),change),'H1',{afterClick:true}),undefined,name);
const a=pointerActions(before.point).actions[0];assert.equal(a.type,'pointer');assert.equal(a.parameters.pointerType,'mouse');assert.deepEqual(a.actions,[{type:'pointerMove',duration:0,origin:'viewport',x:540,y:210},{type:'pointerDown',button:0},{type:'pointerUp',button:0}]);
for(const point of [{x:-1,y:0},{x:0.1,y:0},{x:Infinity,y:0}])assert.throws(()=>pointerActions(point));

// Execute the actual gridFocus function: rejected pre-hit evidence cannot send input.
const native=await readFile(new URL('./native.mjs',import.meta.url),'utf8');
const source=native.slice(native.indexOf("async function gridFocus(address='A1'){"),native.indexOf('\nasync function visibleValues('));
assert(!source.includes('ui.click(')&&!source.includes('.focus('));
async function run(pre=before,post=after()){
 const calls=[],ui={evaluate:async script=>script===recordPointer?null:structuredClone(calls.some(v=>v.type==='pointer')?post:pre),record:()=>{},clickPoint:async p=>calls.push({type:'pointer',point:p}),wait:async fn=>fn(),probe:async()=>calls.push({type:'probe'})};
 const context=vm.createContext({assert,ui,cell:async address=>calls.push({type:'native-namebox',address}),qualifyPointer,recordPointer,pointerProbe});
 const promise=vm.runInContext(source+";gridFocus('H1')",context);
 return {calls,error:await promise.then(()=>null,e=>e)};
}
const good=await run();assert.equal(good.error,null);assert.deepEqual(good.calls.map(c=>c.type),['native-namebox','pointer','probe']);
for(const [name,change]of Object.entries(invalidBefore)){
 const bad=await run(mutate(before,change));assert(bad.error,name);assert(!bad.calls.some(c=>c.type==='pointer'),name+' must reject before any canvas input');
}
for(const [name,change]of Object.entries(invalidAfter)){
 const bad=await run(before,mutate(after(),change));assert(bad.error,name);assert(!bad.calls.some(c=>c.type==='probe'),name+' cannot authorize shortcut input');
}
console.log(JSON.stringify({status:'PASS offline visible-canvas pointer contract',preInputNegatives:Object.keys(invalidBefore).length,postInputNegatives:Object.keys(invalidAfter).length,actualGridFocusFunction:true,nativeExecuted:false}));
