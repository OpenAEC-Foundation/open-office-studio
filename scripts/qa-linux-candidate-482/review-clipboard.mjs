/** Pure rejection tests only. No clipboard, process, X display or app access. */
import assert from 'node:assert/strict';
import {scopeGuard,byteGuard,targetGuard,cleanupGuard} from './clipboard-contract.mjs';
const scope={platform:'linux',githubActions:'true',runnerEnvironment:'github-hosted',display:':99',ownedDisplay:':99',xvfbPid:99,parentIsAncestor:true,uidMatches:true,authorityMatches:true};
scopeGuard(scope);
for(const invalid of [{display:':98'},{display:'localhost:0'},{platform:'win32'},{parentIsAncestor:false},{uidMatches:false},{authorityMatches:false},{runnerEnvironment:'self-hosted'}])assert.throws(()=>scopeGuard({...scope,...invalid}));
const text='Hoi 👩‍👩‍👧‍👦';byteGuard(text,Buffer.from(text,'utf8'));
assert.throws(()=>byteGuard(text,Buffer.from('Hoi \u200d\u200d\u200d','utf8')),'Astral loss rejected before paste');
assert.throws(()=>byteGuard(text,Buffer.from('other clipboard')));
assert.throws(()=>byteGuard('cafe\u0301',Buffer.from('café','utf8')),'No normalization fallback');
const target={focused:true,documentHasFocus:true,tag:'TEXTAREA',readOnly:false,disabled:false,requiredTitle:'',sendDisabled:true,value:text,start:text.length,end:text.length};targetGuard(text,target);
for(const invalid of [{focused:false},{documentHasFocus:false},{tag:'DIV'},{readOnly:true},{disabled:true},{requiredTitle:'valid title'},{sendDisabled:false},{value:'Hoi \u200d\u200d\u200d'},{start:0},{end:0}])assert.throws(()=>targetGuard(text,{...target,...invalid}));
cleanupGuard({foreground:true,ownedChild:true,exited:true});
for(const invalid of [{foreground:false},{ownedChild:false},{exited:false}])assert.throws(()=>cleanupGuard({foreground:true,ownedChild:true,exited:true,...invalid}));
console.log(JSON.stringify({status:'PASS pure clipboard negatives',astralLossWrongDisplayReadbackTargetCleanupRejected:true,noNormalizationFallback:true,actualClipboardOrNativeAccess:false}));
