/** Actual pinned SDK dispatcher + plain story adapter, NOT a native app test. */
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {join,resolve} from 'node:path';
import vm from 'node:vm';
const root=resolve(fileURLToPath(new URL('../../',import.meta.url))),req=createRequire(join(root,'package.json')),ts=req('typescript');
const sha=b=>createHash('sha256').update(b).digest('hex'),base='fe4796f778524115e3769fcb88059b0588684d52',product='2399716c6a28090be07cbf0767738307661fca2e';
const git=(...args)=>execFileSync('git',args,{cwd:root}),blob=(pin,path)=>git('show',pin+':'+path);
const sealedRaw=await readFile(join(root,'docs/tests/issue399-linux-native-20261130/retained/references.sealed.json')),sealed=JSON.parse(sealedRaw);
assert.equal(sealed.identity.application.commit,base);assert.equal(sealed.references.length,9);assert.equal(sealed.identity.executionRun,'46413205060');
const sdk=await readFile(join(root,'node_modules/@betteroffice/pptx-react/dist/chunk-MCMFIO5A.js'));assert.equal(sha(sdk),'e3c0950a4c3b1f03dcf8b67fa0cff523c24ce8722812251c97788e842fcbb85d');
const emit=(source,module=ts.ModuleKind.CommonJS)=>ts.transpileModule(source,{compilerOptions:{module,target:ts.ScriptTarget.ES2022,newLine:ts.NewLineKind.LineFeed}}).outputText;
const compatPath='scripts/presentatieengine-compatibiliteit.ts';assert(blob(base,compatPath).equals(blob(product,compatPath)),'SDK patcher must be untouched');
const compat=await import('data:text/javascript;base64,'+Buffer.from(emit(blob(product,compatPath).toString('utf8'),ts.ModuleKind.ESNext)).toString('base64'));
const transformed=compat.herstelPresentatieSnapshots(sdk.toString('utf8')),dispatcher=transformed.slice(transformed.indexOf('mo=(')+3,transformed.indexOf(',Zn=()=>'));
const ua='Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15 Version/60.5 Safari/605.1.15';
function moduleFor(source){const ctx={exports:{},Intl,window:{__TAURI_INTERNALS__:{}},navigator:{platform:'Linux x86_64',userAgent:ua}};vm.runInNewContext(emit(source),ctx);return ctx.exports;}
function run(source){
  const helper=moduleFor(source),results=[];
  for(const ref of sealed.references){
    let text=ref.before.value;const calls=[];
    const handle={story:()=>text,deleteText:(_,start,end)=>{calls.push([start,end]);text=text.slice(0,start)+text.slice(end);}};
    const key=new Function('k$2','yt','Me','E','Js','Ys','L$1','openaecTekstBeurt','openaecWoordToets','openaecVorigWoord','Tt','Bl','K$1',`return (${dispatcher});`)(
      {current:handle},{current:false},{current:false},false,()=>null,s=>s,{current:null},()=>null,helper.isPresentatieWoordWissen,helper.vorigPresentatieWoord,s=>s,(_,n)=>n-1,error=>{throw error;});
    const result=key({key:'Backspace',ctrlKey:true,altKey:false,metaKey:false},{storyId:'title',shapeId:'shape',anchor:ref.before.start,focus:ref.before.end});
    const caret=result.selection?.focus??ref.before.start;
    results.push({name:ref.name,source:ref.sourceText,start:ref.before.start,end:ref.before.end,expected:ref.after.value,expectedCaret:ref.after.start,actual:text,actualCaret:caret,calls,passed:text===ref.after.value&&caret===ref.after.start});
  }
  return {passed:results.filter(r=>r.passed).length,failed:results.filter(r=>!r.passed).length,results};
}
const sourcePath='scripts/presentatie-woordwissen.ts',baseline=run(blob(base,sourcePath).toString('utf8')),patched=run(blob(product,sourcePath).toString('utf8'));
assert.equal(baseline.failed,2);assert.deepEqual(baseline.results.filter(r=>!r.passed).map(r=>r.name),['punctuation','emoji']);assert.equal(patched.failed,0);assert.equal(patched.passed,9);
const binding=[];for(const path of [sourcePath,'scripts/presentatie-woordwissen.test.ts','scripts/presentatieengine-compatibiliteit.test.ts']){
  const working=await readFile(join(root,path)),canonical=blob(product,path);assert.equal(emit(working.toString('utf8')),emit(canonical.toString('utf8')));
  binding.push({path,workingSha256:sha(working),canonicalGitSha256:sha(canonical),rawEqual:working.equals(canonical),typescriptEmittedJavaScriptEqual:true});
}
const report={schema:'presentation399-sealed-dispatcher-replay-v1',product,base,sealedSha256:sha(sealedRaw),sdkSha256:sha(sdk),typescript:ts.version,node:process.version,transformedDispatcherSha256:sha(Buffer.from(dispatcher)),syntheticRuntime:{tauri:true,platform:'Linux x86_64',userAgent:ua,actualNativeGateObserved:false},binding,baseline,patched,claims:{newNativeRun:false,browser:false,actualPptxSave:false,normalExit:false,freshProcess:false},limits:['Plain story/selection/snapshot boundary adapters; real SDK dispatcher text, not full SDK handle/engine runtime','Original nine real native textarea controls retained, old C2 failure remains','Old sealed proof has no actual userAgent; C3 must read userAgent/platform/Tauri before keypress and prove packaged gate','No new native/browser/OS/worker/notes/full-format acceptance']};
await writeFile(join(root,'docs/tests/issue399-linux-native-20261130/retained/replay.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({baseline:baseline.passed+'PASS/'+baseline.failed+'FAIL',patched:patched.passed+'PASS/'+patched.failed+'FAIL',product,sealedSha256:report.sealedSha256}));
