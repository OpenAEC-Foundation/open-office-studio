/** Pure observer/transform contracts; never opens a document or initializes WASM. */
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const root=resolve(fileURLToPath(new URL('../..',import.meta.url)));
const qa=join(root,'qa/issue403-research-20261211'),out=join(root,'.local/403-prep');mkdirSync(out,{recursive:true});
const tsPath=resolve(root,'node_modules/typescript/lib/typescript.js');
const ts=(await import('file:///'+tsPath.replaceAll('\\','/'))).default;
const sha=b=>createHash('sha256').update(b).digest('hex');
const compile=(source,fileName='module.ts')=>{const r=ts.transpileModule(source,{fileName,reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext,jsx:ts.JsxEmit.ReactJSX}});assert.deepEqual((r.diagnostics??[]).filter(d=>d.category===ts.DiagnosticCategory.Error).map(d=>ts.flattenDiagnosticMessageText(d.messageText,'\n')),[]);return r.outputText;};
const load=async file=>import('data:text/javascript;base64,'+Buffer.from(compile(readFileSync(file,'utf8').replace('import.meta.env.VITE_PPTX_SAVE_TRACE','"0"'))).toString('base64'));
const {createSaveTrace,qaSaveTrace}=await load(join(root,'src/presentatie/saveTrace.ts'));
const transform=await load(join(root,'scripts/issue403-save-trace.ts'));
const sdkPath=resolve(root,'node_modules/@betteroffice/pptx/dist/chunk-DDNX2Z7E.js');
const sdk=readFileSync(sdkPath,'utf8');
const checks=[];function check(name,run){run();checks.push({name,passed:true});console.log(JSON.stringify({contract:name,passed:true}));}
check('disabled recorder does not inspect throwing objects',()=>{const r=createSaveTrace(false);const e=new Proxy({}, {get(){throw Error('must not inspect');}});r.record('off',e,{},e);assert.equal(r.read().rows.length,0);assert.equal(r.id(e),null);});
check('module flag remains off without QA global endpoint',()=>{qaSaveTrace('off',{});assert.equal(globalThis.__OOS_QA_SAVE_TRACE__,undefined);});
check('identities stable per object and distinct across fresh lifecycle',()=>{const r=createSaveTrace(true),a={},b={};assert.equal(r.id(a),r.id(a));assert.notEqual(r.id(a),r.id(b));});
check('primitive metadata and strict sequence',()=>{const r=createSaveTrace(true),o={};r.record('enter',o,{busy:false});r.record('exit',o,{bytes:4});assert.deepEqual(r.read().rows.map(e=>e.seq),[1,2]);assert.equal(r.read().complete,true);});
check('full error stack, no truncation',()=>{const r=createSaveTrace(true),e=new Error('synthetic trap');e.stack+='\n'+'FRAME'.repeat(2000);r.record('error',{}, {},e);assert.equal(r.read().rows[0].error.stack,e.stack);assert.equal(r.read().rows[0].error.message,e.message);});
for(const [kind,error] of [['missing',{name:'Error',message:'no stack'}],['deleted',(()=>{const e=new Error('deleted stack');delete e.stack;return e;})()],['empty',{name:'Error',message:'empty',stack:''}],['nonstring',{name:'Error',message:'number',stack:42}],['whitespace',{name:'Error',message:'whitespace',stack:' \n\t'}],['undefined',undefined],['null',null]]){
  check('unavailable '+kind+' stack explicitly loses completeness',()=>{const r=createSaveTrace(true);r.record('before',{});r.record('save.error',{}, {},error);assert.equal(r.read().complete,false);assert.equal(r.read().lost,1);assert.equal(r.read().lossReason,'TRACE_STACK_UNAVAILABLE');assert.deepEqual(r.read().rows.map(e=>e.stage),['before']);});
}
check('output snapshot cannot mutate internal evidence',()=>{const r=createSaveTrace(true);r.record('enter',{}, {flag:true});r.read().rows[0].fields.flag=false;assert.equal(r.read().rows[0].fields.flag,true);});
check('entry overflow reports incomplete, keeps earlier chronology',()=>{const r=createSaveTrace(true,1);r.record('first',{});r.record('second',{});assert.equal(r.read().complete,false);assert.equal(r.read().lost,1);assert.equal(r.read().rows[0].stage,'first');});
check('oversize full stack fails closed rather than truncating',()=>{const r=createSaveTrace(true,8,64);r.record('error',{}, {},new Error('large'));assert.equal(r.read().complete,false);assert.equal(r.read().rows.length,0);});
check('throwing error accessor cannot replace product exception',()=>{const r=createSaveTrace(true),e={get stack(){throw Error('getter');}};assert.doesNotThrow(()=>r.record('error',{}, {},e));assert.equal(r.read().complete,false);});
check('non-scalar field rejects without serializing document/model object',()=>{const r=createSaveTrace(true);r.record('bad',{}, {model:{}});assert.equal(r.read().complete,false);assert.equal(r.read().rows.length,0);});
check('SDK source identity and exact anchors qualify',()=>{assert.equal(sha(sdk),transform.SDK_SHA256);assert.match(transform.injectSdkSaveTrace(sdk),/sdk\.save\.error/);});
check('wrong source bytes cannot receive trace hooks',()=>assert.throws(()=>transform.injectSdkSaveTrace(sdk+'\n'),/Unreviewed/));
check('SDK gate default-off has no transform plugin',()=>{const previous=process.env.VITE_PPTX_SAVE_TRACE;delete process.env.VITE_PPTX_SAVE_TRACE;try{assert.equal(transform.pptxSaveTrace(),undefined);}finally{if(previous!==undefined)process.env.VITE_PPTX_SAVE_TRACE=previous;}});
check('SDK gate requires exact explicit 1',()=>{const previous=process.env.VITE_PPTX_SAVE_TRACE;process.env.VITE_PPTX_SAVE_TRACE='true';try{assert.equal(transform.pptxSaveTrace(),undefined);}finally{if(previous===undefined)delete process.env.VITE_PPTX_SAVE_TRACE;else process.env.VITE_PPTX_SAVE_TRACE=previous;}});
const traced=transform.injectSdkSaveTrace(sdk);
const method=traced.slice(traced.indexOf('save(){qaSaveTrace('),traced.indexOf('},insertText(',traced.indexOf('save(){qaSaveTrace('))+1);
check('transformed save returns exact bytes once, synchronous',()=>{const r=createSaveTrace(true),bytes=new Uint8Array([9]),owner={},doc={},renderer={};let n=0;const api=new Function('qaSaveTrace','qaSaveTraceId','O','a','l','E','x',`return ({${method}});`)(r.record,r.id,owner,doc,{saveBytes(){n++;return bytes;}},false,f=>f());assert.equal(api.save(),bytes);assert.equal(n,1);assert.deepEqual(r.read().rows.map(e=>e.stage),['sdk.save.enter','sdk.save.exit']);});
check('transformed save rethrows identical exception, full stack, no retry',()=>{const r=createSaveTrace(true),error=new Error('synthetic renderer trap');let n=0;const api=new Function('qaSaveTrace','qaSaveTraceId','O','a','l','E','x',`return ({${method}});`)(r.record,r.id,{}, {},{saveBytes(){n++;throw error;}},false,f=>f());assert.throws(()=>api.save(),e=>e===error);assert.equal(n,1);assert.equal(r.read().rows.at(-1).error.stack,error.stack);});
check('missing stack never replaces product exception or retries',()=>{const r=createSaveTrace(true),error=new Error('stack unavailable');delete error.stack;let n=0;const api=new Function('qaSaveTrace','qaSaveTraceId','O','a','l','E','x',`return ({${method}});`)(r.record,r.id,{}, {},{saveBytes(){n++;throw error;}},false,f=>f());assert.throws(()=>api.save(),e=>e===error);assert.equal(n,1);assert.equal(r.read().complete,false);assert.equal(r.read().lossReason,'TRACE_STACK_UNAVAILABLE');});
check('disabled observer leaves save success/error semantics intact',()=>{const r=createSaveTrace(false),bytes=new Uint8Array([4]);const api=new Function('qaSaveTrace','qaSaveTraceId','O','a','l','E','x',`return ({${method}});`)(r.record,r.id,{}, {},{saveBytes(){return bytes;}},false,f=>f());assert.equal(api.save(),bytes);assert.equal(r.read().rows.length,0);});
const disposeStart=traced.indexOf('dispose(){qaSaveTrace('),disposeEnd=traced.indexOf('};if(ke.set',disposeStart);
const disposeMethod=traced.slice(disposeStart,disposeEnd);
check('transformed dispose frees renderer/document once and records actual completion',()=>{const r=createSaveTrace(true),calls=[];const api=new Function('qaSaveTrace','qaSaveTraceId','O','a','l','E','i','s','h','U','D',`return ({${disposeMethod}});`)(r.record,r.id,{}, {free(){calls.push('document');}},{free(){calls.push('renderer');}},false,[],new Map(),[],false,e=>e);api.dispose();api.dispose();assert.deepEqual(calls,['renderer','document']);assert.deepEqual(r.read().rows.map(e=>e.stage),['sdk.dispose.enter','sdk.dispose.exit','sdk.dispose.enter']);assert.equal(r.read().rows.at(-1).fields.alreadyDisposed,true);});
check('transformed dispose keeps original first error normalization and frees both',()=>{const r=createSaveTrace(true),error=new Error('free failure'),wrapped=new Error('wrapped'),calls=[];let normalizations=0;const api=new Function('qaSaveTrace','qaSaveTraceId','O','a','l','E','i','s','h','U','D',`return ({${disposeMethod}});`)(r.record,r.id,{}, {free(){calls.push('document');}},{free(){calls.push('renderer');throw error;}},false,[],new Map(),[],false,e=>{assert.equal(e,error);normalizations++;return wrapped;});assert.throws(()=>api.dispose(),e=>e===wrapped);assert.deepEqual(calls,['renderer','document']);assert.equal(normalizations,1);assert.equal(r.read().rows.at(-1).fields.failed,true);assert.equal(r.read().rows.at(-1).error.stack,error.stack);});
function tokens(source) {const scanner=ts.createScanner(ts.ScriptTarget.Latest,true,ts.LanguageVariant.JSX,source),values=[];for(let t=scanner.scan();t!==ts.SyntaxKind.EndOfFileToken;t=scanner.scan())values.push([t,scanner.getTokenText()]);return values;}
const sourceFiles=['src/editors.tsx','src/opslag.ts','src/OfficeStudio.tsx','src/werkbestand.ts','vite.config.ts'];
for(const file of sourceFiles){
 const original=execFileSync('git',['show','6b3affdc39376ae0d99e43db52381f40e791bf4e:'+file],{cwd:root,encoding:'utf8'}),actual=readFileSync(join(root,file),'utf8');compile(actual,file);
 let stripped=actual.split(/\r?\n/).filter(line=>!line.includes('import { qaSaveTrace')&&!line.includes('import { pptxSaveTrace }')&&!line.trimStart().startsWith('qaSaveTrace(')).join('\n');
 if(file==='src/editors.tsx')stripped=stripped.replace(/\s*const qaBytes = api\.save\(\);/,'').replace(/\s*const qaResult = werkDianummersBij\(qaBytes, true\);/,'').replace('return qaResult;','return werkDianummersBij(api.save(), true);');
 if(file==='src/opslag.ts')stripped=stripped.replace(/if \(serialiseer\.bereidVoor\) \{\s*await serialiseer\.bereidVoor\(\);\s*\}/,'if (serialiseer.bereidVoor) await serialiseer.bereidVoor();');
 if(file==='vite.config.ts')stripped=stripped.replace(', pptxSaveTrace()]',']');
 check('all original language tokens retained after removing only named observer additions '+file,()=>assert.deepEqual(tokens(stripped),tokens(original)));
 check('same await count '+file,()=>assert.equal((actual.match(/\bawait\b/g)??[]).length,(original.match(/\bawait\b/g)??[]).length));
}
check('coediting and notes proxy remain exact current source',()=>{for(const file of ['src/samen/kleuren.ts','src/presentatie/notitiesSessie.ts']){assert.deepEqual(tokens(readFileSync(join(root,file),'utf8')),tokens(execFileSync('git',['show','6b3affdc:'+file],{cwd:root,encoding:'utf8'})));execFileSync('git',['diff','--exit-code','6b3affdc','--',file],{cwd:root});};});
const result={status:'PASS_SOURCE_PURE_ONLY',base:'6b3affdc39376ae0d99e43db52381f40e791bf4e',checks,SDK:{sha256:sha(sdk),initialized:false,wasmExecuted:false},tools:{node:process.version,typescript:ts.version},limits:['Synthetic renderer boundaries verify one-call return/error identity, not actual native/WASM failure.','Token comparison removes only named observer additions; it does not claim default-off timing equivalence.','No frontend/app build, package, native host or activation.']};
writeFileSync(join(out,'observer-tests.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({passed:true,checks:checks.length}));
