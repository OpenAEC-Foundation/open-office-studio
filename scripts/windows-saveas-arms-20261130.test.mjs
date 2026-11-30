import {test} from 'node:test';
import assert from 'node:assert/strict';
import {assertArmReceipt,validateSavePlan,ARMS} from './windows-saveas-arms-20261130.mjs';

test('fast arm rejects a blocking owner query before the actual gesture',()=>{
  assert.throws(()=>assertArmReceipt('fast',{ownerStartedAt:1,ownerEndedAt:2,inputStartedAt:3,terminalAt:4}));
  assert.doesNotThrow(()=>assertArmReceipt('fast',{inputStartedAt:1,terminalAt:2,ownerStartedAt:3,ownerEndedAt:4}));
});
test('observed arm rejects a deferred owner query',()=>{
  assert.throws(()=>assertArmReceipt('owner-observed',{inputStartedAt:1,terminalAt:2,ownerStartedAt:3,ownerEndedAt:4}));
  assert.doesNotThrow(()=>assertArmReceipt('owner-observed',{ownerStartedAt:1,ownerEndedAt:2,inputStartedAt:3,terminalAt:4}));
});
test('lost timing evidence cannot establish an arm comparison',()=>{
  assert.throws(()=>assertArmReceipt('fast',{inputStartedAt:1,terminalAt:2}));
});
test('plan rejects arm swapping, different fixture/profile and weakened SaveAs policy',()=>{
  const p={arms:ARMS,maxInteractionMs:600000,stopOnFirstDeviation:true,sharedFixture:true,sharedPrivateProfile:true,saveAsAutofill:false,productChanges:false,templateSha256:'a'.repeat(64),applicationCommit:'55f303a170221ff518917cf0129149d9de842b42'};
  assert.doesNotThrow(()=>validateSavePlan(p));
  for(const delta of [{arms:[...ARMS].reverse()},{sharedFixture:false},{sharedPrivateProfile:false},{saveAsAutofill:true}])assert.throws(()=>validateSavePlan({...p,...delta}));
});
