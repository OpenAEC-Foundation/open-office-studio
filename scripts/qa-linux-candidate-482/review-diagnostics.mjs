/** Offline/controller diagnostics regressions; no app, GUI, screenshot or native pass. */
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {optionalScreenshot} from './diagnostics.mjs';
let fetched=0,stored=0;
const url='http://127.0.0.1:12345/session/owned/screenshot';
const base={url,deadline:Date.now()+1000,fetchImpl:async()=>{fetched++;throw Error('capture unavailable');},store:async()=>{stored++;}};
const exhausted=await optionalScreenshot({...base,deadline:Date.now()-1});assert.equal(exhausted.status,'unavailable');assert.equal(fetched,0);
const refused=await optionalScreenshot({...base,url:'https://example.invalid/screenshot'});assert.equal(refused.status,'unavailable');assert.equal(fetched,0);
const missing=await optionalScreenshot(base);assert.equal(missing.status,'unavailable');assert.equal(stored,0);assert.equal(missing.functionalAcceptance,false);assert.equal(missing.visualAcceptance,false);
const invalid=await optionalScreenshot({...base,fetchImpl:async()=>({ok:true,json:async()=>({value:Buffer.from('not pixels').toString('base64')})})});assert.equal(invalid.status,'unavailable');assert.equal(stored,0);
const invalidStatus=await optionalScreenshot({...base,fetchImpl:async()=>({ok:false,json:async()=>({value:{error:'no such window'}})})});assert.equal(invalidStatus.status,'unavailable');assert.equal(stored,0);
// Actual loopback hanging endpoint verifies the diagnostic's own short abort, not a fake resolved timeout.
const server=createServer(()=>{});await new Promise(r=>server.listen(0,'127.0.0.1',r));
try{
 const started=Date.now();const timeout=await optionalScreenshot({...base,url:`http://127.0.0.1:${server.address().port}/session/owned/screenshot`,deadline:Date.now()+1000,timeoutMs:25,fetchImpl:fetch});
 assert.equal(timeout.status,'unavailable');assert.equal(timeout.timeoutMs,25);assert(Date.now()-started<1000);assert.equal(stored,0);
}finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
// Even available diagnostic pixels cannot set any functional/visual gate or hide primary failure.
const synthetic=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a9ioAAAAASUVORK5CYII=','base64');
const available=await optionalScreenshot({...base,fetchImpl:async()=>({ok:true,json:async()=>({value:synthetic.toString('base64')})})});
assert.equal(available.status,'available');assert.equal(available.functionalAcceptance,false);assert.equal(available.visualAcceptance,false);assert.equal(stored,1);
const storeFailure=await optionalScreenshot({...base,fetchImpl:async()=>({ok:true,json:async()=>({value:synthetic.toString('base64')})}),store:async()=>{throw Error('no disk');}});assert.equal(storeFailure.status,'unavailable');assert.match(storeFailure.reason,/no disk/);
let clockCalls=0;const expiredAfterCapture=await optionalScreenshot({...base,deadline:1000,now:()=>clockCalls++?1001:900,fetchImpl:async()=>({ok:true,json:async()=>({value:synthetic.toString('base64')})})});assert.equal(expiredAfterCapture.status,'unavailable');assert.equal(stored,1,'No pixels stored after original reserve');
const native=(await readFile(new URL('./native.mjs',import.meta.url),'utf8')).replace(/\r\n/g,'\n');
const boundary=native.indexOf('}catch(e){\n primaryError=e;');assert(boundary>0);
const functional=native.slice(0,boundary);
assert(!functional.includes('/screenshot')&&!/await\s+(?:optionalScreenshot|screenshot)\(/.test(functional),'No capture request in reference/engine/launch/save route');
const failure=native.slice(boundary);
assert(failure.indexOf("report.status='failed'")<failure.indexOf('optionalScreenshot('));
assert(failure.includes('failureObservationDeadline=Math.min(cleanupDeadline,Date.now()+3000)'));
assert(!failure.includes("report.status='passed")&&!failure.includes('primaryError=undefined'));
for(const gate of ['referenceSetSealed','referenceInputBeforeDelete','feedbackAbortGuardAfter','persistedMismatch(evidence)','await closeNormally()','normal-exit-before-session-dispose'])assert(functional.includes(gate),gate);
console.log(JSON.stringify({status:'PASS offline diagnostics controls only',noRoutineCapture:true,unavailableExplicit:true,actualLoopbackTimeoutMs:25,noFunctionalOrVisualPassFromPixels:true,originalFailureRetained:true,nativeExecuted:false}));
