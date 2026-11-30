import {test} from 'node:test';
import assert from 'node:assert/strict';
import {diagnoseBookmarkCoordinates} from './bookmark-coordinate-diagnosis-20261130.mjs';
test('table-prefix raw coordinate explains old native index4; adjusted/order/cell controls give5',async()=>{
  const r=await diagnoseBookmarkCoordinates();
  assert.deepEqual(r.results.map(x=>x.insertion.actualOffset),[4,5,5,5]);
  assert.equal(r.results[0].paragraphSpan.length,r.results[0].visibleTextLength+1);
  assert.equal(r.results[0].segments[0].embedKind,'table');
  assert.equal(r.results[2].paragraphSpan.length,r.results[2].visibleTextLength);
  assert.equal(r.results[3].segments[0].kind,'text');
});
