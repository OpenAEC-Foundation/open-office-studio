import test from 'node:test';
import assert from 'node:assert/strict';
import {kernelAllocation} from './tekstkern-proefguard.mjs';
const valid={now:Date.parse('2026-12-10T12:00:00Z'),source:'a'.repeat(40),actualSource:'a'.repeat(40),
  stop:'2026-12-10T14:35:00Z',event:'workflow_dispatch',attempt:'1',actor:'jungle-diff',ref:'refs/heads/codex/writer-perf-kernel-20261210'};
test('one bounded source allocates 45 minutes and preserves ten minutes after a capped checkout',()=>{
  const p=kernelAllocation(valid);assert.equal(p.workEndUTC,'2026-12-10T12:45:00.000Z');assert.equal(p.cleanupMinutes,10);assert.equal(p.checkoutCapMinutes,5);
  assert.equal(p.vendorReplacement,false);assert.equal(p.publication,false);
  assert.doesNotThrow(()=>kernelAllocation({...valid,now:Date.parse('2026-12-10T13:40:00Z')}));
});
test('wrong authority, source, date and missing full reserve fail before a build',()=>{
  for(const delta of [{source:'x'},{source:undefined},{actualSource:'b'.repeat(40)},{event:'push'},{attempt:'2'},
    {actor:'other'},{ref:'refs/heads/main'},{stop:'2026-12-10T14:45:00Z'},{stop:'2026-12-11T14:35:00Z'},
    {now:NaN},{now:Date.parse('2026-12-09T12:00:00Z')},{now:Date.parse('2026-12-10T13:40:00.001Z')},
    {now:Date.parse('2026-12-10T14:35:00Z')}])assert.throws(()=>kernelAllocation({...valid,...delta}),JSON.stringify(delta));
});
