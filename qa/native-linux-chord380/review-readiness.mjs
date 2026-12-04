/** Actual passive probe + actual wait function, against source-shaped pure DOM.
 * No native app/browser/driver, focus operation, setter, host or allocation. */
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {UI_SOURCE,readinessProbe,awaitCompleteUI} from './readiness.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const sources={};for(const pin of UI_SOURCE.inputs){const b=execFileSync('git',['show',UI_SOURCE.commit+':'+pin.path]);assert.equal(b.length,pin.bytes);assert.equal(sha(b),pin.sha256);sources[pin.path]=b.toString();}
assert.equal(execFileSync('git',['rev-parse',UI_SOURCE.commit+'^{tree}'],{encoding:'utf8'}).trim(),UI_SOURCE.tree);
// Exact pinned source anchors: Namebox depends on API, FormulaBar does not;
// both are siblings of Ribbon (only Ribbon portals), within their own editor pane.
assert(sources['src/lint/rekenblad-formulebalk.tsx'].includes('{api && <Naamvak api={api} laag={laag} />}'));
assert(sources['src/lint/rekenblad-formulebalk.tsx'].includes('<EditorToolbar.FormulaBar />'));
for(const anchor of ['role="tabpanel"','aria-labelledby={tabId(tabblad.id)}','className={"office-tabpaneel " + klasse}','hidden={!zichtbaar}','inert={!zichtbaar || editorInactief}'])assert(sources['src/OfficeStudio.tsx'].includes(anchor));
for(const anchor of ['id={tabId(tabblad.id)}','aria-controls={paneelId(tabblad.id)}','aria-selected={geselecteerd}','data-soort={','<span className="office-tabnaam">{naam}</span>'])assert(sources['src/TabBalk.tsx'].includes(anchor));
assert(!/\.focus\(|\.click\(|\.value\s*=|__TAURI_INTERNALS__\.invoke\(/.test(readinessProbe),'Passive actual probe cannot perform focus/input/IPC');
const expected={session:'owned-session',pid:123,source:{commit:UI_SOURCE.commit,tree:UI_SOURCE.tree,version:UI_SOURCE.version,payloadSha256:'d'.repeat(64)}};
const filename='Linux chord380 preflight.xlsx';
class Node {
 constructor(tag,attrs={}){this.tagName=tag.toUpperCase();this.attrs=attrs;this.children=[];this.parentElement=null;this.style={display:'block',visibility:'visible',opacity:'1'};this.box={x:10,y:10,width:100,height:20};this.disabled=false;this.readOnly=false;this.tabIndex=0;this.textContent='';}
 append(n){n.parentElement=this;this.children.push(n);return n;}
 get id(){return this.attrs.id||'';}
 get isConnected(){let n=this;while(n.parentElement)n=n.parentElement;return n.tagName==='HTML';}
 getAttribute(k){return this.attrs[k]??null;}
 hasAttribute(k){return k in this.attrs;}
 matches(s){if(s===':disabled')return this.disabled;const cls=/^\.([\w-]+)/.exec(s);if(cls&&!(this.attrs.class||'').split(' ').includes(cls[1]))return false;const attrs=[...s.matchAll(/\[([^=\]]+)(?:="([^"]*)")?\]/g)];return !!(cls||attrs.length)&&attrs.every(([,k,v])=>k in this.attrs&&(v===undefined||this.attrs[k]===v));}
 querySelectorAll(s){return this.children.flatMap(n=>[...(n.matches(s)?[n]:[]),...n.querySelectorAll(s)]);}
 closest(s){for(let n=this;n;n=n.parentElement)if(n.matches(s))return n;return null;}
 getClientRects(){return this.isConnected&&this.style.display!=='none'?[this.box]:[];}
 getBoundingClientRect(){return this.box;}
}
function fixture(){
 const root=new Node('html'),body=root.append(new Node('body'));
 const tab=body.append(new Node('div',{id:'tab-1',class:'office-tab',role:'tab','aria-selected':'true','aria-controls':'pane-1','data-soort':'xlsx'}));tab.append(new Node('span',{class:'office-tabnaam'})).textContent=filename;
 const pane=body.append(new Node('div',{id:'pane-1',class:'office-tabpaneel',role:'tabpanel','aria-labelledby':'tab-1'}));
 const name=pane.append(new Node('input',{class:'rekenblad-naamvak'}));name.box={x:10,y:50,width:100,height:20};
 const formula=pane.append(new Node('input',{'data-testid':'xlsx-formula-input'}));formula.box={x:120,y:50,width:400,height:20};
 const document={querySelectorAll:s=>root.querySelectorAll(s),querySelector:s=>root.querySelectorAll(s)[0]??null,getElementById:id=>{const walk=n=>n.id===id?n:n.children.map(walk).find(Boolean);return walk(root)??null;},readyState:'complete',documentElement:root,hasFocus:()=>true,activeElement:body,elementFromPoint:(x,y)=>[name,formula].find(e=>{const r=e.box;return x>=r.x&&y>=r.y&&x<r.x+r.width&&y<r.y+r.height;})??body};
 const context={document,getComputedStyle:e=>e.style,innerWidth:1000,innerHeight:800,location:{protocol:'tauri:',host:'localhost',pathname:'/index.html',search:'?PRIVATE',hash:'#PRIVATE'},performance:{timeOrigin:1000000},window:{__TAURI_INTERNALS__:{invoke(){throw Error('Forbidden IPC');}}}};
 const d={root,body,tab,pane,name,formula,document,context};
 d.read=()=>({...JSON.parse(JSON.stringify(vm.runInNewContext('(function(){'+readinessProbe+'}).call(null,'+JSON.stringify(filename)+')',context))),binding:structuredClone(expected)});
 return d;
}
function harness(read,{duration=1000,abortAt=Infinity,readTime=0}={}){
 let clock=1000,reads=0;const receipts=[],pauses=[],controller=new AbortController();
 const run=()=>awaitCompleteUI({read:async()=>{reads++;const v=await read(reads);clock+=readTime;return v;},expected,deadline:1000+duration,signal:controller.signal,now:()=>clock,pause:async ms=>{pauses.push(ms);clock+=ms;if(clock>=abortAt)controller.abort(Error('WORK STOP'));},record:v=>receipts.push(v)});
 return {run,receipts,pauses,get clock(){return clock;},get reads(){return reads;}};
}
const d=fixture(),good=d.read();assert.equal(good.namebox.firstIsOnly,true);assert.equal(good.formula.tag,'INPUT');assert(!JSON.stringify(good).includes('PRIVATE'));
const complete=harness(()=>good);await complete.run();assert.equal(complete.reads,2);assert.deepEqual(complete.pauses,[150]);assert.equal(complete.receipts[0].uiReadiness.deadline,2000);
const delayed=harness(n=>n<3?{...good,namebox:{...good.namebox,count:0,connected:false}}:good);await delayed.run();assert.equal(delayed.reads,4);assert.equal(delayed.clock,1450);
const mutations={
 formulaOnly:x=>{x.name.parentElement.children=x.name.parentElement.children.filter(n=>n!==x.name);x.name.parentElement=null;},
 hiddenName:x=>x.name.style.display='none',hiddenAncestor:x=>x.pane.style.visibility='hidden',transparent:x=>x.name.style.opacity='0',disabled:x=>x.name.disabled=true,ariaDisabled:x=>x.name.attrs['aria-disabled']='true',readonly:x=>x.name.readOnly=true,inert:x=>x.pane.attrs.inert='',notFocusable:x=>x.name.tabIndex=-1,occluded:x=>x.document.elementFromPoint=()=>x.body,
 offscreen:x=>x.name.box.x=-1000,zeroSize:x=>x.name.box.width=0,wrongTag:x=>x.name.tagName='SPAN',
 duplicateName:x=>x.pane.append(new Node('input',{class:'rekenblad-naamvak'})),hiddenFirstMatch:x=>{x.name.style.display='none';x.pane.append(new Node('input',{class:'rekenblad-naamvak'}));},
 duplicateFormula:x=>x.pane.append(new Node('input',{'data-testid':'xlsx-formula-input'})),formulaReadonly:x=>x.formula.readOnly=true,
 wrongOwnPane:x=>{x.pane.children=x.pane.children.filter(n=>n!==x.name);x.body.append(x.name);},staleFocus:x=>x.document.hasFocus=()=>false,loading:x=>x.document.readyState='loading',hiddenTab:x=>x.tab.style.display='none',notNative:x=>delete x.context.window.__TAURI_INTERNALS__,
 wrongFile:x=>x.tab.children[0].textContent='other.xlsx',substringFile:x=>x.tab.children[0].textContent='prefix '+filename,duplicateLabel:x=>x.tab.append(new Node('span',{class:'office-tabnaam'})),wrongKind:x=>x.tab.attrs['data-soort']='docx',multipleTabs:x=>x.body.append(new Node('div',{class:'office-tab','aria-selected':'true'})),wrongPaneLabel:x=>x.pane.attrs['aria-labelledby']='other',
 fatalOwnEditor:x=>x.pane.append(new Node('div',{class:'office-editorfout',role:'alert'})),
};
for(const [name,mutate]of Object.entries(mutations)){const x=fixture();mutate(x);const t=harness(()=>x.read(),{duration:450});await assert.rejects(t.run(),undefined,name);assert.equal(t.receipts.length,1);assert.equal(t.receipts[0].uiReadiness.status,'failed');assert(t.clock<=1450,name+' cannot renew original deadline');}
// Outside/hidden alert is not the source-bound fatal own editor.
const outside=fixture();outside.body.append(new Node('div',{class:'office-editorfout',role:'alert'}));await harness(()=>outside.read()).run();
const hidden=fixture();hidden.pane.append(new Node('div',{class:'office-editorfout',role:'alert'})).style.display='none';await harness(()=>hidden.read()).run();
for(const [name,change]of Object.entries({pid:s=>s.binding.pid++,session:s=>s.binding.session='other',source:s=>s.binding.source.commit='0'.repeat(40),url:s=>s.url='tauri://other/index.html',pane:s=>{s.pane.id='other';s.tab.controls='other';},tab:s=>s.tab.id='other'})){
 const t=harness(n=>{const s=structuredClone(good);if(n>1)change(s);return s;});await assert.rejects(t.run(),/identity|context/,name);assert.equal(t.reads,2);
}
const secondDriver=harness(n=>{if(n===2)throw Error('SECOND_CONTEXT_FAILURE');return good;});await assert.rejects(secondDriver.run(),/SECOND_CONTEXT/);assert.equal(secondDriver.reads,2);
const driver=harness(()=>{throw Error('NO_SUCH_WINDOW_OR_DRIVER_CONTEXT');});await assert.rejects(driver.run(),/NO_SUCH_WINDOW/);assert.equal(driver.reads,1);assert.equal(driver.pauses.length,0);
const aborted=harness(()=>({...good,documentHasFocus:false}),{abortAt:1150});await assert.rejects(aborted.run(),/WORK STOP/);assert.equal(aborted.reads,1);
const late=harness(()=>good,{duration:100,readTime:100});await assert.rejects(late.run(),/deadline exhausted/);assert.equal(late.reads,1);
const changing=harness(n=>({...good,documentHasFocus:false,namebox:{...good.namebox,rect:{...good.namebox.rect,x:n}}}),{duration:4000});await assert.rejects(changing.run(),/timed out/);const bounded=changing.receipts[0].uiReadiness;assert.equal(bounded.changes.length,16);assert(bounded.suppressedChanges>0);assert.equal(bounded.first.at,1000);assert(bounded.last.at>bounded.changes.at(-1).at);assert.equal(bounded.deadline,5000);
// A valid first sample cannot be reused across an intervening incomplete sample.
const interrupted=harness(n=>n===2?{...good,documentHasFocus:false}:good);await interrupted.run();assert.equal(interrupted.reads,4);
// Actual native cell() is unchanged. An actual post-ready click failure is fatal
// before any key action; no fallback selector, second click or typing occurs.
const native=readFileSync(new URL('./native.mjs',import.meta.url),'utf8'),cell=native.slice(native.indexOf('async function cell('),native.indexOf('\nasync function edit('));
let clicks=0,keys=0;const c=vm.createContext({assert,nameBox:UI_SOURCE.nameboxSelector,field:UI_SOURCE.formulaSelector,fieldValue:()=>'',ui:{click:async()=>{clicks++;throw Error('ACTUAL_CLICK_FAILURE');},press:async()=>keys++,type:async()=>keys++}});
await assert.rejects(vm.runInContext(cell+';cell("H1")',c),/ACTUAL_CLICK_FAILURE/);assert.equal(clicks,1);assert.equal(keys,0);
console.log(JSON.stringify({status:'PASS_ACTUAL_PASSIVE_READINESS_OFFLINE',sourcePins:UI_SOURCE.inputs.length,actualProbeNegativeModels:Object.keys(mutations).length,identityNegatives:6,driverErrorsNeverRetried:true,oneClippedDeadline:true,twoStable150ms:true,boundedReceipts:true,actualPostReadyClickFailureStops:true,nativeExecuted:false}));
