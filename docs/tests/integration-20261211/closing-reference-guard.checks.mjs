import {test} from 'node:test';
import assert from 'node:assert/strict';
import {assertClosingReferences} from './closing-reference-guard.mjs';
test('only the deliberately intended GitHub closing set is accepted',()=>{
  assert.doesNotThrow(()=>assertClosingReferences([],[]));
  assert.doesNotThrow(()=>assertClosingReferences([435,433],[433,435]));
  assert.throws(()=>assertClosingReferences([366,433,435],[]));
  assert.throws(()=>assertClosingReferences([433],[433,435]));
  assert.throws(()=>assertClosingReferences([433,435,403],[433,435]));
  assert.throws(()=>assertClosingReferences([433,433],[433]));
  assert.throws(()=>assertClosingReferences(['433'],[433]));
  assert.throws(()=>assertClosingReferences([],[],true));
});
