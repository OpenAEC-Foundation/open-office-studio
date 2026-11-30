import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createInteractionBudget,assertFreshProcess} from './windows-c2-combination-budget-20261130.mjs';

test('absolute deadline aborts an unresolved operation and its shared signal',async()=>{
  let aborted=false;const b=createInteractionBudget(25,{onExpire:()=>{aborted=true;}});
  try {
    await assert.rejects(b.run(()=>new Promise(()=>{})),/Absolute interaction deadline/);
    assert(aborted&&b.signal.aborted);
    assert.throws(()=>b.timeout(90000),/deadline/);
    assert.throws(()=>b.run(()=>assert.fail('No new operation after deadline')),/deadline/);
  } finally {b.dispose();}
});
test('remaining time caps long external waits',async()=>{
  const b=createInteractionBudget(50);
  try {assert(b.timeout(90000)<=50);assert(b.timeout(30000)<=50);}finally{b.dispose();}
});
test('new-process guard rejects reused PID, stale lifetime and incomplete prior exit',()=>{
  const prior={pid:1,exit:{code:0,at:100}};
  assert.doesNotThrow(()=>assertFreshProcess(prior,{pid:2,nativeStartedAt:101}));
  assert.throws(()=>assertFreshProcess(prior,{pid:1,nativeStartedAt:101}));
  assert.throws(()=>assertFreshProcess(prior,{pid:2,nativeStartedAt:99}));
  assert.throws(()=>assertFreshProcess({pid:1,exit:{code:null,at:100}},{pid:2,nativeStartedAt:101}));
});
