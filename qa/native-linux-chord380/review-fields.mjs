/** Actual field probe/operator, source-derived fake DOM/input transport. No app. */
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {UI_SOURCE,readinessProbe} from './readiness.mjs';
import {createFields,fieldProbe,recordFieldPointer,selectors} from './fields.mjs';
const expected={session:'owned-session',pid:123,source:{commit:UI_SOURCE.commit,tree:UI_SOURCE.tree,version:UI_SOURCE.version,payloadSha256:'d'.repeat(64)}};
const filename='Linux chord380 preflight.xlsx';
const fixtureSource=readFileSync(new URL('./review-readiness.mjs',import.meta.url),'utf8');
const fixtureBody=fixtureSource.slice(fixtureSource.indexOf('class Node {'),fixtureSource.indexOf('\nfunction harness('));
function fixture(options={}){
 const env=vm.createContext({vm,expected,filename,readinessProbe,structuredClone});const d=vm.runInContext(fixtureBody+';fixture()',env),Node=vm.runInContext('Node',env);
 const listeners={};d.context.window.addEventListener=(type,fn)=>(listeners[type]??=[]).push(fn);
 d.document.elementsFromPoint=(x,y)=>[d.document.elementFromPoint(x,y),d.pane,d.body,d.root];
 d.name.value='A1';d.formula.value='';
 const host=d.pane.append(new Node('div',{class:'office-rekenblad-host'})),grid=host.append(new Node('div',{'data-testid':'xlsx-scroll',role:'grid'})),wrapper=grid.append(new Node('div'));wrapper.style.position='sticky';
 const group=wrapper.append(new Node('div',{id:'model-rijen',role:'rowgroup'})),row=group.append(new Node('div',{role:'row','aria-rowindex':'2'}));
 const span=row.append(new Node('span',{id:'model-b0-r0-k0',role:'gridcell','data-oos-rastercel':'true','aria-colindextext':'A','aria-rowindextext':'1','aria-colindex':'2','aria-selected':'true'}));span.tabIndex=-1;span.style.opacity='0';span.style.pointerEvents='none';
 const sheet=host.append(new Node('button',{'data-oos-blad':'0','aria-selected':'true',role:'tab'}));
 Object.assign(d,{host,grid,wrapper,group,row,span,sheet});
 const initial=JSON.parse(JSON.stringify(d.read()));const baseline={status:'complete-two-stable-observations',binding:structuredClone(expected),last:{snapshot:initial}};
 const report={steps:[{uiReadiness:baseline}]};const abort=new AbortController();let clock=1000,selected='A1',inputCalls=0,probes=0,postStart,postReads=0,pendingAddress,pendingPolls=0;
 const store=new Map(),events=[],deadlines=[],clocks=[];
 const commit=address=>{selected=address;d.name.value=selected;d.formula.value=store.get(selected)??'';const m=/^([A-Z]+)([1-9]\d*)$/.exec(address),col=[...m[1]].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0);span.attrs={...span.attrs,id:'model-b0-r'+(Number(m[2])-1)+'-k'+(col-1),'aria-colindextext':m[1],'aria-rowindextext':m[2],'aria-colindex':String(col+1)};row.attrs['aria-rowindex']=String(Number(m[2])+1);d.document.activeElement=span;};
 const runScript=(script,args)=>JSON.parse(JSON.stringify(vm.runInNewContext('(function(){'+script+'}).apply(null,__args)',{...d.context,__args:args})));
 const transport=(kind,detail,end)=>{assert(clock<Math.min(end,options.globalEnd??100000));events.push({kind,detail,end});inputCalls++;if(options.failAt===inputCalls)throw Error('PARTIAL_OR_UNKNOWN_INPUT_'+inputCalls);};
 const ui={
  K:{CTRL:'CTRL'},record:v=>report.steps.push(v),
  fieldClock:ms=>{const value={deadline:Math.min(options.globalEnd??100000,ms===undefined?Infinity:clock+ms),signal:abort.signal};clocks.push({ms,deadline:value.deadline});if(ms===10000)postStart=clock;return value;},
  fieldBinding:async end=>{deadlines.push(end);if(options.bindingError)throw Error('OWNED_BINDING_FAILURE');const binding={...structuredClone(expected),process:{session:expected.session,pid:123,startTicks:'100',launcherStarted:10},fileName:filename};if(options.bindingMutate)options.bindingMutate(binding);return binding;},
  fieldElement:async selector=>options.wrongRef?d.body:selector===selectors.namebox?d.name:d.formula,
  evaluate:async(script,args,end)=>{
   deadlines.push(end);assert(clock<end);
   if(script===fieldProbe){probes++;if(pendingAddress&&options.commitAfterPolls&&++pendingPolls>=options.commitAfterPolls){commit(pendingAddress);pendingAddress=undefined;}if(options.driverError)throw Error('W3C_DRIVER_FAILURE');if(options.beforeProbe)options.beforeProbe({d,Node,probes});
    if(postStart!==undefined){postReads++;if(options.slowPost)clock+=options.slowPost;if(options.delayedValue&&postReads<20)d.formula.value='';else d.formula.value=store.get(selected)??'';}
   }
   return runScript(script,args);
  },
  clickPoint:async(point,end)=>{
   transport('pointer',point,end);if(options.overlayRace){d.document.elementFromPoint=()=>d.body;d.document.elementsFromPoint=()=>[d.body];}
   const target=d.document.elementFromPoint(point.x,point.y);d.document.activeElement=options.wrongFocus?d.body:target;
   for(const type of ['pointerdown','mousedown','pointerup','mouseup','click'])for(const fn of listeners[type]??[])fn({type,isTrusted:!options.untrusted,button:0,clientX:options.wrongCoords?point.x+1:point.x,clientY:point.y,target});
  },
  press:async(key,modifier,end)=>{
   transport('press',{key,modifier},end);
   if(key==='a')d.document.activeElement.value='';
   if(key==='\uE007'){
    if(d.document.activeElement===d.name){if(options.deferNameEnter)pendingAddress=d.name.value.toUpperCase();else commit(d.name.value.toUpperCase());}
    else if(d.document.activeElement===d.formula){store.set(selected,d.formula.value);commit('H2');}
    if(!options.deferNameEnter)d.document.activeElement=span;
   }
   if(options.loseFocusAfter===inputCalls)d.document.activeElement=d.body;
   if(options.contextLossAfter===inputCalls)d.context.location.pathname='/changed-after-input';
  },
  type:async(text,end)=>{transport('type',text,end);d.document.activeElement.value+=text;if(options.loseFocusAfter===inputCalls)d.document.activeElement=d.body;},
  probe:async()=>({documentHasFocus:d.document.hasFocus(),active:{testid:d.document.activeElement.getAttribute('data-testid'),connected:d.document.activeElement.isConnected,readOnly:d.document.activeElement.readOnly}}),
 };
 const fields=createFields({ui,report,now:()=>clock,pause:async ms=>{clock+=ms;if(options.abortOnPause)abort.abort(Error('WORK STOP'));}});
 if(options.mutate)options.mutate(d,Node);
 return {fields,d,report,events,deadlines,clocks,get actualSelected(){return selected;},get probes(){return probes;},get clock(){return clock;},get postStart(){return postStart;}};
}
const nav=fixture();assert.equal(await nav.fields.navigate('H1'),'');assert.equal(nav.events.filter(e=>e.kind==='pointer').length,1);assert.equal(nav.events.length,4);
const edit=fixture({delayedValue:true});await edit.fields.edit('H1','QA380_PREFLIGHT');assert.equal(edit.events.filter(e=>e.kind==='pointer').length,3);assert.equal(edit.events.filter(e=>e.kind==='type').length,3);assert.equal(edit.events.length,12);const readback=edit.report.steps.findLast(s=>s.fieldReadback)?.fieldReadback;assert.equal(readback.first.snapshot.formulaValue,'');assert.equal(readback.last.snapshot.formulaValue,'QA380_PREFLIGHT');assert.deepEqual(edit.clocks.map(c=>c.ms),[45000,undefined,10000]);assert(edit.deadlines.slice(edit.deadlines.indexOf(edit.postStart+10000)).every(d=>d===edit.postStart+10000));
const mutations={
 hidden:d=>d.name.style.display='none',readonly:d=>d.name.readOnly=true,disabled:d=>d.name.disabled=true,inert:d=>d.pane.attrs.inert='',notFocusable:d=>d.name.tabIndex=-1,zero:d=>d.name.box.width=0,offscreen:d=>d.name.box.x=-1000,
 duplicate:(d,N)=>d.pane.append(new N('input',{class:'rekenblad-naamvak'})),hiddenFirst:(d,N)=>{d.name.style.display='none';d.pane.append(new N('input',{class:'rekenblad-naamvak'}));},
 occluded:d=>d.document.elementFromPoint=()=>d.body,wrongPane:d=>{d.pane.children=d.pane.children.filter(n=>n!==d.name);d.body.append(d.name);},wrongTag:d=>d.name.tagName='SPAN',
 wrongFile:d=>d.tab.children[0].textContent='other.xlsx',wrongTab:d=>d.tab.attrs['data-soort']='docx',noFocus:d=>d.document.hasFocus=()=>false,nativeLost:d=>delete d.context.window.__TAURI_INTERNALS__,changedURL:d=>d.context.location.pathname='/changed',changedDocument:d=>d.context.performance.timeOrigin++,
};
for(const [name,mutate]of Object.entries(mutations)){const f=fixture({mutate});await assert.rejects(f.fields.navigate('H1'),undefined,name);assert.equal(f.events.length,0,name+' cannot send input');}
for(const [name,opts]of Object.entries({wrongRef:{wrongRef:true},binding:{bindingError:true},driver:{driverError:true},abort:{abortOnPause:true},layoutShift:{beforeProbe:({d,probes})=>{if(probes===3)d.name.box.x++;}},replacement:{beforeProbe:({d,Node,probes})=>{if(probes===3){d.pane.children=d.pane.children.filter(n=>n!==d.name);d.name.parentElement=null;d.pane.append(new Node('input',{class:'rekenblad-naamvak'}));}}}})){
 const f=fixture(opts);await assert.rejects(f.fields.navigate('H1'),undefined,name);assert.equal(f.events.length,0,name);
}
for(const opts of [{untrusted:true},{wrongFocus:true},{wrongCoords:true},{overlayRace:true}]){const f=fixture(opts);await assert.rejects(f.fields.navigate('H1'));assert.equal(f.events.length,1);assert.equal(f.events[0].kind,'pointer','No keys after unknown/incorrect delivery');}
for(let failAt=1;failAt<=12;failAt++){const f=fixture({failAt});await assert.rejects(f.fields.edit('H1','QA380_PREFLIGHT'),/PARTIAL_OR_UNKNOWN_INPUT/);assert.equal(f.events.length,failAt,'No input after failure '+failAt);}
for(const after of [2,3,6,7]){const f=fixture({loseFocusAfter:after});await assert.rejects(f.fields.edit('H1','QA380_PREFLIGHT'),/focused input/);assert.equal(f.events.length,after);}
const changedAfter=fixture({contextLossAfter:2});await assert.rejects(changedAfter.fields.navigate('H1'),/context/);assert.equal(changedAfter.events.length,2);
const slow=fixture({slowPost:6000});await assert.rejects(slow.fields.edit('H1','QA380_PREFLIGHT'),/deadline/);assert.equal(slow.events.filter(e=>e.kind==='pointer').length,2,'Postcommit timeout cannot deliver navigation pointer');assert.deepEqual(slow.clocks.map(v=>v.ms),[45000,undefined,10000]);
for(const [name,bindingMutate]of Object.entries({pid:b=>b.pid++,session:b=>b.session='other',source:b=>b.source.commit='0'.repeat(40),payload:b=>b.source.payloadSha256='0'.repeat(64)})){const f=fixture({bindingMutate});await assert.rejects(f.fields.navigate('H1'),undefined,name);assert.equal(f.events.length,0);}
const clipped=fixture({globalEnd:1100});await assert.rejects(clipped.fields.navigate('H1'),/deadline/);assert(clipped.deadlines.every(d=>d===1100));assert.equal(clipped.events.length,0);
console.log(JSON.stringify({status:'PASS_ACTUAL_FIELDS_AND_PASSIVE_PROBE_OFFLINE',sourceDomNegatives:Object.keys(mutations).length,beforeInputNegatives:10,deliveryNegatives:4,partialInputTerminalAtEveryAction:12,focusOrContextLossBetweenKeys:5,readOnlyPollsNeverRepeatInput:true,shared10sAndTransportDeadlines:true,abortAndGlobalClipping:true,nativeExecuted:false}));

export {fixture};
