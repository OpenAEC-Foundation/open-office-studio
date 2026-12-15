import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {roundSpec,superviseRound,validateRoundExit} from './round-entry.mjs';
const root=path.resolve(fileURLToPath(new URL('../..',import.meta.url)));
function plan(end){return{firstStepAtMs:end-35*60000,workEndMs:end,cleanupEndMs:end+5*60000,uploadEndMs:end+8*60000,requestSha256:'c'.repeat(64),request:{appSource:'a'.repeat(40),qaSource:'b'.repeat(40)}};}
const alive=pid=>{try{process.kill(pid,0);return true;}catch(e){if(e.code==='ESRCH')return false;throw e;}};
test('Whole-round watchdog receipt and streams are inside the actual uploaded parent folder',()=>{const spec=roundSpec(root,root,plan(Date.now()+10000)),relative=path.relative(root,path.dirname(spec.receiptPath)).split(path.sep).join('/'),workflow=fs.readFileSync(path.join(root,'.github/workflows/office-tab-focus.yml'),'utf8').replace(/\r\n/g,'\n');assert.equal(relative,'.local/presentation-layout-parent');assert(workflow.includes('.local/control/'+relative+'/'));assert(spec.receiptPath.endsWith('round-supervisor.json'));});
async function fixture(mode){const temp=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'layout-round-envelope-'))),dir=path.join(temp,'qa/presentation-layout-round-20261215');fs.mkdirSync(dir,{recursive:true});let receipt;
 try{
  const body=`import fs from 'node:fs';import path from 'node:path';if(process.env.LAYOUT_ROUND_ENTRY_PID!==String(process.ppid))throw Error('wrong owner');if(process.argv[2]!=='--run'||process.argv[3]!==process.cwd())throw Error('wrong fixed args');fs.writeFileSync('phase.json',JSON.stringify({pid:process.pid,parent:process.ppid,mode:${JSON.stringify(mode)}}));console.log(${JSON.stringify(mode)});${mode==='pass'?'process.exit(0);':mode==='exit-failure'?'process.exit(7);':"setInterval(()=>{},1000);await new Promise(()=>{});"}`;
  fs.writeFileSync(path.join(dir,'run.mjs'),body);
  const p=plan(Date.now()+7000),spec=roundSpec(temp,temp,p);assert.equal(spec.deadlineEpochMs,p.workEndMs);assert.deepEqual(spec.args,[path.join(dir,'run.mjs'),'--run',temp]);
  if(mode==='pass')await superviseRound(temp,temp,p);else await assert.rejects(superviseRound(temp,temp,p));
  receipt=JSON.parse(fs.readFileSync(spec.receiptPath));assert.equal(receipt.deadlineEpochMs,p.workEndMs);assert.equal(receipt.firstStepAtMs,p.firstStepAtMs);assert.equal(receipt.cleanupEndMs,p.cleanupEndMs);assert.equal(receipt.uploadEndMs,p.uploadEndMs);assert.equal(receipt.ownedRootExitObserved,true);assert.equal(alive(receipt.ownedChildPid),false);assert(receipt.finishedEpochMs<p.workEndMs);
  const phase=JSON.parse(fs.readFileSync(path.join(temp,'phase.json')));assert.equal(phase.pid,receipt.ownedChildPid);assert.equal(phase.mode,mode);
  assert.equal(fs.readFileSync(spec.receiptPath+'.stdout','utf8').trim(),mode);
  if(mode==='pass'){assert.equal(receipt.status,'PASS');assert.equal(receipt.timedOut,false);assert.equal(receipt.exitCode,0);assert.equal(receipt.signal,null);}
  else if(mode==='exit-failure'){assert.equal(receipt.status,'FAIL');assert.equal(receipt.timedOut,false);assert.equal(receipt.exitCode,7);}
  else{assert.equal(receipt.status,'TIMEOUT');assert.equal(receipt.timedOut,true);assert(receipt.kill);assert.notEqual(receipt.status,'PASS');}
  return receipt;
 }finally{
  if(receipt?.ownedChildPid&&alive(receipt.ownedChildPid))process.kill(receipt.ownedChildPid,'SIGKILL');
  assert.equal(path.dirname(temp),fs.realpathSync(os.tmpdir()));assert(path.basename(temp).startsWith('layout-round-envelope-'));fs.rmSync(temp,{recursive:true,force:true});
 }
}
test('Actual owned entry observes normal child exit and preserves original deadline/reserves',async()=>{await fixture('pass');});
test('Actual pre-route verifier-position hang is killed, retained TIMEOUT, own root gone',async()=>{await fixture('before-route-wait');});
test('Actual post-route verifier-position hang is killed, retained TIMEOUT, own root gone',async()=>{await fixture('after-route-wait');});
test('Actual child nonzero exit is retained and rejected without timeout/pass promotion',async()=>{await fixture('exit-failure');});
test('Exit acceptance rejects changed deadline, unobserved, signalled, late or cleanup-unconfirmed receipt',()=>{const p=plan(Date.now()+10000),good={deadlineEpochMs:p.workEndMs,status:'PASS',ownedRootExitObserved:true,timedOut:false,signal:null,finishedEpochMs:p.workEndMs-100};validateRoundExit(good,p);for(const delta of[{deadlineEpochMs:p.workEndMs+1},{ownedRootExitObserved:false},{timedOut:true},{signal:'SIGTERM'},{finishedEpochMs:p.workEndMs},{cleanupUnconfirmed:true},{status:'TIMEOUT'}])assert.throws(()=>validateRoundExit({...good,...delta},p));});
test('Entry import/default CLI has no execution authority',()=>{const p=spawnSync(process.execPath,['qa/presentation-layout-round-20261215/round-entry.mjs'],{cwd:root,encoding:'utf8'});assert.notEqual(p.status,0);assert(p.stderr.includes('DISABLED'));});
