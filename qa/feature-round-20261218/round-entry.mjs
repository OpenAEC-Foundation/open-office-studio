/** Fixed owned envelope for the whole round, including its pre/post verifier awaits. */
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {loadPlan} from './plan.mjs';
import {checkClock} from './authority.mjs';
import {superviseOwnCommand} from './own-command.mjs';
const ownQaRoot=path.resolve(fileURLToPath(new URL('../..',import.meta.url)));
export function roundSpec(appRoot,qaRoot,plan,env=process.env){
 assert(path.isAbsolute(appRoot)&&path.isAbsolute(qaRoot));assert(Number.isFinite(plan.workEndMs));
 return{command:process.execPath,args:[path.join(qaRoot,'qa/feature-round-20261218/select-control.mjs'),'--run',appRoot],cwd:appRoot,
  env:{...env,FEATURE_ROUND_ENTRY_PID:String(process.pid)},deadlineEpochMs:plan.workEndMs,
  receiptPath:path.join(qaRoot,'.local/feature-round-parent/round-supervisor.json'),
  metadata:{kind:'whole-synthetic-select-control',caseKind:plan.caseKind,firstStepAtMs:plan.firstStepAtMs,workEndMs:plan.workEndMs,cleanupEndMs:plan.cleanupEndMs,uploadEndMs:plan.uploadEndMs,source:plan.request.appSource,qaSource:plan.request.qaSource,requestSha256:plan.requestSha256}};
}
export function validateRoundExit(result,plan){
 assert.equal(result.deadlineEpochMs,plan.workEndMs,'Original work deadline must be retained');
 assert.equal(result.status,'PASS','Whole round failed or exceeded its original deadline');
 assert.equal(result.ownedRootExitObserved,true,'Owned main exit must be observed');
 assert.equal(result.timedOut,false);assert.equal(result.signal,null);assert.notEqual(result.cleanupUnconfirmed,true);
 assert(result.finishedEpochMs<plan.workEndMs,'Main exit must precede original work deadline');
}
export async function superviseRound(appRoot,qaRoot,plan,env=process.env){
 const spec=roundSpec(appRoot,qaRoot,plan,env);
 mkdirSync(path.dirname(spec.receiptPath),{recursive:true});
 const result=await superviseOwnCommand(spec);validateRoundExit(result,plan);return result;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 assert.equal(process.argv[2],'--run','DISABLED: explicit --run/root allocation required');assert.equal(process.argv.length,4);
 const plan=loadPlan();checkClock(plan,{minimumMs:19*60000+10000});
 const result=await superviseRound(path.resolve(process.argv[3]),ownQaRoot,plan);
 console.log(JSON.stringify({status:result.status,ownedRootExitObserved:result.ownedRootExitObserved,receipt:roundSpec(path.resolve(process.argv[3]),ownQaRoot,plan).receiptPath}));
}
