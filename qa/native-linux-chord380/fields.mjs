/** One ordinary native input action; subsequent verification is passive only. */
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {readinessProbe,UI_SOURCE} from './readiness.mjs';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const selectionSourceBytes=readFileSync(new URL('./committed-selection-source.json',import.meta.url));
assert.equal(createHash('sha256').update(selectionSourceBytes).digest('hex'),'6051e01f45bebc235ef0a7661a8fc8f913e24391e6a75333d60cac253ce45ee2','Exact committed-selection source evidence');
const selectionSource=JSON.parse(selectionSourceBytes);assert.equal(selectionSource.commit,UI_SOURCE.commit);assert(selectionSource.inputDraftNeverUsedAsSelection&&selectionSource.fixtureHasMergedCells===false);
export const selectors={namebox:'.rekenblad-naamvak',formula:'[data-testid="xlsx-formula-input"]'};
// Read the source-defined selection mirror only; never focus/click its hidden nodes.
export const committedSelectionProbe=`
const own=document.getElementById(base.pane?.id??''),shown=n=>{if(!n?.isConnected||!n.getClientRects().length)return false;for(let p=n;p;p=p.parentElement){const s=getComputedStyle(p);if(s.display==='none'||s.visibility!=='visible'||Number(s.opacity)<=0)return false;}return true;},hosts=own?[...own.querySelectorAll('.office-rekenblad-host')].filter(shown):[],host=hosts.length===1?hosts[0]:null,grids=host?[...host.querySelectorAll('[data-testid="xlsx-scroll"]')].filter(shown):[],grid=grids.length===1?grids[0]:null,sheets=host?[...host.querySelectorAll('[data-oos-blad][aria-selected="true"]')].filter(shown):[],selected=grid?[...grid.querySelectorAll('[data-oos-rastercel][aria-selected="true"]')]:[],cell=selected.length===1?selected[0]:null,row=cell?.parentElement,group=row?.parentElement,wrapper=group?.parentElement,col=cell?.getAttribute('aria-colindextext'),rowText=cell?.getAttribute('aria-rowindextext'),column=/^[A-Z]+$/.test(col??'')?[...col].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0):null,logicalRow=/^[1-9]\\d*$/.test(rowText??'')?Number(rowText):null,groupId=group?.id??'',prefix=groupId.endsWith('-rijen')?groupId.slice(0,-6):null,sheet=sheets.length===1?sheets[0].getAttribute('data-oos-blad'):null,rect=cell?.getBoundingClientRect();
const qualified=!!own&&hosts.length===1&&grids.length===1&&grid.getAttribute('role')==='grid'&&grid.closest('.office-tabpaneel')===own&&sheets.length===1&&sheet==='0'&&selected.length===1&&cell.tagName==='SPAN'&&cell.getAttribute('role')==='gridcell'&&cell.tabIndex===-1&&cell.isConnected&&cell.closest('[data-testid="xlsx-scroll"]')===grid&&row?.getAttribute('role')==='row'&&group?.getAttribute('role')==='rowgroup'&&wrapper?.parentElement===grid&&getComputedStyle(wrapper).position==='sticky'&&Number.isSafeInteger(column)&&column>0&&Number.isSafeInteger(logicalRow)&&logicalRow>0&&!!prefix&&cell.id===prefix+'-b0-r'+(logicalRow-1)+'-k'+(column-1)&&cell.getAttribute('aria-colindex')===String(column+1)&&row.getAttribute('aria-rowindex')===String(logicalRow+1)&&rect.width>0&&rect.height>0;
const committedSelection={qualified:!!qualified,address:qualified?col+rowText:null,focused:!!qualified&&document.activeElement===cell,hostCount:hosts.length,gridCount:grids.length,selectedCount:selected.length,sheetCount:sheets.length,sheet,cell:cell?{id:cell.id,tag:cell.tagName,role:cell.getAttribute('role'),column:col,row:rowText,selected:cell.getAttribute('aria-selected'),connected:cell.isConnected,groupId}:null};`;
export const fieldProbe=`
const base=(function(){${readinessProbe}}).call(null,arguments[0]),selector=arguments[1],expectedNode=arguments[2],e=document.querySelector(selector),r=e?.getBoundingClientRect(),point=r?{x:Math.floor(r.x+r.width/2),y:Math.floor(r.y+r.height/2)}:null;
${committedSelectionProbe}
const describe=n=>{const s=getComputedStyle(n),b=n.getBoundingClientRect();return {tag:n.tagName,role:n.getAttribute('role'),testid:n.getAttribute('data-testid'),className:typeof n.className==='string'?n.className.slice(0,100):null,pointerEvents:s.pointerEvents,ownPane:n.closest('.office-tabpaneel')?.id??null,rect:{x:b.x,y:b.y,width:b.width,height:b.height}};};
return {...base,nodeMatches:!!e&&e===expectedNode,activeIsTarget:!!e&&document.activeElement===expectedNode,point,pointHitsTarget:!!point&&document.elementFromPoint(point.x,point.y)===expectedNode,hitstack:point?document.elementsFromPoint(point.x,point.y).slice(0,8).map(describe):[],nameboxDraft:document.querySelector('.rekenblad-naamvak')?.value??null,committedSelection,formulaValue:document.querySelector('[data-testid="xlsx-formula-input"]')?.value??null,traceBoundMatches:window.__chord380FieldTrace?.target===expectedNode,events:window.__chord380FieldTrace?.events??[]};`;
export const committedAt=(s,address)=>s.committedSelection?.qualified&&s.committedSelection.address===address&&s.committedSelection.focused&&!s.activeIsTarget;
export const recordFieldPointer=`
const target=arguments[0];if(!target?.isConnected)throw Error('Detached input before pointer observation');
if(!window.__chord380FieldTrace){const state={target:null,events:[]};window.__chord380FieldTrace=state;for(const type of ['pointerdown','mousedown','pointerup','mouseup','click'])window.addEventListener(type,e=>{if(state.events.length<12)state.events.push({type:e.type,trusted:e.isTrusted,button:e.button,x:e.clientX,y:e.clientY,sameTarget:e.target===state.target,tag:e.target?.tagName,testid:e.target?.getAttribute?.('data-testid')??null});},true);}
window.__chord380FieldTrace.target=target;window.__chord380FieldTrace.events=[];return true;`;
const usable=f=>f?.count===1&&f.visibleCount===1&&f.firstIsOnly&&f.tag==='INPUT'&&f.connected&&f.visible&&!f.disabled&&!f.readOnly&&f.tabIndex>=0&&!f.inert&&f.ownPane&&f.topmost;
export function qualifyInputContext(s,baseline){assert.deepEqual({session:s.binding?.session,pid:s.binding?.pid,source:s.binding?.source},baseline.binding,'Current actual owned PID/session/source');
 const locked=baseline.last.snapshot;
 for(const key of ['url','native','readyState','documentContext','tab','pane'])assert.deepEqual(s[key],locked[key],'Locked document/context '+key);
 assert(s.native&&s.documentHasFocus&&s.fatalOwnEditorCount===0&&s.tabCount===1,'Actual own focused native document');
 assert(usable(s.namebox)&&usable(s.formula),'Both exact global-first own inputs must be usable');
}
export function qualifyField(s,baseline,kind,{after=false,before}={}){
 assert(kind in selectors);qualifyInputContext(s,baseline);
 assert(s.nodeMatches&&s.pointHitsTarget&&s.hitstack.length>0&&s.hitstack[0].tag==='INPUT','Actual intended input is topmost, no bypass');
 assert(Number.isSafeInteger(s.point?.x)&&Number.isSafeInteger(s.point?.y)&&s.point.x>=0&&s.point.y>=0);
 if(before){assert.deepEqual(s[kind].rect,before[kind].rect,'Stable actual input bounds');assert.deepEqual(s.point,before.point);assert.deepEqual(s.binding,before.binding);}
 if(after){
  assert(s.activeIsTarget&&s.traceBoundMatches,'Actual same input focus/trace target after native pointer');
  const events=s.events.filter(e=>['mousedown','mouseup','click'].includes(e.type));assert.deepEqual(events.map(e=>e.type),['mousedown','mouseup','click'],'Exactly one physical mouse sequence');
  for(const e of s.events){assert(e.trusted&&e.sameTarget&&e.tag==='INPUT'&&e.button===0&&e.x===s.point.x&&e.y===s.point.y,'Trusted intended target/coordinates only');if(kind==='formula')assert.equal(e.testid,'xlsx-formula-input');}
 }
 return s.point;
}
export function createFields({ui,report,now=Date.now,pause=(ms,signal)=>delay(ms,undefined,{signal})}){
 const baseline=()=>{const r=report.steps.findLast(v=>v.uiReadiness)?.uiReadiness;assert.equal(r?.status,'complete-two-stable-observations');return r;};
 const live=clock=>{assert(Number.isFinite(clock.deadline)&&now()<clock.deadline,'Original field deadline exhausted');if(clock.signal.aborted)throw clock.signal.reason||Error('Work aborted');};
 async function snapshot(kind,ref,clock){
  live(clock);const binding=await ui.fieldBinding(clock.deadline);live(clock);
  const s={...await ui.evaluate(fieldProbe,[binding.fileName,selectors[kind],ref],clock.deadline),binding};live(clock);return s;
 }
 async function observed(kind,ref,clock){const s=await snapshot(kind,ref,clock);ui.record({fieldObservation:{kind,boundReference:ref!==null,deadline:clock.deadline,snapshot:s}});return s;}
 async function focus(kind,clock){
  live(clock);let ref;
  try{
   const unbound=await observed(kind,null,clock);qualifyInputContext(unbound,baseline());
   ref=await ui.fieldElement(selectors[kind],clock.deadline);live(clock);
   const first=await observed(kind,ref,clock);qualifyField(first,baseline(),kind);const firstAt=now();
   await pause(Math.min(150,clock.deadline-now()),clock.signal);live(clock);
   const before=await observed(kind,ref,clock);qualifyField(before,baseline(),kind,{before:first});
   assert(now()-firstAt>=150,'Two stable field observations at least150ms apart');
   await ui.evaluate(recordFieldPointer,[ref],clock.deadline);live(clock);
   await ui.clickPoint(before.point,clock.deadline);live(clock); // exactly ONE physical action
   const after=await observed(kind,ref,clock);qualifyField(after,baseline(),kind,{after:true,before});return ref;
  }catch(error){ui.record({fieldInputFailure:{kind,error:String(error),originalStack:error.stack??null,deadline:clock.deadline}});try{await observed(kind,ref??null,{...clock,deadline:Math.min(clock.deadline,now()+1500)});}catch(diagnostic){ui.record({fieldFailureObservationUnavailable:String(diagnostic)});}throw error;}
 }
 async function poll(kind,ref,clock,predicate,label){
  const receipt={label,deadline:clock.deadline,first:null,last:null,changes:[],suppressed:0};let signature;
  try{
   while(true){
    const s=await snapshot(kind,ref,clock);const entry={at:now(),snapshot:s};receipt.first??=entry;receipt.last=entry;qualifyField(s,baseline(),kind);
    const next=JSON.stringify(s);if(signature!==next){if(receipt.changes.length<12)receipt.changes.push(entry);else receipt.suppressed++;signature=next;}
    if(predicate(s)){receipt.status='read-only-verified';return s;}
    live(clock);await pause(Math.min(150,clock.deadline-now()),clock.signal);
   }
  }catch(error){receipt.status='failed';receipt.error=String(error);throw error;}
  finally{ui.record({fieldReadback:receipt});}
 }
 async function input(kind,ref,label,clock,action){live(clock);try{const current=await observed(kind,ref,clock);qualifyField(current,baseline(),kind);assert(current.activeIsTarget&&current.traceBoundMatches,'Same intended focused input before every key action');await action();live(clock);}catch(error){ui.record({fieldInputFailure:{label,error:String(error),originalStack:error.stack??null,deadline:clock.deadline}});try{await observed(kind,ref,{...clock,deadline:Math.min(clock.deadline,now()+1500)});}catch(diagnostic){ui.record({fieldFailureObservationUnavailable:String(diagnostic)});}throw error;}}
 async function navigate(address,clock=ui.fieldClock(45000)){
  assert(/^[A-Z]+[1-9]\d*$/.test(address));live(clock);const ref=await focus('namebox',clock);
  await input('namebox',ref,'namebox CtrlA',clock,()=>ui.press('a',ui.K.CTRL,clock.deadline));await input('namebox',ref,'namebox address',clock,()=>ui.type(address,clock.deadline));await input('namebox',ref,'namebox Enter',clock,()=>ui.press('\uE007',undefined,clock.deadline));
  const read=await poll('namebox',ref,clock,s=>committedAt(s,address),'committed selected cell '+address);
  return {value:read.formulaValue,ref};
 }
 async function edit(address,value){
  await navigate(address);const inputClock=ui.fieldClock();const formulaRef=await focus('formula',inputClock);
  const f=await ui.probe('edit-'+address+'-before-type');assert(f.documentHasFocus&&f.active?.testid==='xlsx-formula-input'&&f.active.connected&&!f.active.readOnly);
  await input('formula',formulaRef,'formula CtrlA',inputClock,()=>ui.press('a',ui.K.CTRL,inputClock.deadline));await input('formula',formulaRef,'formula text',inputClock,()=>ui.type(value,inputClock.deadline));await input('formula',formulaRef,'formula Enter',inputClock,()=>ui.press('\uE007',undefined,inputClock.deadline));
  const verificationClock=ui.fieldClock(10000); // exactly the old ONE postcommit window
  const {ref}=await navigate(address,verificationClock);
  await poll('namebox',ref,verificationClock,s=>committedAt(s,address)&&s.formulaValue===value,'committed formula '+address);
 }
 return {navigate:async address=>(await navigate(address)).value,edit};
}
