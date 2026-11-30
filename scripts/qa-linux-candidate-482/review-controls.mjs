/** Offline negative controller checks only; no app, WebDriver, network or native pass. */
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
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
console.log(JSON.stringify({status:'PASS offline guard negatives only',feedbackOriginalCallsForOfficialOrigin:0,blockedOriginAttempts:2,replacementDetected:true,missingCloseRejected:true,arbitraryClickErrorRejected:true,nonzeroForcedExitRejected:true,nativeExecuted:false}));
