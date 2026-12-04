/** Actual historical counterexample and current helper regression. Offline only. */
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {UI_SOURCE,awaitCompleteUI} from './readiness.mjs';
const retained=JSON.parse(readFileSync(new URL('./retained-readiness-4eae-context-gap.json',import.meta.url)));
assert.equal(retained.status,'REPRODUCED_MISSING_CONTEXT_CHANGE_STOP');assert.equal(retained.candidate,'4eae94101e879d77121d782acbc5604b866431d9');assert.equal(retained.reads,4);
const good=structuredClone(retained.receipt.uiReadiness.first.snapshot);
good.documentContext={timeOrigin:1000000,rootConnected:true};const expected=structuredClone(good.binding);
const missing=()=>({...structuredClone(good),tabCount:0,tab:null,pane:null,namebox:{count:0},formula:{count:0}});
function run(fn,change){let clock=1000,reads=0,receipt;return {execute:()=>fn({expected,deadline:2000,signal:new AbortController().signal,now:()=>clock,pause:async ms=>clock+=ms,record:v=>receipt=v,read:async()=>{reads++;const s=reads===2?missing():structuredClone(good);if(reads===2)change(s);return s;}}),get reads(){return reads;},get receipt(){return receipt;}};}
const previous=execFileSync('git',['show',retained.candidate+':qa/native-linux-chord380/readiness.mjs'],{encoding:'utf8'});
const historicalFunction=vm.runInNewContext(previous.slice(previous.indexOf('const usable=')).replace('export async function','async function')+';awaitCompleteUI',{assert,UI_SOURCE,structuredClone});
const old=run(historicalFunction,s=>s.url='tauri://changed-context/other.html');await old.execute();assert.equal(old.reads,4);assert.equal(old.receipt.uiReadiness.status,'complete-two-stable-observations','Preserve actual old failure as reproduced, never retroactive PASS');
const contextMutants={
 url:s=>s.url='tauri://changed-context/other.html',
 session:s=>s.binding.session='other-session',pid:s=>s.binding.pid++,source:s=>s.binding.source.commit='0'.repeat(40),payload:s=>s.binding.source.payloadSha256='0'.repeat(64),
 nativeLost:s=>s.native=false,documentNavigationSameURL:s=>s.documentContext.timeOrigin++,documentRootLost:s=>s.documentContext.rootConnected=false,documentContextMissing:s=>delete s.documentContext,documentReload:s=>s.readyState='loading',
 selectedOtherTab:s=>{s.tab={...good.tab,kind:'start',id:'other'};s.tabCount=1;},otherPane:s=>s.pane={...good.pane,id:'other'},
};
for(const [name,change]of Object.entries(contextMutants)){
 const test=run(awaitCompleteUI,change);await assert.rejects(test.execute(),/identity|context/,name);assert.equal(test.reads,2,name+' must STOP at the actual changed observation, never return to old UI');assert.equal(test.receipt.uiReadiness.status,'failed');assert.equal(test.receipt.uiReadiness.last.snapshot.namebox.count,0);assert.equal(test.receipt.uiReadiness.last.at,1150);assert.equal(test.receipt.uiReadiness.deadline,2000);
}
// Missing controls alone do not prove navigation: same locked native/document
// context may finish loading within the one old clock, restarting only stability.
const unchanged=run(awaitCompleteUI,()=>{});await unchanged.execute();assert.equal(unchanged.reads,4);assert.equal(unchanged.receipt.uiReadiness.finished,1450);assert.equal(unchanged.receipt.uiReadiness.status,'complete-two-stable-observations');
console.log(JSON.stringify({status:'PASS_ACTUAL_CONTEXT_GAP_REGRESSION_OFFLINE',historicalActual4eaeCounterexampleStillReproduced:true,currentMissingPaneChangedContextTerminalAtRead2:Object.keys(contextMutants),unchangedContextMissingControlsAllowedInsideOriginalClock:true,nativeExecuted:false}));
