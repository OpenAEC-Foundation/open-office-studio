import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { validateAllocation,superviseOwnCommand } from './supervisor.mjs';
import { assertSupervised } from './db-contract.mjs';
const root=path.resolve('.local/database-supervisor-controls-'+Date.now());fs.mkdirSync(root,{recursive:false});
test('one absolute fifteen-minute allocation; reject uplift/expired/future start',()=>{
  const now=Date.now();validateAllocation({allocationStartEpochMs:now,deadlineEpochMs:now+900000},now);
  for(const r of [{allocationStartEpochMs:now,deadlineEpochMs:now+900001},{allocationStartEpochMs:now,deadlineEpochMs:now-1},{allocationStartEpochMs:now+1,deadlineEpochMs:now+900000}])assert.throws(()=>validateAllocation(r,now));
});
test('direct unsupervised producer/consumer context is refused',()=>assert.throws(()=>assertSupervised({allocationStartEpochMs:Date.now(),deadlineEpochMs:Date.now()+900000})));
test('real own Node subprocess good/failure exits and original streams retained',async()=>{
  for(const code of [0,7]){
    const file=path.join(root,'exit-'+code+'.json');const r=await superviseOwnCommand({command:process.execPath,args:['-e',`console.log('original-out');console.error('original-err');process.exit(${code})`],cwd:process.cwd(),env:{...process.env},deadlineEpochMs:Date.now()+15000,cleanupReserveMs:3000,receiptPath:file});
    assert.equal(r.status,code===0?'PASS':'FAIL');assert.equal(r.exitCode,code);assert.equal(r.ownedRootExitObserved,true);assert.equal(fs.readFileSync(file+'.stdout','utf8').trim(),'original-out');assert.equal(fs.readFileSync(file+'.stderr','utf8').trim(),'original-err');
  }
});
test('hard outer stop terminates only own hung-finally parent/grandchild; pulse stays stopped',async()=>{
  const pulse=path.join(root,'grandchild-pulse.txt'),pidfile=path.join(root,'grandchild-pid.txt'),helper=path.join(root,'hung-parent.mjs');
  const grandchild=`require('node:fs').writeFileSync(${JSON.stringify(pidfile)},String(process.pid));setInterval(()=>require('node:fs').appendFileSync(${JSON.stringify(pulse)},'x'),30)`;
  fs.writeFileSync(helper,`import {spawn} from 'node:child_process';spawn(process.execPath,['-e',${JSON.stringify(grandchild)}],{windowsHide:true,stdio:'ignore'});try{await new Promise(()=>{});}finally{await new Promise(()=>{});}`);
  const deadline=Date.now()+6000,file=path.join(root,'timeout.json');const r=await superviseOwnCommand({command:process.execPath,args:[helper],cwd:process.cwd(),env:{...process.env},deadlineEpochMs:deadline,cleanupReserveMs:3000,receiptPath:file});
  assert.equal(r.status,'TIMEOUT');assert.equal(r.timedOut,true);assert(r.stopEpochMs<=deadline-2500);assert(r.finishedEpochMs<deadline);assert(fs.existsSync(pulse),'Grandchild actually ran');
  const bytes=fs.readFileSync(pulse);await new Promise(resolve=>setTimeout(resolve,350));assert.deepEqual(fs.readFileSync(pulse),bytes,'Actual owned grandchild no longer writes');
  const pid=Number(fs.readFileSync(pidfile,'utf8'));let alive=false;try{process.kill(pid,0);alive=true;}catch{}assert.equal(alive,false,'Own grandchild exited');
  assert.equal(JSON.parse(fs.readFileSync(file)).status,'TIMEOUT');
});
