import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {roundSpec,superviseRound,validateRoundExit} from './round-entry.mjs';
import {retainEntryFixture} from './entry-fixture-proof.mjs';
const root=fs.realpathSync(path.resolve(fileURLToPath(new URL('../..',import.meta.url))));
function plan(end){return{firstStepAtMs:end-35*60000,workEndMs:end,cleanupEndMs:end+5*60000,uploadEndMs:end+8*60000,requestSha256:'c'.repeat(64),request:{appSource:'a'.repeat(40),qaSource:'b'.repeat(40)}};}
const alive=pid=>{try{process.kill(pid,0);return true;}catch(e){if(e.code==='ESRCH')return false;throw e;}};
async function fixture(mode){const tempParent=fs.realpathSync(os.tmpdir()),temp=fs.realpathSync(fs.mkdtempSync(path.join(tempParent,'feature-round-envelope-'))),dir=path.join(temp,'qa/feature-round-20261218');fs.mkdirSync(dir,{recursive:true});let receipt,fixtureError;
 try{
  const body=`import fs from 'node:fs';import path from 'node:path';if(process.env.FEATURE_ROUND_ENTRY_PID!==String(process.ppid))throw Error('wrong owner');if(process.argv[2]!=='--run'||process.argv[3]!==process.cwd())throw Error('wrong fixed args');fs.writeFileSync('phase.json',JSON.stringify({pid:process.pid,parent:process.ppid,mode:${JSON.stringify(mode)}}));console.log(${JSON.stringify(mode)});${mode==='pass'?'process.exit(0);':mode==='exit-failure'?'process.exit(7);':"setInterval(()=>{},1000);await new Promise(()=>{});"}`;
  fs.writeFileSync(path.join(dir,'select-control.mjs'),body);
  const p=plan(Date.now()+7000),spec=roundSpec(temp,temp,p);assert.equal(spec.deadlineEpochMs,p.workEndMs);assert.deepEqual(spec.args,[path.join(dir,'select-control.mjs'),'--run',temp]);
  if(mode==='pass')await superviseRound(temp,temp,p);else await assert.rejects(superviseRound(temp,temp,p));
  receipt=JSON.parse(fs.readFileSync(spec.receiptPath));assert.equal(receipt.deadlineEpochMs,p.workEndMs);assert.equal(receipt.firstStepAtMs,p.firstStepAtMs);assert.equal(receipt.cleanupEndMs,p.cleanupEndMs);assert.equal(receipt.uploadEndMs,p.uploadEndMs);assert.equal(receipt.ownedRootExitObserved,true);assert.equal(alive(receipt.ownedChildPid),false);assert(receipt.finishedEpochMs<p.workEndMs);
  const phase=JSON.parse(fs.readFileSync(path.join(temp,'phase.json')));assert.equal(phase.pid,receipt.ownedChildPid);assert.equal(phase.mode,mode);
  assert.equal(fs.readFileSync(spec.receiptPath+'.stdout','utf8').trim(),mode);
  if(mode==='pass'){assert.equal(receipt.status,'PASS');assert.equal(receipt.timedOut,false);assert.equal(receipt.exitCode,0);assert.equal(receipt.signal,null);}
  else if(mode==='exit-failure'){assert.equal(receipt.status,'FAIL');assert.equal(receipt.timedOut,false);assert.equal(receipt.exitCode,7);}
  else{assert.equal(receipt.status,'TIMEOUT');assert.equal(receipt.timedOut,true);assert(receipt.kill);assert.notEqual(receipt.status,'PASS');}
  return receipt;
 }catch(error){fixtureError=error;throw error;}finally{
  let retentionError;try{retainEntryFixture(root,mode,path.join(temp,'.local/feature-round-parent/round-supervisor.json'),path.join(temp,'phase.json'),fixtureError);}catch(retainError){retentionError=retainError;if(fixtureError)console.error('Fixture evidence retention error:',retainError.stack??String(retainError));}
  if(receipt?.ownedChildPid&&alive(receipt.ownedChildPid))process.kill(receipt.ownedChildPid,'SIGKILL');
  assert.equal(fs.realpathSync(path.dirname(temp)),tempParent);assert(path.basename(temp).startsWith('feature-round-envelope-'));fs.rmSync(temp,{recursive:true,force:true});if(retentionError&&!fixtureError)throw retentionError;
 }
}
test('Actual owned entry observes normal child exit and preserves original deadline/reserves',async()=>{await fixture('pass');});
test('Actual pre-route verifier-position hang is killed, retained TIMEOUT, own root gone',async()=>{await fixture('before-route-wait');});
test('Actual post-route verifier-position hang is killed, retained TIMEOUT, own root gone',async()=>{await fixture('after-route-wait');});
test('Actual child nonzero exit is retained and rejected without timeout/pass promotion',async()=>{await fixture('exit-failure');});
test('Exit acceptance rejects changed deadline, unobserved, signalled, late or cleanup-unconfirmed receipt',()=>{const p=plan(Date.now()+10000),good={deadlineEpochMs:p.workEndMs,status:'PASS',ownedRootExitObserved:true,timedOut:false,signal:null,finishedEpochMs:p.workEndMs-100};validateRoundExit(good,p);for(const delta of[{deadlineEpochMs:p.workEndMs+1},{ownedRootExitObserved:false},{timedOut:true},{signal:'SIGTERM'},{finishedEpochMs:p.workEndMs},{cleanupUnconfirmed:true},{status:'TIMEOUT'}])assert.throws(()=>validateRoundExit({...good,...delta},p));});
test('Entry import/default CLI has no execution authority',()=>{const p=spawnSync(process.execPath,['qa/feature-round-20261218/round-entry.mjs'],{cwd:root,encoding:'utf8'});assert.notEqual(p.status,0);assert(p.stderr.includes('DISABLED'));});
