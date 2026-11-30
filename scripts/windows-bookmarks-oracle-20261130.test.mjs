import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readBookmarkOracle,markerInsertion} from './windows-bookmarks-oracle-20261130.mjs';
const base='docs/tests/windows-bookmarks-diagnosis-20261130/';
test('independent retained fixture has paired body/table offset5 bookmarks',()=>{
  const s=readBookmarkOracle(readFileSync(base+'source.docx'));
  assert.equal(s.sha256,'b738970e9a07f801dfac273640a01e6d01840f8a69f65dfdf5a64baec226272d');
  assert.equal(s.body,'BODY target tail');assert.equal(s.cells[0],'CELL target tail');
  assert.deepEqual([s.bodyMark.start,s.bodyMark.end,s.cellMark.start,s.cellMark.end],[5,11,5,11]);
});
test('old native output independently classifies marker insertion at4, not5',()=>{
  const a=readBookmarkOracle(readFileSync(base+'source.docx')),b=readBookmarkOracle(readFileSync(base+'prior-offset4.docx'));
  assert.deepEqual(markerInsertion(a,b,'body','BODY_'),{actualOffset:4,expectedOffset:5,passed:false});
});
test('oracle rejects deleting the target or editing another story',()=>{
  const a=readBookmarkOracle(readFileSync(base+'source.docx'));
  assert.throws(()=>markerInsertion(a,{...a,body:'BODY BM_ tail'},'body','BM_'));
  assert.throws(()=>markerInsertion(a,{...a,body:'BODY BM_target tail',cells:['other',...a.cells.slice(1)]},'body','BM_'));
});
