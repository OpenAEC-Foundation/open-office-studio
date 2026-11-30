/** Offline actual selected predicate sources; synthetic globals are NEVER native proof. */
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {buildPolicyProbe,qualifyPolicyObservation,policyPaths} from './runtime-policy.mjs';
const commits=['cdbd970f','2399716c'];
const inputs=policyPaths.map((path,i)=>{const bytes=execFileSync('git',['show',commits[i]+':'+path]);return {path,bytes,sha256:createHash('sha256').update(bytes).digest('hex')};});
const probe=buildPolicyProbe(inputs),webkit='Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15 Version/60.5 Safari/605.1.15';
function observed({platform='Linux x86_64',userAgent=webkit,native=true,invoke=true}={}){
 const context=vm.createContext({window:native?{__TAURI_INTERNALS__:invoke?{invoke(){}}:{}}:{},navigator:{platform,userAgent}});
 return vm.runInContext(`(function(){${probe.script}})()`,context);
}
assert(qualifyPolicyObservation(observed(),probe).writerPolicyActive);
const negatives=[{native:false},{invoke:false},{platform:'Win32'},{platform:'MacIntel'},{platform:''},{userAgent:'Mozilla/5.0 Gecko Firefox/145.0'},...['Chrome/151.0','Chromium/151.0','Edg/151.0','Firefox/145.0','FxiOS/145.0','OPR/99.0'].map(token=>({userAgent:webkit+' '+token}))];
for(const bad of negatives)assert.throws(()=>qualifyPolicyObservation(observed(bad),probe));
assert.throws(()=>qualifyPolicyObservation({...observed(),writerPolicyActive:false},probe));
assert.throws(()=>qualifyPolicyObservation({...observed(),presentationPolicyActive:false},probe));
assert.throws(()=>buildPolicyProbe(inputs.map((v,i)=>i? v:{...v,bytes:Buffer.from('changed gate')})),/Pinned/);
assert.throws(()=>qualifyPolicyObservation(observed(),{...probe,script:probe.script+' '}));
assert.throws(()=>buildPolicyProbe([...inputs].reverse()),/Exact/);
const native=(await readFile(new URL('./native.mjs',import.meta.url),'utf8')).replace(/\r\n/g,'\n');
assert(native.indexOf('qualifyPolicyObservation(await evaluate(runtimePolicyProbe.script)')<native.indexOf('async function closeNormally'));
assert(native.indexOf('runtimePolicyProbe=buildPolicyProbe')<native.indexOf("driver=spawn('tauri-driver'"));
assert(native.includes('identity.runtimePolicy=runtimePolicyByKind.writer'));
assert(!/setSelection|\.value\s*=|Object\.defineProperty|__writerApis/.test(probe.script),'Only actual navigator/Tauri read-only predicate observation');
console.log(JSON.stringify({status:'PASS offline runtime/policy controls',actualSelectedSourcePredicates:true,sourcePins:probe.sourcePins,scriptSha256:probe.scriptSha256,syntheticRejected:negatives.length+5,actualUAOrNativeProof:false,nativeExecuted:false}));
