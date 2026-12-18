/** Pure actual-function controls. No browser/driver launch or application. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { runInNewContext } from 'node:vm';
import * as current from './control.mjs';
import { qualify, neutralPackets, sendNeutralPair, Owned, finish, bounded, observeControl,
  requireState, requireBaseline, requireCommit, retainFailure, verifyToolBytes, runMacSelectControl, physicalPointer } from './control.mjs';
const HERE=dirname(fileURLToPath(import.meta.url));
const pins=JSON.parse(await readFile(join(HERE,'pins.json'),'utf8'));
const sha=b=>createHash('sha256').update(b).digest('hex');
const budget=()=>({check(){},workDeadlineMs:Date.now()+1000,cleanupDeadlineMs:Date.now()+2000,signal:{aborted:false}});
function request() {const b=budget();return {output:resolve('.local/never-control'),budget:b,allocation:{authorized:true,
  scope:'mac-select-synthetic-control',output:resolve('.local/never-control'),platform:'darwin',manifestSHA256:'a'.repeat(64),
  stopAtUTC:new Date(b.cleanupDeadlineMs).toISOString()}};}
test('default false rejects before output/browser/resource work',async()=>{
  const r=request();r.allocation.authorized=false;let calls=0;
  await assert.rejects(runMacSelectControl({...r,browser:{newContext(){calls++;}}}),/DISABLED/);assert.equal(calls,0);
  assert.equal(JSON.parse(await readFile(join(HERE,'request.disabled.json'))).authorized,false);
});
test('pure qualified allocation uses original absolute parent clock',()=>qualify(request(),Date.now(),'darwin'));
for(const [name,change] of [
  ['wrong scope',r=>r.allocation.scope='other'],['nonMac',r=>r.allocation.platform='linux'],
  ['output mismatch',r=>r.allocation.output+='-wrong'],['bad manifest',r=>r.allocation.manifestSHA256=null],
  ['expired',r=>r.budget.workDeadlineMs=Date.now()-1],['NaN',r=>r.budget.workDeadlineMs=NaN],
  ['new extended clock',r=>r.budget.cleanupDeadlineMs+=600001],['stop mismatch',r=>r.allocation.stopAtUTC='2026-12-15T14:00:00Z'],
  ['abort',r=>r.budget.signal.aborted=true],
])test('allocation rejects '+name,()=>{const r=request();change(r);assert.throws(()=>qualify(r,Date.now(),'darwin'));});
test('actual fixed neutral packets contain only reviewed public fields',()=>{
  assert.deepEqual(neutralPackets(),[
    {type:'rawKeyDown',modifiers:0,windowsVirtualKeyCode:38,code:'ArrowUp',key:'ArrowUp',text:'',unmodifiedText:'',autoRepeat:false,location:0,isKeypad:false,commands:[]},
    {type:'keyUp',modifiers:0,key:'ArrowUp',windowsVirtualKeyCode:38,code:'ArrowUp',location:0},
  ]);
});
test('actual pair sends one down/up, records unresolved partial delivery, never retries',async()=>{
  const ledger=[],sent=[];await sendNeutralPair({send:async(m,p)=>sent.push([m,p.type])},ledger,fn=>fn());
  assert.deepEqual(sent,[['Input.dispatchKeyEvent','rawKeyDown'],['Input.dispatchKeyEvent','keyUp']]);
  assert.ok(ledger.every(r=>r.resolved));
  const error=Error('KEYUP_FAILURE');let calls=0;
  await assert.rejects(sendNeutralPair({send:async()=>{if(++calls===2)throw error;}},ledger,fn=>fn()),e=>e===error);
  assert.equal(calls,2);assert.equal(ledger.length,4);assert.equal(ledger[3].resolved,false);
  await assert.rejects(sendNeutralPair({},ledger,fn=>fn()));assert.equal(ledger.length,4);
});
test('expired or aborted transport cannot send a packet',async()=>{
  let sent=0;await assert.rejects(sendNeutralPair({send:()=>sent++},[],fn=>bounded(fn,Date.now()-1,()=>{})));
  assert.equal(sent,0);
});

function state(){return {url:'about:blank',scripts:0,formCount:1,fieldCount:1,root:true,connected:true,
  htmlTruncated:false,optionCount:10,dropped:0,errors:[],options:pins.options,platform:'MacIntel',documentFocus:true,focus:true,value:'en-US',events:[]};}
const key=(type,value='en-US')=>({type,key:type==='keydown'||type==='keyup'?'ArrowUp':'',
  code:type==='keydown'||type==='keyup'?'ArrowUp':'',trusted:true,target:'SELECT',ownTarget:true,
  targetConnected:true,targetFocused:true,focus:true,connected:true,documentFocus:true,url:'about:blank',value});
test('actual baseline requires exact native noncommit instead of promoting a successful normal SELECT',()=>{
  const s=state();s.events=['keydown','keyup','keydown','keyup'].map(t=>key(t));requireState(s,pins.options);requireBaseline(s);
  for(const mutate of [s=>s.value='nl-NL',s=>s.events.push({type:'change'}),s=>s.events[0].trusted=false,s=>s.events[0].target='BODY',s=>s.focus=false]){
    const changed=structuredClone(s);mutate(changed);assert.throws(()=>requireBaseline(changed));
  }
});
test('actual neutral acceptance requires independent input AND change/target/trust/value on each pair',()=>{
  const s=state();s.value='en-GB';s.events=[key('keydown'),key('input','en-GB'),key('change','en-GB'),key('keyup','en-GB')];
  requireCommit(s,'en-GB','en-US',0);
  for(const mutate of [s=>s.value='en-US',s=>s.events=s.events.filter(e=>e.type!=='change'),
    s=>s.events=s.events.filter(e=>e.type!=='input'),s=>s.events[1].trusted=false,
    s=>s.events[1].target='FORM',s=>s.events[2].focus=false,s=>s.events[2].value='nl-NL',
    s=>s.events[0].meta=true,s=>s.events.push(key('keydown'))]){
    const changed=structuredClone(s);mutate(changed);assert.throws(()=>requireCommit(changed,'en-GB','en-US',0));
  }
});
for(const [name,mutate] of [
  ['app URL',s=>s.url='http://127.0.0.1/'],['scripts',s=>s.scripts=1],['extra form',s=>s.formCount=2],
  ['wrong target count',s=>s.fieldCount=2],['disconnected',s=>s.connected=false],['overflow',s=>s.dropped=1],
  ['observer error',s=>s.errors=['error']],['extra option',s=>s.optionCount=11],['wrong options',s=>s.options=[]],
  ['wrong platform',s=>s.platform='Linux'],['document blur',s=>s.documentFocus=false],['submit',s=>s.events=[{type:'submit'}]],
  ['oversized body',s=>s.htmlTruncated=true],
])test('actual source/state gate rejects '+name,()=>{const s=state();mutate(s);assert.throws(()=>requireState(s,pins.options));});

test('actual passive observer caps state and never dispatches, selects or prevents default',()=>{
  const listeners=new Map(),field={value:'en-US',isConnected:true,options:pins.options.map(o=>({value:o.value,textContent:o.label}))};
  const doc={querySelector:s=>s==='#locale'?field:{isConnected:true},querySelectorAll:()=>[field],activeElement:field,
    hasFocus:()=>true,forms:[{}],scripts:[],documentElement:{outerHTML:'x'.repeat(70000)}};
  const window={addEventListener:(type,fn,opts)=>{assert.equal(opts.passive,true);listeners.set(type,fn);}};
  runInNewContext('('+observeControl.toString()+')()',{window,document:doc,location:{href:'about:blank'},navigator:{platform:'MacIntel',userAgent:'test'}});
  const e={type:'keydown',key:'x'.repeat(1000),target:field,isTrusted:true};
  for(let i=0;i<1000;i++)listeners.get('keydown')(e);
  let s=window.__macSelectControl.read();assert.equal(s.events.length,96);assert.equal(s.dropped,904);
  assert.equal(s.events[0].key.length,32);assert.equal(s.html.length,65536);assert.equal(s.htmlTruncated,true);
  assert.equal(field.value,'en-US');
  assert.equal(s.events[0].ownTarget,true);assert.equal(s.events[0].targetConnected,true);assert.equal(s.events[0].targetFocused,true);
});

for(const mode of ['pass','overlay','multiple','disabled','moving','intercepted'])
  test('actual stable physical pointer qualification: '+mode,async()=>{
    let evaluations=0,clicks=0;
    const element={isConnected:true,disabled:mode==='disabled',getBoundingClientRect:()=>({x:10+(mode==='moving'?evaluations:0),y:10,width:100,height:20})};
    const page={evaluate:async fn=>{evaluations++;return JSON.parse(JSON.stringify(runInNewContext('('+fn.toString()+')()',{
      document:{querySelectorAll:()=>mode==='multiple'?[element,element]:[element],elementFromPoint:()=>mode==='overlay'?{}:element},
      getComputedStyle:()=>({visibility:'visible',display:'block',opacity:'1'}),innerWidth:1000,innerHeight:1000})));},
      waitForTimeout:async ms=>assert.equal(ms,100),mouse:{click:async()=>{clicks++;if(mode==='intercepted')throw Error('POINTER_ERROR');}}};
    const run=()=>physicalPointer(page,fn=>fn(),{},async()=>{});
    if(mode==='pass'){await run();assert.equal(clicks,1);}else{await assert.rejects(run());assert.equal(clicks,mode==='intercepted'?1:0);}
  });

test('actual cleanup closes late-created own context inside original reserve after work abort',async()=>{
  const b=budget(),owned=new Owned(b,()=>{});let release,closed=0;
  const creating=owned.create('context',()=>new Promise(r=>release=r));await Promise.resolve();
  b.signal.aborted=true;const clean=owned.cleanup();
  release({close:async()=>closed++});await creating;
  const receipt=await clean;assert.equal(receipt.closed,true);assert.equal(closed,1);
  assert.throws(()=>owned.create('context',()=>{}));
});
test('actual cleanup detaches late CDP session, then closes known own resources once',async()=>{
  const b=budget(),owned=new Owned(b,()=>{});let detach=0,close=0,release;
  await owned.create('context',async()=>({close:async()=>close++}));
  const p=owned.create('session',()=>new Promise(r=>release=r));await Promise.resolve();const clean=owned.cleanup();
  release({detach:async()=>detach++});await p;assert.equal((await clean).closed,true);assert.equal(detach,1);assert.equal(close,1);
});
test('actual creation rechecks abort/closing before invoking deferred creator',async()=>{
  let allowed=true,called=0;const owned=new Owned(budget(),()=>assert.ok(allowed));
  const p=owned.create('context',()=>called++);allowed=false;await assert.rejects(p);assert.equal(called,0);
});
test('actual unresolved creation never gets a reset cleanup deadline or false closed receipt',async()=>{
  const b=budget();b.cleanupDeadlineMs=Date.now()+15;const owned=new Owned(b,()=>{});
  owned.create('context',()=>new Promise(()=>{}));await Promise.resolve();
  const r=await owned.cleanup();assert.equal(r.closed,false);assert.deepEqual(r.unresolved,['context']);
});
test('actual failed close is not retried as a later cleanup success',async()=>{
  const owned=new Owned(budget(),()=>{});let calls=0;
  await owned.create('context',async()=>({close:async()=>{calls++;throw Error('CLOSE_FAILURE');}}));
  const r=await owned.cleanup();assert.equal(r.closed,false);assert.equal(calls,1);
});
test('actual finalization preserves original error across cleanup and evidence errors',async()=>{
  const primary=Error('ORIGINAL_INPUT_ERROR'),report={};
  await assert.rejects(finish({cleanup:async()=>{throw Error('CLEANUP_ERROR');}},report,async()=>{throw Error('DISK_ERROR');},primary),e=>e===primary);
  assert.equal(report.cleanup.closed,false);assert.match(report.evidenceError,/DISK_ERROR/);
  await assert.rejects(finish({cleanup:async()=>({closed:false})},{},async()=>{}));
});
test('actual bounded failure snapshot is attempted before cleanup and cannot mask primary error',async()=>{
  const row={},b=budget();let writes=0;
  await retainFailure({evaluate:async()=>{throw Error('OBS_ERROR');}},row,b,async()=>writes++);
  assert.equal(row.failure.status,'UNAVAILABLE');assert.match(row.failure.error,/OBS_ERROR/);assert.equal(writes,1);
  b.workDeadlineMs=Date.now()-1;let called=false;
  await retainFailure({evaluate:async()=>{called=true;}},row,b,async()=>{});assert.equal(called,false);
});
test('actual fixed public-module/lock hashes qualify, tampering rejects before any import',async t=>{
  assert.ok(process.env.OOS448_CORE_ROOT && process.env.OOS448_LOCK_PATH);
  const actual=await verifyToolBytes(process.env.OOS448_CORE_ROOT,process.env.OOS448_LOCK_PATH,pins);
  assert.equal(actual.version,'1.62.1');assert.equal(Object.keys(actual.hashes).length,10);
  const dir=await mkdtemp(join(tmpdir(),'mac-select-control-'));
  t.after(()=>{assert.equal(dirname(resolve(dir)),resolve(tmpdir()));assert.ok(basename(dir).startsWith('mac-select-control-'));
    return rm(dir,{recursive:true,force:true});});
  await writeFile(join(dir,'index.js'),'throw Error("UNQUALIFIED_IMPORT_MUST_NOT_RUN")');
  await assert.rejects(verifyToolBytes(dir,process.env.OOS448_LOCK_PATH,pins),/index.js/);
});
test('runtime inventory and fixed fixture contain no app URL/script/inline handler or extra option',async()=>{
  const manifest=JSON.parse(await readFile(join(HERE,'files.json'),'utf8'));
  for(const [f,d] of Object.entries(manifest))assert.equal(sha(await readFile(join(HERE,f))),d,f);
  const html=await readFile(join(HERE,'fixture.html'),'utf8');
  assert.equal((html.match(/<option /g)??[]).length,10);assert.ok(!/<script|\bon\w+=|https?:|<iframe/i.test(html));
  assert.equal((html.match(/selected=""/g)??[]).length,1);assert.match(html,/value="en-US" selected=""/);
});

async function oldProofFunctions(t) {
  const dir=await mkdtemp(join(tmpdir(),'mac-select-prior-'));
  t.after(()=>{assert.equal(dirname(resolve(dir)),resolve(tmpdir()));assert.ok(basename(dir).startsWith('mac-select-prior-'));
    return rm(dir,{recursive:true,force:true});});
  const source=execFileSync('git',['show','87ea83a10f121b5d7125757a3509a16479c569a2:qa/mac-select-control-20261218/control.mjs']);
  const file=join(dir,'prior.mjs');await writeFile(file,source);return import(pathToFileURL(file).href);
}
test('Astra exact A countermodel accepted by actual 87ea and rejected by actual closure',async t=>{
  const prior=await oldProofFunctions(t),s=state();
  s.events=['en-US','en-GB','en-GB','en-US'].map((value,i)=>key(i%2?'keyup':'keydown',value));
  assert.doesNotThrow(()=>prior.requireBaseline(s));
  assert.throws(()=>requireBaseline(s));
});
test('Astra exact B pre-key input/change countermodel accepted by actual 87ea and rejected by closure',async t=>{
  const prior=await oldProofFunctions(t),s=state();s.value='en-GB';
  s.events=['input','change','keydown','keyup'].map(type=>key(type,'en-GB'));
  assert.doesNotThrow(()=>prior.requireCommit(s,'en-GB','en-US',0));
  assert.throws(()=>requireCommit(s,'en-GB','en-US',0));
});
for(const [name,mutate] of [
  ['wrong previous keydown',s=>s.events[0].value='en-GB'],
  ['change before input',s=>[s.events[1],s.events[2]]=[s.events[2],s.events[1]]],
  ['extra intervening value',s=>s.events.splice(2,0,key('input','nl-NL'))],
  ['extra pointer',s=>s.events.splice(2,0,key('click','en-GB'))],
  ['foreign SELECT same tag',s=>s.events[1].ownTarget=false],
  ['target disconnected',s=>s.events[1].targetConnected=false],
  ['target not focused',s=>s.events[1].targetFocused=false],
  ['document blurred',s=>s.events[1].documentFocus=false],
  ['context changed',s=>s.events[1].url='about:blank#changed'],
])test('strict B causal proof rejects '+name,()=>{
  const s=state();s.value='en-GB';s.events=[key('keydown'),key('input','en-GB'),key('change','en-GB'),key('keyup','en-GB')];
  mutate(s);assert.throws(()=>requireCommit(s,'en-GB','en-US',0));
});
test('second strict B pair accepts only enGB keydown to nlNL exact transition',()=>{
  const s=state();s.value='nl-NL';s.events=[key('keydown','en-GB'),key('input','nl-NL'),key('change','nl-NL'),key('keyup','nl-NL')];
  requireCommit(s,'nl-NL','en-GB',0);assert.throws(()=>requireCommit(s,'nl-NL','en-US',0));
});
test('all other actual exported runtime functions remain byte-equivalent to 87ea',async t=>{
  const prior=await oldProofFunctions(t);
  assert.deepEqual(Object.keys(current),Object.keys(prior));
  for(const name of Object.keys(current))if(!['observeControl','requireBaseline','requireCommit'].includes(name))
    assert.equal(current[name].toString(),prior[name].toString(),name);
});
