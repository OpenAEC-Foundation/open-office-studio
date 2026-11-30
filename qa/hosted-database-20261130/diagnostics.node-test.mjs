import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';
import { retainFailureEvidence } from './diagnostics.mjs';
const output=path.resolve('.local/database-failure-evidence-controls-'+Date.now());await fs.mkdir(output);
test('failure DOM/artifact retention continues after checkpoint error, preserving FAIL',async()=>{
  const calls=[],report={status:'FAIL',failure:'original synthetic failure'};
  const page={isClosed:()=>false,getByRole:()=>{calls.push('checkpoint');throw Error('synthetic checkpoint read failure');},content:async()=>{calls.push('dom');return '<html>synthetic only</html>';},screenshot:async()=>{calls.push('screenshot');return Buffer.from('MOCK_IMAGE_BYTES_NOT_REAL_PNG');}};
  await retainFailureEvidence(page,{syntheticDataOnly:true,output},report);assert.deepEqual(calls,['checkpoint','dom','screenshot']);assert.equal(report.status,'FAIL');assert.equal(report.failure,'original synthetic failure');assert.match(report.failureEvidence.checkpointError,/synthetic checkpoint/);assert.equal(await fs.readFile(report.failureEvidence.dom.file,'utf8'),'<html>synthetic only</html>');assert.equal(await fs.readFile(report.failureEvidence.png.file,'utf8'),'MOCK_IMAGE_BYTES_NOT_REAL_PNG');
});
test('closed page is explicitly unavailable, not a successful capture',async()=>{const report={};await retainFailureEvidence({isClosed:()=>true},{syntheticDataOnly:true,output},report);assert.deepEqual(report.failureEvidence,{unavailable:'Own page absent/closed'});});
test('non-synthetic failure capture is refused',async()=>assert.rejects(()=>retainFailureEvidence(null,{syntheticDataOnly:false,output},{})));
