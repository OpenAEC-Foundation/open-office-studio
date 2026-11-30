import assert from 'node:assert/strict';
/** Shared job clock. No new stage/consumer start time can extend these boundaries. */
export function validateGlobalDeadlines(d,now=Date.now()){
  for(const key of ['jobStartEpochMs','workDeadlineEpochMs','cleanupDeadlineEpochMs','uploadDeadlineEpochMs'])assert(Number.isSafeInteger(d?.[key])&&d[key]>0,'Missing global deadline '+key);
  assert.equal(d.workDeadlineEpochMs,d.jobStartEpochMs+17*60000,'Work must stop at shared job start +17 minutes');
  assert.equal(d.cleanupDeadlineEpochMs,d.jobStartEpochMs+19*60000,'Cleanup must stop at shared job start +19 minutes');
  assert.equal(d.uploadDeadlineEpochMs,d.jobStartEpochMs+20*60000,'Upload must stop at shared job start +20 minutes');
  assert(d.jobStartEpochMs<=now,'Shared job start cannot be moved into the future');
  assert(now<d.workDeadlineEpochMs,'Global browser work deadline already expired');return d;
}
export function globalBudget(deadlines,{now=Date.now,stageStopAtMs=deadlines.workDeadlineEpochMs,workHandoffMs=0,cleanupReserveMs=0}={}){
  validateGlobalDeadlines(deadlines,now());
  const fixed=Object.freeze({...deadlines});
  assert(Number.isSafeInteger(stageStopAtMs)&&stageStopAtMs<=fixed.workDeadlineEpochMs&&stageStopAtMs>fixed.jobStartEpochMs,'Phase may only shorten the original work clock');
  assert(Number.isSafeInteger(workHandoffMs)&&workHandoffMs>=0&&Number.isSafeInteger(cleanupReserveMs)&&cleanupReserveMs>=0);
  const effective=Object.freeze({workStopAtMs:stageStopAtMs-workHandoffMs,cleanupStopAtMs:fixed.cleanupDeadlineEpochMs-cleanupReserveMs,uploadStopAtMs:fixed.uploadDeadlineEpochMs});
  assert(effective.workStopAtMs>now()&&effective.cleanupStopAtMs>effective.workStopAtMs,'No work time remains before supervisor handoff');
  let currentPhase='work';
  const failures=[];
  function timeout(phase,max=Infinity){
    assert(['work','cleanup'].includes(phase));
    if(phase==='work')assert.equal(currentPhase,'work','No new work during cleanup');
    const end=phase==='work'?effective.workStopAtMs:effective.cleanupStopAtMs;
    const remaining=end-now();assert(remaining>0,`Global ${phase} deadline expired`);return Math.max(1,Math.min(max,remaining));
  }
  async function run(phase,label,operation,max=Infinity){
    const ms=timeout(phase,max);let timer;
    const expired=new Promise((_,no)=>{timer=setTimeout(()=>{const error=Error(`Global ${phase} deadline: ${label}`);failures.push({phase,label,at:now()});no(error);},ms);});
    try{return await Promise.race([Promise.resolve().then(()=>operation(ms)),expired]);}finally{clearTimeout(timer);}
  }
  return {deadlines:fixed,effective,failures,beginCleanup:()=>{currentPhase='cleanup';},workTimeout:max=>timeout('work',max),cleanupTimeout:max=>timeout('cleanup',max),work:(label,op,max)=>run('work',label,op,max),cleanup:(label,op,max)=>run('cleanup',label,op,max)};
}
