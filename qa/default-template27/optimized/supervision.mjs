import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,realpath} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {validateGlobalDeadlines} from './budget.mjs';
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
/** D410's current protocol, still subject to its final source/hash review. */
export function validateSharedClock(request,raw,env=process.env,now=Date.now()){
  assert.equal(digest(raw),request.supervision.budgetSha256,'Shared clock bytes changed/reset');
  const clock=JSON.parse(raw);assert.equal(clock.schema,'chord380-absolute-budget-v2');assert.equal(clock.profile,'joint20');
  assert.deepEqual(clock.phaseCapsMs,{setup:360000,build:240000,consumers:360000,audit:60000});
  for(const [key,expected]of Object.entries({source:request.c2.source,tree:request.c2.tree,harnessSource:request.producer.source,harnessTree:request.producer.tree,runId:request.supervision.runId,attempt:request.supervision.attempt}))assert.equal(clock[key],expected,'Shared clock identity changed: '+key);
  assert.equal(clock.runId,env.GITHUB_RUN_ID);assert.equal(clock.attempt,env.GITHUB_RUN_ATTEMPT);
  const deadlines={jobStartEpochMs:clock.startedAtMs,workDeadlineEpochMs:clock.workStopAtMs,cleanupDeadlineEpochMs:clock.cleanupStopAtMs,uploadDeadlineEpochMs:clock.uploadStopAtMs};
  validateGlobalDeadlines(deadlines,now);assert.deepEqual(deadlines,request.deadlines,'Consumer may not create a replacement clock');
  const stageStopAtMs=Number(env.CHORD380_STAGE_STOP_AT_MS);assert(Number.isSafeInteger(stageStopAtMs)&&stageStopAtMs>now&&stageStopAtMs<=clock.workStopAtMs,'Supervisor phase stop missing/extended');
  assert.match(env.CHORD380_SCOPE??'',/^[a-f0-9]{32}$/,'Owned supervisor scope required');
  assert(env.GITHUB_WORKSPACE&&env.CHORD380_STAGE_STATE&&env.CHORD380_BUDGET,'Supervisor paths missing');
  assert.equal(resolve(env.CHORD380_BUDGET),resolve(env.GITHUB_WORKSPACE,'.chord380-supervisor/absolute-clock.json'));
  assert.equal(resolve(env.CHORD380_STAGE_STATE),resolve(env.GITHUB_WORKSPACE,'.chord380-supervisor/counter27-consumer.state.json'));
  return {clock,deadlines,stageStopAtMs,scope:env.CHORD380_SCOPE};
}
export async function readSharedClock(request){
  assert.equal(process.platform,'linux','Joint supervisor is Linux CI only');assert.equal(process.env.GITHUB_ACTIONS,'true');assert.equal(process.env.RUNNER_ENVIRONMENT,'github-hosted');
  assert(process.env.CHORD380_BUDGET,'No un-supervised consumer execution');
  const raw=await readFile(process.env.CHORD380_BUDGET),env={...process.env,GITHUB_WORKSPACE:await realpath(process.env.GITHUB_WORKSPACE)};
  const result=validateSharedClock(request,raw,env);
  assert.equal(await realpath(process.env.CHORD380_BUDGET),resolve(process.env.CHORD380_BUDGET),'Shared clock path must not alias another file');
  return result;
}
