/** Existing reviewed own-child controller; no inherited request/CLI authority. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
const hash = data => createHash("sha256").update(data).digest("hex");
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

