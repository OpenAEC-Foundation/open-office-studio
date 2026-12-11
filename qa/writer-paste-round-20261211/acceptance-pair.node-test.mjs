import test from 'node:test';
import assert from 'node:assert/strict';
import {runReviewedAcceptanceCases} from './run.mjs';
const passed={status:'passed',cleanup:{contextsClosed:true,cdpSessionsDetached:true}};
function fixture(){
  const browser={},budget={expiresAt:12345,checks:0,check(){this.checks++;}},allocation={source:'a'.repeat(40),tree:'b'.repeat(40),deadlineMs:12500};
  return {args433:{browser,budget,allocation:{...allocation}},args435:{browser,budget,allocation:{...allocation}}};
}
test('both actual acceptance calls preserve one budget, identity and deadline',async()=>{
  const f=fixture(),calls=[];const result=await runReviewedAcceptanceCases({...f,run433:async a=>{calls.push(['433',a]);return passed;},run435:async a=>{calls.push(['435',a]);return {status:'passed',cleanup:{contextsClosed:true}};}});
  assert.deepEqual(calls.map(x=>x[0]),['433','435']);assert.equal(calls[0][1].budget,calls[1][1].budget);assert.equal(f.args433.budget.expiresAt,12345);assert.equal(f.args433.budget.checks,2);assert.equal(result.intent,passed);
});
test('first consumer error is retained and range case never starts',async()=>{
  const error=new Error('original intent/delivery failure');let second=0;
  await assert.rejects(runReviewedAcceptanceCases({...fixture(),run433:async()=>{throw error;},run435:async()=>{second++;return passed;}}),e=>e===error);assert.equal(second,0);
});
test('invalid first result and missing CDP cleanup cannot activate range case',async()=>{
  for(const first of [{status:'failed',cleanup:passed.cleanup},{status:'passed',cleanup:{contextsClosed:true}}]){
    let second=0;await assert.rejects(runReviewedAcceptanceCases({...fixture(),run433:async()=>first,run435:async()=>{second++;return passed;}}));assert.equal(second,0);
  }
});
test('second range failure remains terminal without retry or promotion',async()=>{
  let first=0,second=0;await assert.rejects(runReviewedAcceptanceCases({...fixture(),run433:async()=>{first++;return passed;},run435:async()=>{second++;return {status:'failed',cleanup:{contextsClosed:true}};}}));assert.equal(first,1);assert.equal(second,1);
});
test('original clock expiry between cases prevents any further consumer input',async()=>{
  const f=fixture();let second=0;f.args433.budget.check=function(){if(++this.checks===2)throw Error('expired original clock');};
  await assert.rejects(runReviewedAcceptanceCases({...f,run433:async()=>passed,run435:async()=>{second++;return passed;}}),/expired original clock/);assert.equal(second,0);assert.equal(f.args433.budget.expiresAt,12345);
});
