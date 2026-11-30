/** A persisted functional mismatch can fail independently; uncertain state cannot. */
import assert from 'node:assert/strict';
export class SavedXmlMismatch extends Error {
 constructor(evidence){super('Persisted saved XML differs: '+evidence.name);this.name='SavedXmlMismatch';this.evidence=evidence;}
}
export function persistedMismatch(evidence){
 assert(evidence.persistedChange,'Unproven persistence is not isolatable');
 assert(evidence.terminal.clean&&evidence.terminal.ready&&!evidence.terminal.dialog&&evidence.terminal.intendedTab,'Unclear save terminal is not isolatable');
 assert(evidence.actual.structuralZipXmlValidated&&/^[a-f0-9]{64}$/.test(evidence.actual.sha256));
 assert(evidence.savedPath&&evidence.actualXmlPath&&evidence.expected!==evidence.actual.text);
 return new SavedXmlMismatch(evidence);
}
export function isolatedAfterClose(error,receipt){
 assert(error instanceof SavedXmlMismatch);
 assert(receipt.normalExit&&receipt.exitCode===0&&receipt.forwardedSignals.length===0,'Forced/unproven close cannot isolate');
 return {status:'failed-persisted-xml',error:String(error),evidence:error.evidence,normalCloseReceipt:receipt};
}
