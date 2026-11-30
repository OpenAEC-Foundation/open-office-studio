/** External hard stop for only the Node process/tree created by this controller. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn,spawnSync } from 'node:child_process';
import { fileURLToPath,pathToFileURL } from 'node:url';
import { hash,QA_ROOT } from './office-contract.mjs';
export function validateAllocation(r,now=Date.now()){
  assert(Number.isSafeInteger(r.allocationStartEpochMs)&&Number.isSafeInteger(r.deadlineEpochMs));
  assert(r.allocationStartEpochMs<=now&&r.deadlineEpochMs>now+10000,'Expired or not-yet-started allocation');
  assert(r.deadlineEpochMs-r.allocationStartEpochMs<=(r.mode==='suite-core'?600000:900000)&&r.deadlineEpochMs>r.allocationStartEpochMs,'No per-phase budget uplift');
}
const atomic=(file,value)=>{const temp=file+'.tmp';fs.writeFileSync(temp,JSON.stringify(value,null,2)+'\n');fs.renameSync(temp,file);};
function killOwnedTree(child){
  // PID comes exclusively from this spawn(), never from input/another chat.
  if(child.exitCode!==null||child.signalCode!==null)return {alreadyExited:true};
  if(process.platform==='win32'){
    const exe=path.join(process.env.SystemRoot??'C:/Windows','System32','taskkill.exe');
    const result=spawnSync(exe,['/PID',String(child.pid),'/T','/F'],{windowsHide:true,encoding:'utf8',timeout:3000});
    return {method:'own child PID tree',status:result.status,error:result.error?String(result.error):null,stdout:result.stdout,stderr:result.stderr};
  }
  try{process.kill(-child.pid,'SIGKILL');return {method:'own detached process group',requested:true};}
  catch(error){return {method:'own detached process group',error:String(error)};}
}
export function superviseOwnCommand({command,args,cwd,env,deadlineEpochMs,receiptPath,cleanupReserveMs=5000,metadata={}}){
  assert(deadlineEpochMs>Date.now()+cleanupReserveMs);assert(!fs.existsSync(receiptPath),'Never overwrite a supervisor witness');
  const state={...metadata,status:'STARTING',supervisorPid:process.pid,deadlineEpochMs,startedEpochMs:Date.now(),ownedChildPid:null,timedOut:false};atomic(receiptPath,state);
  const stdoutFile=receiptPath+'.stdout',stderrFile=receiptPath+'.stderr',stdout=fs.openSync(stdoutFile,'wx'),stderr=fs.openSync(stderrFile,'wx');
  const child=spawn(command,args,{cwd,env,windowsHide:true,detached:process.platform!=='win32',stdio:['ignore',stdout,stderr]});fs.closeSync(stdout);fs.closeSync(stderr);
  state.ownedChildPid=child.pid??null;state.status='RUNNING';atomic(receiptPath,state);
  return new Promise(resolve=>{
    let finished=false,rootExited=false;
    const finish=(code,signal,error)=>{
      if(finished)return;finished=true;clearTimeout(stopTimer);clearTimeout(resolveTimer);
      state.exitCode=code;state.signal=signal;state.error=error?String(error):null;state.ownedRootExitObserved=rootExited;
      state.status=state.timedOut?'TIMEOUT':code===0?'PASS':'FAIL';state.finishedEpochMs=Date.now();
      state.stdoutSha256=hash(fs.readFileSync(stdoutFile));state.stderrSha256=hash(fs.readFileSync(stderrFile));atomic(receiptPath,state);child.unref();resolve(state);
    };
    const stopTimer=setTimeout(()=>{
      state.timedOut=true;state.status='TIMEOUT_STOPPING_OWN_TREE';state.stopEpochMs=Date.now();atomic(receiptPath,state);
      state.kill=killOwnedTree(child);atomic(receiptPath,state);
    },Math.max(0,deadlineEpochMs-Date.now()-cleanupReserveMs));
    const resolveTimer=setTimeout(()=>{state.cleanupUnconfirmed=!rootExited;finish(child.exitCode,child.signalCode,'Absolute supervisor deadline reached');},Math.max(0,deadlineEpochMs-Date.now()-250));
    child.once('error',error=>finish(null,null,error));
    child.once('exit',(code,signal)=>{rootExited=true;finish(code,signal);});
  });
}
async function main(){
  const [phase,requestFile,requestSha256]=process.argv.slice(2);assert(['produce-five','consume-five','consume-suite'].includes(phase));
  const bytes=fs.readFileSync(requestFile);assert.equal(hash(bytes),requestSha256);const r=JSON.parse(bytes);assert.equal(r.executionApproved,true);validateAllocation(r);assert.equal(r.mode,phase==='consume-suite'?'suite-core':'standalone-five');
  const out=path.resolve(r.repo,r.supervisorDir),relative=path.relative(r.repo,out).replaceAll(path.sep,'/');assert(relative.startsWith('.local/')&&!relative.includes('..'));
  fs.mkdirSync(out,{recursive:true});const allocationFile=path.join(out,'allocation.json'),allocation={source:r.source,qaCommit:r.qaCommit,mode:r.mode,allocationStartEpochMs:r.allocationStartEpochMs,deadlineEpochMs:r.deadlineEpochMs};
  if(fs.existsSync(allocationFile))assert.deepEqual(JSON.parse(fs.readFileSync(allocationFile)),allocation);else atomic(allocationFile,allocation);
  const receiptPath=path.join(out,phase+'.supervisor.json'),controllerPath=path.join(out,phase+'.controller.json'),entry=path.join(path.dirname(fileURLToPath(import.meta.url)),phase==='produce-five'?'producer.mjs':'run-hosted.mjs');
  assert(!fs.existsSync(receiptPath)&&!fs.existsSync(controllerPath),'Never retry or overwrite a phase');
  atomic(controllerPath,{...allocation,phase,status:'VERIFYING_QA_AND_SOURCE',pid:process.pid});
  // This timer is outside the potentially hung child/finally. It also bounds
  // a stalled kill/exit observation in this controller. Timeout bytes are saved first.
  const hardExit=setTimeout(()=>{const state=fs.existsSync(receiptPath)?JSON.parse(fs.readFileSync(receiptPath)):{...allocation};state.status='HARD_SUPERVISOR_EXIT';state.cleanupUnconfirmed=true;state.hardExitEpochMs=Date.now();atomic(controllerPath,state);process.exit(124);},Math.max(0,r.deadlineEpochMs-Date.now()));
  try{
    // Keep Git/source inventories and all their possible waits in the child,
    // under this external stop. The reviewed request pins this controller's
    // exact bytes; each child verifies all copied Q files plus clean app C
    // before any build, server or browser starts.
    assert.equal(hash(fs.readFileSync(fileURLToPath(import.meta.url))),r.qaFileSha256[QA_ROOT+'supervisor.mjs']);
    const result=await superviseOwnCommand({command:process.execPath,args:[entry,requestFile,requestSha256],cwd:r.repo,env:{...process.env,OOS_HOSTED_C2_SUPERVISED:'1',OOS_HOSTED_C2_DEADLINE_MS:String(r.deadlineEpochMs),OOS_HOSTED_C2_PARENT_PID:String(process.pid)},deadlineEpochMs:r.deadlineEpochMs,receiptPath,metadata:{...allocation,phase,requestSha256,actualSupervisorSha256:hash(fs.readFileSync(fileURLToPath(import.meta.url)))}});
    atomic(controllerPath,{...result,controllerFinishedEpochMs:Date.now()});
    process.exitCode=result.status==='PASS'?0:result.timedOut?124:1;console.log(JSON.stringify(result));
    // Do not rely on a hung child's finally, inherited stream or server handle
    // becoming idle. The exact own tree has already been stopped above.
    if(result.timedOut)process.exit(124);
  }finally{clearTimeout(hardExit);}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)await main();
