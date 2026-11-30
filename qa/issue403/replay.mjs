/** Bounded offline kernel replay. No browser/app model setter/native input. */
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync,realpathSync,readdirSync} from 'node:fs';
import {resolve,join,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {execFileSync,spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';

const app='9a9bdbab5692ea444030a2e8e5ba7a9be7e58280';
const sha=b=>createHash('sha256').update(b).digest('hex');
const own=resolve(fileURLToPath(new URL('../..',import.meta.url)));
const out=join(own,'docs/tests/issue403-offline-20261130');
const dependencyRoot=resolve(own,'../oos-hosted-integration-20261130-7d34');
const sourceRoot=resolve(own,'../oos-linux-c3-reference-20261130/docs/tests/linux-c3-reference-20261130/save-triage');
mkdirSync(out,{recursive:true});
if(!process.argv.includes('--child')){
  const started=Date.now();
  const child=spawnSync(process.execPath,[fileURLToPath(import.meta.url),'--child'],{cwd:own,encoding:'utf8',timeout:90_000,windowsHide:true,maxBuffer:2*1024*1024});
  writeFileSync(join(out,'stdout.txt'),child.stdout??'');writeFileSync(join(out,'stderr.txt'),child.stderr??'');
  const result={schema:'issue403-offline-envelope-v1',startedAtMs:started,endedAtMs:Date.now(),absoluteTimeoutMs:90_000,status:child.status,signal:child.signal,error:child.error?String(child.error):null,scope:'Single offline child, two predetermined exact-source/control arms. No retries/random loops/native/UI acceptance.'};
  writeFileSync(join(out,'execution.json'),JSON.stringify(result,null,2)+'\n');
  console.log(JSON.stringify(result));process.exit(child.status??1);
}
const canonical=p=>execFileSync('git',['show',app+':'+p],{cwd:own});
const require=createRequire(join(dependencyRoot,'package.json'));
const ts=require('typescript');
const report={schema:'issue403-offline-kernel-replay-v1',app,tree:execFileSync('git',['rev-parse',app+'^{tree}'],{cwd:own,encoding:'utf8'}).trim(),started:new Date().toISOString(),passed:false,sourceInputs:[],dependencies:[],arms:[],limits:['Offline Node/Windows core SDK execution, not WebKitGTK/native/browser/React scheduling, real save queue, IPC, fonts, layout or app lifecycle acceptance.','No direct model setters: only public PresentationHandle deleteText through production transformed key dispatcher.','Untouched-save is core save; notes were not edited and fixture contains no slide-number field. Full app wrapper/flush/React lifecycle is only inspected, not executed.','ReadCommandContent/snapshot helpers execute against the real kernel; selection return is a thin harness boundary, not native focus.']};
const recordSource=p=>{const b=canonical(p);report.sourceInputs.push({path:p,sha256:sha(b)});return b.toString('utf8');};
async function production(p){
  const source=recordSource(p),js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
  return import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
}
try{
  for(const name of ['package.json','pnpm-lock.yaml'])assert.deepEqual(execFileSync('git',['show','HEAD:'+name],{cwd:dependencyRoot}),canonical(name),'Existing dependency checkout must have exact C3 package/lock');
  const packageDir=realpathSync(join(dependencyRoot,'node_modules/@betteroffice/pptx'));
  const metadata=JSON.parse(readFileSync(join(packageDir,'package.json'),'utf8'));assert.equal(metadata.version,'0.5.1');
  const entry=join(packageDir,'dist/index.js'),wasmPath=join(packageDir,'dist/generated/pptx_wasm_bg.wasm');
  for(const p of ['package.json',...readdirSync(join(packageDir,'dist')).filter(p=>p.endsWith('.js')).map(p=>'dist/'+p),'dist/generated/pptx_wasm_bg.wasm']){const b=readFileSync(join(packageDir,p));report.dependencies.push({package:'@betteroffice/pptx',version:metadata.version,path:p,size:b.length,sha256:sha(b)});}
  const react=readFileSync(join(dependencyRoot,'node_modules/@betteroffice/pptx-react/dist/chunk-MCMFIO5A.js'),'utf8');
  report.dependencies.push({package:'@betteroffice/pptx-react',version:'0.5.1',path:'dist/chunk-MCMFIO5A.js',sha256:sha(Buffer.from(react))});
  const {herstelPresentatieSnapshots}=await production('scripts/presentatieengine-compatibiliteit.ts');
  const {vorigPresentatieWoord,isPresentatieWoordWissen}=await production('scripts/presentatie-woordwissen.ts');
  const {beginPresentatieTekst,leesPresentatieSnapshot}=await production('src/presentatie/weergaveSnapshot.ts');
  const transformed=herstelPresentatieSnapshots(react),dispatcher=transformed.slice(transformed.indexOf('mo=(')+3,transformed.indexOf(',Zn=()=>'));
  report.transformedDispatcherSha256=sha(Buffer.from(dispatcher));
  const pptx=await import(pathToFileURL(entry).href);await pptx.initWasm(readFileSync(wasmPath));report.wasmVersion=pptx.wasmVersion();
  const expected={'source.pptx':'d3177101ccf40e13a9a6ecbd8a3bf1a1b9e059b9fd4481d444e748933f435723','before-saved.pptx':'3767aafa060420897ee6d2395e7e469ed382699dd4a84ac653f14144c4f971f4','passed-word-after.pptx':'6995def2651cac0c2dfdfe0f61f96629605bb54339e13c45129dec5a80d572ae'};
  const fixtures={};for(const [name,digest]of Object.entries(expected)){fixtures[name]=readFileSync(join(sourceRoot,name));assert.equal(sha(fixtures[name]),digest);writeFileSync(join(out,name),fixtures[name]);}
  report.fixtureSha256=expected;
  const text=story=>story.paragraphs.map(p=>p.runs.map(r=>r.text).join('')).join('\n');
  for(const input of ['source.pptx','before-saved.pptx']){
    const arm={input,inputSha256:expected[input],passed:false,normalizationRequired:input==='source.pptx',phases:[]};report.arms.push(arm);
    let h;
    try{
      h=pptx.openPresentation(fixtures[input]);arm.phases.push('opened');
      const normalized=Buffer.from(h.save());writeFileSync(join(out,input.replace('.pptx','-untouched-save.pptx')),normalized);
      arm.untouchedSaveSha256=sha(normalized);arm.untouchedSaveExactNativeBefore=normalized.equals(fixtures['before-saved.pptx']);arm.phases.push('untouched-save');
      const snap=h.snapshot(),matches=snap.slides.flatMap((slide,si)=>slide.shapes.flatMap(shape=>shape.textStories.filter(story=>text(story)==='Een mooi woord').map(story=>({slide,si,shape,story}))));assert.equal(matches.length,1);
      const {slide,si,shape,story}=matches[0];assert.equal(shape.name,'Title 1');
      const view={current:{openaecOwner:h,version:h.version(),snapshot:snap,slideIndex:si}};
      const callLog=[];
      const handle=new Proxy(h,{get(target,key){if(key==='deleteText')return(id,start,end)=>{callLog.push({storyId:id,start,end});return target.deleteText(id,start,end);};const v=Reflect.get(target,key,target);return typeof v==='function'?v.bind(target):v;}});
      // Production snapshot state must belong to the same forwarded handle.
      view.current.openaecOwner=handle;
      const key=new Function('k$2','yt','Me','E','Js','Ys','L$1','openaecTekstBeurt','openaecWoordToets','openaecVorigWoord','Tt','Bl','K$1',`return (${dispatcher});`)(
        {current:handle},{current:false},{current:false},false,()=>null,
        (selection,edit)=>{view.current={...view.current,snapshot:leesPresentatieSnapshot(handle,view.current,edit),version:handle.version()};return selection;},view,
        beginPresentatieTekst,event=>isPresentatieWoordWissen(event,'Linux x86_64'),vorigPresentatieWoord,text,(_story,pos)=>pos-1,error=>{throw error;});
      const selection=key({key:'Backspace',ctrlKey:true,altKey:false,metaKey:false},{storyId:story.id,shapeId:shape.id,anchor:14,focus:14});
      assert.equal(selection.handled,true);assert.equal(selection.selection.focus,9);assert.deepEqual(callLog,[{storyId:story.id,start:9,end:14}]);assert.equal(text(h.story(story.id)),'Een mooi ');
      arm.deleteCalls=callLog;arm.selection=selection;arm.titleAfterDelete=text(h.story(story.id));arm.phases.push('production-dispatcher-delete-9..14');
      const saved=Buffer.from(h.save());writeFileSync(join(out,input.replace('.pptx','-deleted-save.pptx')),saved);arm.savedSha256=sha(saved);arm.exactNativePassedOutput=saved.equals(fixtures['passed-word-after.pptx']);arm.phases.push('deleted-save');
      h.dispose();h=null;const reopened=pptx.openPresentation(saved);try{const m=reopened.searchText('Een mooi ',{caseSensitive:true});assert.equal(m.length,1);arm.reopenedTitle='Een mooi ';}finally{reopened.dispose();}arm.phases.push('reopened-new-kernel-handle');arm.passed=true;
    }catch(error){arm.error={name:error.name,message:error.message,stack:error.stack};}
    finally{h?.dispose();}
  }
  report.passed=report.arms.every(a=>a.passed);report.verdict=report.passed?'NOT_REPRODUCED_OFFLINE_TWO_ARMS':'REPRODUCED_OR_REPLAY_BLOCKED_SEE_ARM';
}catch(error){report.failure={name:error.name,message:error.message,stack:error.stack};report.verdict='REPLAY_BLOCKED';}
finally{report.finished=new Date().toISOString();writeFileSync(join(out,'replay.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({passed:report.passed,verdict:report.verdict,arms:report.arms}));}
if(!report.passed)process.exitCode=1;
