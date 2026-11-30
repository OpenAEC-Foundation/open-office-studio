import assert from 'node:assert/strict';

export const ARMS=['fast','owner-observed','fast','owner-observed'];
export function validateSavePlan(plan) {
  assert.deepEqual(plan.arms,ARMS,'Freeze arm order before execution');
  assert.equal(plan.maxInteractionMs,600000);assert.equal(plan.stopOnFirstDeviation,true);
  assert.equal(plan.sharedFixture,true);assert.equal(plan.sharedPrivateProfile,true);
  assert.equal(plan.saveAsAutofill,false);assert.equal(plan.productChanges,false);
  assert.match(plan.templateSha256,/^[a-f0-9]{64}$/);
  assert.equal(plan.applicationCommit,'55f303a170221ff518917cf0129149d9de842b42');
  return plan;
}
export function assertArmReceipt(arm,receipt) {
  assert(ARMS.includes(arm));
  const {inputStartedAt,terminalAt,ownerStartedAt,ownerEndedAt}=receipt;
  assert([inputStartedAt,terminalAt,ownerStartedAt,ownerEndedAt].every(Number.isFinite),'Missing timestamps are inconclusive, never a causal result');
  assert(ownerEndedAt>=ownerStartedAt&&terminalAt>=inputStartedAt);
  if(arm==='fast')assert(ownerStartedAt>=terminalAt,'Fast arm must not await the owner query before input/save terminal');
  else assert(ownerEndedAt<=inputStartedAt,'Observed arm must finish owner query before input');
}
