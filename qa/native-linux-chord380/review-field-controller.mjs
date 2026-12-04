/** Actual optional-deadline transport and thin identity adapter; offline only. */
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';
import {execFileSync,spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {UI_SOURCE} from './readiness.mjs';
import {pointerActions} from './pointer.mjs';
const source=readFileSync(new URL('./controller.mjs',import.meta.url),'utf8'),sha=b=>createHash('sha256').update(b).digest('hex');
const plan=JSON.parse(readFileSync(new URL('./plan.json',import.meta.url)));assert.equal(plan.ready,false);assert.equal(plan.allocation,null);
for(const pin of plan.sourceInputs){const raw=execFileSync('git',['show',plan.application.commit+':'+pin.path]);assert.equal(raw.length,pin.bytes);assert.equal(sha(raw),pin.sha256);assert.equal(execFileSync('git',['rev-parse',plan.application.commit+':'+pin.path],{encoding:'utf8'}).trim(),pin.gitBlob);}
for(const pin of UI_SOURCE.inputs){const bytes=execFileSync('git',['show',UI_SOURCE.commit+':'+pin.path]);assert.equal(sha(bytes),pin.sha256);assert.equal(bytes.length,pin.bytes);}
const native=readFileSync(new URL('./native.mjs',import.meta.url),'utf8'),oldNative=execFileSync('git',['show','eec235a2:qa/native-linux-chord380/native.mjs'],{encoding:'utf8'});
assert.equal(native.slice(native.indexOf('async function gridFocus(')),oldNative.slice(oldNative.indexOf('async function gridFocus(')),'All cases/order/values/four lifetimes/SVG/PNG/save/XML/cleanup unchanged');
for(const name of ['plan.json','readiness.mjs','readiness-source.json','pointer.mjs','geometry.mjs','oracle.py','intake.py','budget.py','launcher.py','prepare-host.sh'])assert(readFileSync(new URL(name,import.meta.url)).equals(execFileSync('git',['show','eec235a2:qa/native-linux-chord380/'+name])),name+' unchanged');
const prior=execFileSync('git',['show','eec235a2:qa/native-linux-chord380/controller.mjs'],{encoding:'utf8'}),segment=(s,a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)));
for(const [a,b]of [['async function closeNormally(){','\n async function start('],[' async function cleanup(){','\n return primaryError;']])assert.equal(segment(source,a,b),segment(prior,a,b),'Exact normal close/cleanup');
assert.equal(segment(source,' assert(Date.now()<phaseDeadline', '\nconst evaluate='),segment(prior,' assert(Date.now()<phaseDeadline','\nconst evaluate='),'Original transport implementation after deadline calculation is identical');
const req=segment(source,'async function request(method,route,body,optionalDeadline){','\nconst evaluate=');let hits=0;
const server=createServer((request,response)=>{hits++;setTimeout(()=>{response.setHeader('content-type','application/json');response.end(JSON.stringify({value:{received:true}}));},request.url==='/slow'?180:0);});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
try{
 const stop=new AbortController(),c=vm.createContext({assert,fetch,AbortSignal,Date,JSON,Infinity,shutdown:stop,port:server.address().port,cleanupMode:false,deadline:Date.now()+10000,cleanupDeadline:Date.now()+12000,failureObservationDeadline:undefined});vm.runInContext(req,c);
 assert((await vm.runInContext("request('GET','/fast')",c)).received);
 await assert.rejects(vm.runInContext("request('GET','/slow',undefined,Date.now()+40)",c));
 const count=hits;await assert.rejects(vm.runInContext("request('GET','/fast',undefined,Date.now()-1)",c),/deadline/);assert.equal(hits,count);
 c.deadline=Date.now()+30;await assert.rejects(vm.runInContext("request('GET','/slow',undefined,Date.now()+10000)",c),'Optional deadline cannot extend global');
 await assert.rejects(vm.runInContext("request('GET','/fast',undefined,Infinity)",c),/Finite/);
 c.deadline=Date.now()+1000;stop.abort(Error('WORK STOP'));await assert.rejects(vm.runInContext("request('GET','/fast',undefined,Date.now()+500)",c),/WORK STOP/);
 c.cleanupMode=true;assert((await vm.runInContext("request('GET','/fast')",c)).received);c.cleanupDeadline=Date.now()-1;await assert.rejects(vm.runInContext("request('GET','/fast')",c),/deadline/);
}finally{await new Promise(r=>server.close(r));}
// Every actual key/evaluate/element/pointer transport call forwards the SAME end.
const low=segment(source,'const evaluate=','\nconst evaluateAsync=')+segment(source,'async function element(','\nasync function click(')+segment(source,'const down=','\nconst K=')+segment(source,' async function clickPoint(','\n async function failure(');
for(let failAt=0;failAt<=2;failAt++){
 const calls=[],c=vm.createContext({assert,pointerActions,session:'owned',request:async(...args)=>{calls.push(args);if(failAt===calls.length)throw Error('UNKNOWN INPUT');return {'element-6066-11e4-a52e-4f735466cecf':'id'};}});vm.runInContext(low,c);
 for(const expression of ["press('a','CTRL',12345)","type('H1',12345)","clickPoint({x:60,y:202},12345)"]){calls.length=0;const work=vm.runInContext(expression,c);if(failAt)await assert.rejects(work,/UNKNOWN INPUT/);else await work;assert(calls.every(v=>v[3]===12345));assert.equal(calls.length,failAt||2);}
 calls.length=0;if(!failAt){await vm.runInContext("evaluate('return true',[],12345)",c);await vm.runInContext("element('.rekenblad-naamvak',12345)",c);assert(calls.every(v=>v[3]===12345));}
}
// Execute the actual owned PID/session/start/ELF receipt function and clock.
const bindingCode=segment(source,' function fieldClock(','\n async function capture('),payload=Buffer.from('owned ELF');
function identityFixture(options={}){
 const signal=new AbortController();if(options.abort)signal.abort(Error('WORK STOP'));
 const ready={status:'complete-two-stable-observations',binding:{session:'session',pid:123,source:{commit:UI_SOURCE.commit}}};let clock=1000,statReads=0;
 const c=vm.createContext({assert,sha,basename:p=>p.split('/').at(-1),Date:{now:()=>clock},cleanupMode:false,deadline:5000,shutdown:signal,session:'session',currentFile:'/own/file.xlsx',currentReceipt:'/receipt',app:'/app',contract:{payloadSha256:sha(payload)},fieldProcessBinding:undefined,report:{steps:[{uiReadiness:ready}]},pids:async()=>vm.runInContext(JSON.stringify(options.wrongPid?[999]:[123]),c),readFile:async path=>{
  if(path==='/receipt')return JSON.stringify({state:options.exited?'exited':'running',pid:123,command:['/app','/own/file.xlsx'],forwardedSignals:options.signal?[15]:[],started:10});
  if(path.endsWith('/exe'))return options.badElf?Buffer.from('wrong'):payload;
  if(path.endsWith('/stat')){statReads++;const fields=Array(20).fill('0');fields[19]=String(options.reused&&statReads>1?999:100);if(options.late)clock=6000;return '123 (own app) '+fields.join(' ');}
  throw Error(path);
 },element:async()=> 'node'});vm.runInContext(bindingCode,c);return c;
}
const owned=identityFixture();assert.equal((await vm.runInContext('fieldBinding(4000)',owned)).pid,123);await vm.runInContext('fieldBinding(4000)',owned);assert.equal(vm.runInContext('fieldClock(10000).deadline',owned),5000);await assert.rejects(vm.runInContext("fieldElement('other',4000)",owned));
for(const opts of [{wrongPid:true},{exited:true},{signal:true},{badElf:true},{abort:true},{late:true}])await assert.rejects(vm.runInContext('fieldBinding(4000)',identityFixture(opts)));
const reused=identityFixture({reused:true});await vm.runInContext('fieldBinding(4000)',reused);await assert.rejects(vm.runInContext('fieldBinding(4000)',reused),/instance/);
const disabled=spawnSync(process.execPath,[fileURLToPath(new URL('./native.mjs',import.meta.url))],{encoding:'utf8'});assert.notEqual(disabled.status,0);assert(disabled.stderr.includes('BLOCKED: disabled380 native adapter'));
console.log(JSON.stringify({status:'PASS_ACTUAL_FIELD_CONTROLLER_OFFLINE',sourcePins:plan.sourceInputs.length,additionalUiPins:4,disabledEntry:true,protectedFiles:10,allFourCasesAndNormalLifecycleUnchanged:true,realLoopbackDeadlineAbortCleanup:true,actualTransportDeadlineForwarding:true,ownedIdentityNegatives:7,nativeExecuted:false}));
