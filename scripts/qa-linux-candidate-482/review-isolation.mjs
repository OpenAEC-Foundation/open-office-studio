/** Guard classification only; no actual product/save/lifecycle proof. */
import assert from 'node:assert/strict';
import {persistedMismatch,isolatedAfterClose} from './isolation.mjs';
const evidence={name:'synthetic-controller',expected:'',actual:{text:'woord',sha256:'a'.repeat(64),structuralZipXmlValidated:true},persistedChange:true,terminal:{clean:true,ready:true,dialog:false,intendedTab:true},savedPath:'controller.docx',actualXmlPath:'controller.xml'};
const normal={normalExit:true,exitCode:0,forwardedSignals:[]};
const mismatch=persistedMismatch(evidence);assert.equal(isolatedAfterClose(mismatch,normal).status,'failed-persisted-xml');
assert.throws(()=>persistedMismatch({...evidence,persistedChange:false}),'Expected XML timeout/unproven persist cannot be isolated');
for(const terminal of [{...evidence.terminal,clean:false},{...evidence.terminal,dialog:true},{...evidence.terminal,ready:false},{...evidence.terminal,intendedTab:false}])assert.throws(()=>persistedMismatch({...evidence,terminal}));
assert.throws(()=>persistedMismatch({...evidence,actual:{...evidence.actual,structuralZipXmlValidated:false}}));
assert.throws(()=>isolatedAfterClose(Error('expected XML timeout'),normal));
assert.throws(()=>isolatedAfterClose(mismatch,{...normal,normalExit:false,exitCode:-15}));
assert.throws(()=>isolatedAfterClose(mismatch,{...normal,forwardedSignals:[15]}));
console.log(JSON.stringify({status:'PASS synthetic isolation negatives only',unprovenPersistSaveAsDirtyInvalidZipTimeoutForcedCloseRejected:true,functionalMismatchRemainsFail:true,noNativeExecution:true}));
