/** Offline negative controller checks only; no app, WebDriver, network or native pass. */
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {installScript,inspectScript,officialOrigin} from './feedback-guard.mjs';
const calls=[];
const context=vm.createContext({URL,DOMException,location:{href:'http://tauri.localhost/'},window:{fetch:async(...args)=>{calls.push(args);return 'offline delegate';}}});
const execute=script=>vm.runInContext(`(function(){${script}})()`,context);
assert(execute(installScript).installed);const before=execute(inspectScript);assert(!before.unexpected);
await assert.rejects(context.window.fetch(officialOrigin+'/api/private-feedback',{method:'POST'}),e=>e.name==='AbortError');
assert.equal(calls.length,0,'No original fetch delegate for official feedback origin');
await assert.rejects(context.window.fetch({url:officialOrigin+'/other-path',method:'GET'}),e=>e.name==='AbortError');
assert.equal(calls.length,0);
assert.equal(await context.window.fetch('https://example.invalid/'), 'offline delegate');assert.equal(calls.length,1);
const after=execute(inspectScript);assert(after.installed&&after.unexpected&&after.attempts.length===2&&after.guardSource===before.guardSource);
context.window.fetch=()=>{};assert(!execute(inspectScript).installed,'Guard replacement detected');
const native=await readFile(new URL('./native.mjs',import.meta.url),'utf8');
const close=native.slice(native.indexOf('async function closeNormally(){'),native.indexOf('\nasync function save('));
const events=[];
function closeContext(overrides={}){
 return vm.createContext({assert,session:'qa-session',currentReceipt:'owned-receipt',pids:async()=>[123],profileProcesses:async()=>[],element:async()=>{throw Error('ElementNotFound');},evaluate:async()=>({visible:true,disabled:false,className:'office-vensterknop-sluiten'}),record:v=>events.push(v),request:async()=>{},wait:async check=>check(),readFile:async()=>JSON.stringify({pid:123,state:'exited',exitCode:0,normalExit:true,forwardedSignals:[]}),report:{lifecycle:[]},...overrides});
}
const missing=closeContext();await assert.rejects(vm.runInContext(close+';closeNormally()',missing),/ElementNotFound/);assert.equal(missing.report.lifecycle.length,0);
const wrongClick=closeContext({element:async()=> 'button',request:async()=>{const e=Error('arbitrary click failure');e.webdriverError='element not interactable';throw e;}});
await assert.rejects(vm.runInContext(close+';closeNormally()',wrongClick),/arbitrary click failure/);assert.equal(wrongClick.report.lifecycle.length,0);
const forced=closeContext({element:async()=> 'button',readFile:async()=>JSON.stringify({pid:123,state:'exited',exitCode:-15,normalExit:false,forwardedSignals:[15]})});
await assert.rejects(vm.runInContext(close+';closeNormally()',forced));assert.equal(forced.report.lifecycle.length,0);
// Execute the exact request function, against a real loopback controller only.
const requestSource=native.slice(native.indexOf('async function request(method,route,body){'),native.indexOf('\nconst evaluate='));
let requests=0;const server=createServer((_req,res)=>{requests++;res.setHeader('content-type','application/json');res.end(JSON.stringify({value:{controllerOnly:true}}));});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
try{
 const shutdown=new AbortController();shutdown.abort(Error('WORK STOP'));
 const context=vm.createContext({assert,fetch,AbortSignal,Date,JSON,Infinity,shutdown,port:server.address().port,cleanupMode:false,deadline:Date.now()+5000,cleanupDeadline:Date.now()+5000,failureObservationDeadline:undefined});
 vm.runInContext(requestSource,context);
 await assert.rejects(vm.runInContext("request('GET','/status')",context),/WORK STOP/);assert.equal(requests,0);
 context.deadline=Date.now()-1;await assert.rejects(vm.runInContext("request('GET','/status')",context),/phase deadline/);assert.equal(requests,0);
 context.cleanupMode=true;const result=await vm.runInContext("request('GET','/status')",context);assert(result.controllerOnly);assert.equal(requests,1);
 context.cleanupDeadline=Date.now()-1;await assert.rejects(vm.runInContext("request('GET','/status')",context),/phase deadline/);assert.equal(requests,1);
}finally{await new Promise(r=>server.close(r));}
console.log(JSON.stringify({status:'PASS offline guard negatives only',feedbackOriginalCallsForOfficialOrigin:0,blockedOriginAttempts:2,replacementDetected:true,missingCloseRejected:true,arbitraryClickErrorRejected:true,nonzeroForcedExitRejected:true,actualRequestAfterAbort:{workRefused:true,cleanupWithinOriginalReserve:true,cleanupAfterOriginalReserveRefused:true,loopbackOnly:true},nativeExecuted:false}));
