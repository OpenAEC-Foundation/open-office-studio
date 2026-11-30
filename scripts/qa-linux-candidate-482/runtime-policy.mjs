/** Source-pinned, read-only runtime predicate receipt; never an engine/content API. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const sha=b=>createHash('sha256').update(b).digest('hex');
export const policyPaths=['src/tekst/bewerken/woordwissen.ts','scripts/presentatie-woordwissen.ts'];
export function buildPolicyProbe(inputs){
 assert.deepEqual(inputs.map(v=>v.path),policyPaths,'Exact Writer/Presentation gate sources');
 const predicates=inputs.map(input=>{
  assert.match(input.sha256,/^[a-f0-9]{64}$/);assert.equal(sha(input.bytes),input.sha256,'Pinned candidate helper source bytes');
  const matches=[...input.bytes.toString('utf8').matchAll(/function nativeLinuxWebKit\(\): boolean \{[\s\S]*?\n\}/g)];
  assert.equal(matches.length,1,'One bounded nativeLinuxWebKit source predicate');
  return matches[0][0].replace('(): boolean','()');
 });
 const script=`const userAgent=navigator.userAgent,platform=navigator.platform;return {observedAt:new Date().toISOString(),userAgent,platform,hasTauriInternals:'__TAURI_INTERNALS__' in window,tauriInvokeType:typeof window.__TAURI_INTERNALS__?.invoke,writerPolicyActive:(${predicates[0]})(),presentationPolicyActive:(${predicates[1]})()}`;
 return {script,scriptSha256:sha(script),sourcePins:inputs.map(({path,sha256})=>({path,sha256})),scope:'Exact candidate source predicates evaluated against actual unchanged native globals; engine behavior requires independent real-key/XML tests'};
}
export function qualifyPolicyObservation(observation,probe){
 assert.equal(typeof observation.userAgent,'string');assert(observation.userAgent.length>0);
 assert.equal(typeof observation.platform,'string');assert(/^Linux/i.test(observation.platform),'Actual Linux navigator.platform');
 assert(/AppleWebKit\//i.test(observation.userAgent)&&!/Chrome|Chromium|Edg|Firefox|FxiOS|OPR\//i.test(observation.userAgent),'Actual native WebKit UA, not a Chromium/browser substitute');
 assert(observation.hasTauriInternals===true&&observation.tauriInvokeType==='function','Actual Tauri native presence');
 assert(observation.writerPolicyActive===true&&observation.presentationPolicyActive===true,'Both exact source policy predicates must be active');
 assert.match(probe.scriptSha256,/^[a-f0-9]{64}$/);assert.equal(sha(probe.script),probe.scriptSha256);
 return {...observation,scriptSha256:probe.scriptSha256,sourcePins:probe.sourcePins,scope:probe.scope};
}
