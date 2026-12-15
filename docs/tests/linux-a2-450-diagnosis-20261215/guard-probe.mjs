import assert from 'node:assert/strict';
import ts from 'typescript';
import vm from 'node:vm';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const sha=b=>createHash('sha256').update(b).digest('hex');
const sources=['747f0bc7244a5d56bdaceaa6374f2b4d4df74eea','a3867f3a05d0e01477e7374605fd6e2f131dcc07'];
const rows=[];let original;
for(const source of sources){
 const text=execFileSync('git',['show',source+':src/lint/rekenblad-toetsen.ts'],{encoding:'utf8'});
 const ast=ts.createSourceFile('keys.ts',text,ts.ScriptTarget.Latest,true,ts.ScriptKind.TS);
 const decl=ast.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text==='useExcelInvoertoetsen');assert(decl);
 const raw=decl.getText(ast);if(original)assert.equal(raw,original);else original=raw;
 const js=ts.transpileModule(raw,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 let listener,dispose;const context={exports:{},useRef:()=>({current:null}),useEffect:f=>{dispose=f();},window:{addEventListener:(name,f,capture)=>{assert.equal(name,'keydown');assert.equal(capture,true);listener=f;},removeEventListener:(name,f,capture)=>{assert.equal(f,listener);listener=null;}}};
 vm.runInNewContext(js,context,{timeout:1000});context.exports.useExcelInvoertoetsen(null,null,()=>{throw Error('ERROR_CALLBACK_UNREACHABLE');});assert(listener);
 let tests=0;
 for(const ctrlKey of[false,true])for(const metaKey of[false,true])for(const altKey of[false,true]){
  let targetReads=0;const ev={key:'Enter',shiftKey:false,isComposing:false,defaultPrevented:false,ctrlKey,metaKey,altKey,get target(){targetReads++;throw Error('TARGET_REACHED');},preventDefault(){throw Error('MUST_NOT_PREVENT');},stopPropagation(){throw Error('MUST_NOT_STOP');},stopImmediatePropagation(){throw Error('MUST_NOT_STOP_IMMEDIATE');}};
  if((ctrlKey||metaKey)!==altKey)assert.throws(()=>listener(ev),/TARGET_REACHED/);else{listener(ev);assert.equal(targetReads,0);}
  tests++;
 }
 for(const delta of[{key:'Tab'},{shiftKey:true},{isComposing:true},{defaultPrevented:true}]){let read=0;listener({key:'Enter',ctrlKey:true,metaKey:false,altKey:false,shiftKey:false,isComposing:false,defaultPrevented:false,...delta,get target(){read++;throw Error('UNREACHABLE_TARGET');}});assert.equal(read,0);tests++;}
 dispose();assert.equal(listener,null);
 rows.push({source,hookSha256:sha(raw),checks:tests,ordinaryEnterTargetReads:0,ordinaryEnterInterception:0,hookDisposed:true});
}
console.log(JSON.stringify({status:'PASS_EXACT_SOURCE_KEY_ELIGIBILITY_PREDICATE_ONLY',rows,sourceHookByteEqual:true,notProven:['Actual WebDriver event target/modifiers/delivery','Actual activeElement after last character','SDK onCommit call/result and committed selection movement','A2 DOM/model state in failed run'],runtimeStarted:false},null,2));
