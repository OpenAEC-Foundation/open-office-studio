/** Dormant native adapter. Requires an explicitly allocated, verified installed package. */
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {mkdir,readFile,writeFile,copyFile,readdir,realpath,rm,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createServer} from 'node:net';
import {resolve,join,dirname,basename} from 'node:path';
import {fileURLToPath} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import {installScript as feedbackInstall,inspectScript as feedbackInspect,officialOrigin} from './feedback-guard.mjs';
import {withUtf8Clipboard,toolIdentity} from './clipboard.mjs';
import {targetGuard} from './clipboard-contract.mjs';
import {optionalScreenshot} from './diagnostics.mjs';
import {tableCaretSteps,qualifyGoTo} from './table-caret.mjs';
import {buildPolicyProbe,qualifyPolicyObservation,policyPaths} from './runtime-policy.mjs';
import {nativePhases} from './phases.mjs';
import {SavedXmlMismatch,persistedMismatch,isolatedAfterClose} from './isolation.mjs';
import {names as referenceNames,qualify,seal,expectedFromSeal} from './references.mjs';
const here=dirname(fileURLToPath(import.meta.url)), sha=b=>createHash('sha256').update(b).digest('hex');
const config=JSON.parse(await readFile(join(here,'plan.json')));
assert.equal(config.ready,true,'BLOCKED: root has not released execution');
assert.equal(config.executionImplemented,true,'BLOCKED: adapter has not been reviewed/activated');
assert.equal(process.platform,'linux');assert.equal(process.env.GITHUB_ACTIONS,'true');
assert.equal(process.env.RUNNER_ENVIRONMENT,'github-hosted');
assert(config.allocation?.approved===true && config.allocation.host==='ubuntu-22.04');
assert.equal(process.env.OOS_ALLOCATION_TOKEN,config.allocation.token,'Exact root allocation token required');
assert.equal(process.env.GITHUB_WORKFLOW_REF,config.allocation.workflowRef,'Exact allocated workflow/ref required');
if(config.allocation.executionRun)assert.equal(process.env.GITHUB_RUN_ID,String(config.allocation.executionRun));
const app='/usr/bin/open-office-studio',out=resolve(process.argv[2]||'.local/linux-candidate-482-native');
const contract=JSON.parse(await readFile('.local/linux-candidate-482-input/verified.json'));
assert.deepEqual(contract.application,config.application);
assert.equal(contract.status,'verified-original-artifacts-deb-report-payload');
assert.equal(contract.producer.job,config.producer.job);assert.equal(contract.producer.attempt,config.producer.attempt);
assert.equal(contract.producer.artifactId,config.producer.artifactId);
assert.equal(contract.producer.artifactZipSha256,config.producer.artifactZipSha256);
assert.match(contract.payloadSha256,/^[a-f0-9]{64}$/);
if(config.producer.installedPayloadSha256)assert.equal(contract.payloadSha256,config.producer.installedPayloadSha256);
assert.equal(sha(await readFile(app)),contract.payloadSha256,'Actual installed executable equals independently extracted exact DEB');
await mkdir(out,{recursive:true});
const sourceDir=resolve(process.env.OOS_CANDIDATE_SOURCE||'.local/application-source');
assert.equal(execFileSync('git',['-C',sourceDir,'rev-parse','HEAD'],{encoding:'utf8'}).trim(),config.application.commit);
assert.equal(execFileSync('git',['-C',sourceDir,'rev-parse','HEAD^{tree}'],{encoding:'utf8'}).trim(),config.application.tree);
const receipts=join(out,'launch-receipts');await mkdir(receipts);
const profile=join(out,'profile'),env={...process.env,OOS_LAUNCH_RECEIPTS:receipts,XDG_CONFIG_HOME:join(profile,'config'),XDG_DATA_HOME:join(profile,'data'),GDK_BACKEND:'x11',LIBGL_ALWAYS_SOFTWARE:'1',WEBKIT_DISABLE_DMABUF_RENDERER:'1'};
assert.equal(env.OPENAEC_CONVERSIE_PROGRAMMA,undefined);assert.equal(env.OPENAEC_CONVERSIE_PROFIEL,undefined);
const report={status:'running',application:config.application,harness:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),contract,steps:[],cases:[],lifecycle:[],cleanup:{},limits:['Suite DEB only; Xvfb/software graphics; no standalone/AppImage/otherOS/browser pass','#397 UI invalid/cancel only; never feedback POST or successful transport claim']};
report.visualEvidence={routineScreenshots:false,status:'not-collected',functionalAcceptance:false,visualAcceptance:false,reason:'Optional pixels only on failure inside original separate diagnostic reserve; actual UI state/input/XML/lifecycle gates remain mandatory'};
let clipboardPrecheck;
let runtimePolicyProbe;const runtimePolicyByKind={};
let session,driver,port,driverLog='',currentKind,currentFile,primaryError,referenceSeal,lastClosedPid,firstFunctionalError,currentBaseline;
const jobStart=Number(process.env.OOS_JOB_START_EPOCH)*1000;assert(Number.isFinite(jobStart));
const workDeadline=Math.min(jobStart+22*60*1000,Date.now()+15*60*1000),cleanupDeadline=jobStart+23*60*1000;
report.budget={jobStart,workDeadline,cleanupDeadline,uploadDeadline:jobStart+25*60*1000};
let deadline=workDeadline,cleanupMode=false,currentReceipt,failureObservationDeadline;
const shutdown=new AbortController();
for(const signal of ['SIGTERM','SIGINT'])process.once(signal,()=>{deadline=Date.now();shutdown.abort(Error('Allocated host deadline/stop'));});
const record=v=>report.steps.push(v);
async function request(method,route,body){
 const phaseDeadline=cleanupMode?Math.min(cleanupDeadline,failureObservationDeadline??Infinity):deadline;
 assert(Date.now()<phaseDeadline,'Absolute allocated phase deadline exceeded');
 const response=await fetch(`http://127.0.0.1:${port}${route}`,{method,headers:{'content-type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:cleanupMode?AbortSignal.timeout(Math.max(1,Math.min(10000,phaseDeadline-Date.now()))):AbortSignal.any([shutdown.signal,AbortSignal.timeout(Math.max(1,Math.min(30000,phaseDeadline-Date.now())))])});
 const result=await response.json();if(!response.ok||result.value?.error){const error=Error(JSON.stringify(result));error.webdriverError=result.value?.error;throw error;}return result.value;
}
const evaluate=(script,args=[])=>request('POST',`/session/${session}/execute/sync`,{script,args});
const evaluateAsync=(script,args=[])=>request('POST',`/session/${session}/execute/async`,{script,args});
async function wait(check,message,ms=45000){const end=Math.min(cleanupMode?cleanupDeadline:deadline,Date.now()+ms);let last;while(Date.now()<Math.min(end,cleanupMode?cleanupDeadline:deadline)){try{const value=await check();if(value)return value;}catch(e){last=String(e);}await delay(150);}throw Error(`${message}; ${last||''}`);}
async function pids(){const ids=[];for(const pid of await readdir('/proc'))if(/^\d+$/.test(pid)){try{if(await realpath(`/proc/${pid}/exe`)===await realpath(app))ids.push(Number(pid));}catch{}}return ids;}
async function profileProcesses(){const rows=[];for(const pid of await readdir('/proc'))if(/^\d+$/.test(pid)){try{const e=(await readFile(`/proc/${pid}/environ`)).toString().split('\0');if(e.includes('XDG_CONFIG_HOME='+env.XDG_CONFIG_HOME))rows.push({pid:Number(pid),executable:await realpath(`/proc/${pid}/exe`)});}catch{}}return rows;}
async function element(css){const value=await request('POST',`/session/${session}/element`,{using:'css selector',value:css});return value['element-6066-11e4-a52e-4f735466cecf'];}
async function click(css){const id=await element(css);await request('POST',`/session/${session}/element/${id}/click`,{});}
const down=value=>({type:'keyDown',value}),up=value=>({type:'keyUp',value});
async function keys(actions){await request('POST',`/session/${session}/actions`,{actions:[{type:'key',id:'native-keyboard',actions}]});await request('DELETE',`/session/${session}/actions`);}
async function press(key,modifier){await keys([...(modifier?[down(modifier)]:[]),down(key),up(key),...(modifier?[up(modifier)]:[])]);}
async function type(text){await keys([...text].flatMap(k=>[down(k),up(k)]));}
const K={CTRL:'\uE009',SHIFT:'\uE008',HOME:'\uE011',END:'\uE010',LEFT:'\uE012',BACK:'\uE003',ESC:'\uE00C'};
async function probe(label){const value=await evaluate(`const e=document.activeElement;return {documentHasFocus:document.hasFocus(),active:e?{tag:e.tagName,role:e.getAttribute('role'),testid:e.getAttribute('data-testid'),connected:e.isConnected,readOnly:!!e.readOnly,contentEditable:e.isContentEditable}:null,start:e?.selectionStart??null,end:e?.selectionEnd??null,selection:String(getSelection()),keys:window.__candidateKeyTrace||[]}`);record({label,focus:value});await writeFile(join(out,'progress.json'),JSON.stringify(report,null,2));return value;}
async function focus(kind){
 if(kind==='writer'){
  await click('.canvas-page canvas');
  const value=await probe('writer-before-guard');
  assert(value.documentHasFocus&&value.active?.testid==='yrs-input'&&!value.active.readOnly,'Actual Writer keyboard input must own focus');
  await press(K.HOME,K.CTRL);await press(K.END);
 }else{
  // Actual title geometry resolved independently through the fixture's placeholder/layout.
  const geometry=JSON.parse(execFileSync('python3',['-B',join(here,'files.py'),'inspect',currentFile],{encoding:'utf8'})).titleHitpoint;
  const point=await evaluate(`const e=[...document.querySelectorAll('[data-testid="pptx-slide-canvas"]')].find(e=>e.getClientRects().length);if(!e)return null;const r=e.getBoundingClientRect();return {x:r.x+r.width*arguments[0].x,y:r.y+r.height*arguments[0].y,width:r.width,height:r.height}`,[geometry]);
  assert(point&&point.width>100&&point.height>100);record({presentationHitpoint:point});
  await request('POST',`/session/${session}/actions`,{actions:[{type:'pointer',id:'native-mouse',parameters:{pointerType:'mouse'},actions:[{type:'pointerMove',duration:100,x:Math.round(point.x),y:Math.round(point.y)},{type:'pointerDown',button:0},{type:'pointerUp',button:0},{type:'pause',duration:80},{type:'pointerDown',button:0},{type:'pointerUp',button:0}]}]});
  const value=await probe('presentation-before-guard');
  assert(value.documentHasFocus&&value.active?.role==='application'&&value.active.connected,'Actual connected SDK stage must own keyboard focus; no textarea predicate');
  await press(K.HOME);await press(K.END);
 }
}
async function launch(kind,file){
 assert.deepEqual(await pids(),[],'No previous Suite process may remain');currentKind=kind;currentFile=file;
 const value=await request('POST','/session',{capabilities:{alwaysMatch:{'tauri:options':{application:join(here,'launcher.py'),args:[file]}}}});session=value.sessionId;assert(session);
 await wait(()=>evaluate(`return [...document.querySelectorAll(arguments[0])].some(e=>e.getClientRects().length)`,[kind==='writer'?'[data-testid=yrs-input]':'[data-testid=pptx-slide-canvas]']),'Native intended document did not render',90000);
 const tab=await evaluate(`const e=document.querySelector('.office-tab[aria-selected="true"]');return e?{text:e.textContent,kind:e.getAttribute('data-soort')}:null`);
 record({intendedFile:file,actualSelectedTab:tab});assert(tab?.text.includes(basename(file))&&tab.kind===(kind==='writer'?'docx':'pptx'),'Intended source document must be the selected native tab');
 assert.equal(await evaluate('return typeof window.__TAURI_INTERNALS__?.invoke'),'function');
 assert.equal(await evaluate('return Boolean(window.__writerApis||window.__writerWarmup||window.__writerSpelling)'),false);
 const metadata=await evaluateAsync(`const done=arguments[arguments.length-1];Promise.all(['plugin:app|identifier','plugin:app|version','plugin:app|name','conversie_status'].map(cmd=>window.__TAURI_INTERNALS__.invoke(cmd))).then(v=>done({identifier:v[0],version:v[1],name:v[2],runtime:v[3]}),e=>done({error:String(e)}));`);
 record({nativeMetadata:metadata});assert(!metadata.error);assert.equal(metadata.identifier,'org.openaec.office-studio');assert.equal(metadata.version,config.application.version);
 assert.equal(metadata.runtime.bron,'meegeleverd');assert.equal(metadata.runtime.profiel,'veilig');
 const runtimePath=await realpath(metadata.runtime.pad);assert(runtimePath.includes('/kantoorruntime/')&&runtimePath.startsWith('/usr/'),'Own installed private runtime required');
 await evaluate(`window.__candidateKeyTrace=[];for(const type of ['keydown','keyup','beforeinput','input','paste'])window.addEventListener(type,e=>{const v={type:e.type,key:e.key,ctrl:e.ctrlKey,alt:e.altKey,shift:e.shiftKey,inputType:e.inputType,data:e.data??null,pasteText:e.clipboardData?.getData('text/plain')??null,target:e.target?.tagName,role:e.target?.getAttribute('role'),prevented:e.defaultPrevented};window.__candidateKeyTrace.push(v);queueMicrotask(()=>v.prevented=e.defaultPrevented)},true)`);
 const ids=await pids();assert.equal(ids.length,1);const pid=ids[0];assert.notEqual(pid,lastClosedPid,'Fresh PID after each proven normal exit');
 assert.equal(sha(await readFile(`/proc/${pid}/exe`)),contract.payloadSha256);
 const procEnv=(await readFile(`/proc/${pid}/environ`)).toString().split('\0');assert(procEnv.includes('XDG_CONFIG_HOME='+env.XDG_CONFIG_HOME)&&procEnv.includes('XDG_DATA_HOME='+env.XDG_DATA_HOME));
 currentReceipt=await wait(async()=>{for(const n of await readdir(receipts)){if(!n.endsWith('.json'))continue;const path=join(receipts,n);const value=JSON.parse(await readFile(path));if(value.pid===pid&&value.state==='running')return path;}},'Actual owned launcher PID receipt');
 record({launcherReceipt:JSON.parse(await readFile(currentReceipt)),launcherSha256:sha(await readFile(join(here,'launcher.py')))});
 report.lifecycle.push({event:'launch',pid,file,kind,actualExecutable:await realpath(`/proc/${pid}/exe`),ownProfile:env.XDG_CONFIG_HOME});
 const runtimePolicy=qualifyPolicyObservation(await evaluate(runtimePolicyProbe.script),runtimePolicyProbe);
 record({runtimePolicy:{kind,pid,...runtimePolicy}});
 if(!runtimePolicyByKind[kind]){runtimePolicyByKind[kind]=runtimePolicy;await writeFile(join(out,'runtime-policy-'+kind+'.json'),JSON.stringify({kind,pid,...runtimePolicy},null,2));}
 else assert.deepEqual(runtimePolicy.sourcePins,runtimePolicyByKind[kind].sourcePins);
 await focus(kind);return pid;
}
async function closeNormally(){
 const ids=await pids();assert.equal(ids.length,1);
 const launched=JSON.parse(await readFile(currentReceipt));
 assert.equal(launched.state,'running');assert.equal(launched.pid,ids[0],'Current owned launcher PID before Close');
 assert.deepEqual(launched.command,[app,currentFile]);assert.deepEqual(launched.forwardedSignals,[]);
 const closedFileSha256=sha(await readFile(currentFile));
 assert.equal(report.steps.findLast(v=>v.checkpoint)?.persistence.actual.sha256,closedFileSha256,'Close only the actual last independently saved file');
 // Lookup/visibility/ownership/save guards are outside the post-request reply allowance.
 const id=await element('.office-vensterknop-sluiten');
 const control=await evaluate(`const e=document.querySelector('.office-vensterknop-sluiten');return e?{visible:!!e.getClientRects().length,disabled:e.disabled,label:e.getAttribute('aria-label'),className:e.className}:null`);
 assert(control?.visible&&!control.disabled&&control.className.includes('office-vensterknop-sluiten'));
 record({closeControl:control,pid:ids[0],explicitCloseRequest:true});
 let reply={status:'ACKNOWLEDGED',commandPass:true};
 try{await request('POST',`/session/${session}/element/${id}/click`,{});}
 catch(error){
  reply={status:'REPLY_LOST_AFTER_VERIFIED_CLOSE_REQUEST',commandPass:false,webdriverError:error.webdriverError??null,originalError:String(error),originalStack:error.stack??null};
  record({closeDriverReply:reply,pid:ids[0]});
 }
 await wait(async()=>!(await pids()).length,'Normal titlebar close did not fully exit owned Suite',15000);
 await wait(async()=>!(await profileProcesses()).some(p=>/WebKit(Web|Network|GPU)Process/.test(p.executable)),'Owned app WebKit children did not exit normally',10000);
 const receipt=await wait(async()=>{const value=JSON.parse(await readFile(currentReceipt));return value.state==='exited'&&value;},'Owned launcher exit receipt',5000);
 assert.equal(receipt.pid,ids[0]);assert.equal(receipt.launcherPid,launched.launcherPid);assert.equal(receipt.started,launched.started);assert.deepEqual(receipt.command,launched.command);
 assert.equal(receipt.exitCode,0);assert(receipt.normalExit&&receipt.forwardedSignals.length===0,'No forced or inferred normal exit');
 assert.equal(sha(await readFile(currentFile)),closedFileSha256,'Normal close must preserve actual saved file bytes');
 report.lifecycle.push({event:'normal-exit-before-session-dispose',pid:ids[0],closeReply:reply,receipt,closedFile:{path:currentFile,sha256:closedFileSha256}});
 try{await request('DELETE',`/session/${session}`);}catch(e){record({disposeAfterProvenExit:String(e)});}session=undefined;lastClosedPid=ids[0];return receipt;
}

async function save(name,expected){
 const focusState=await probe(name+'-before-save');assert(focusState.documentHasFocus);
 const beforeBytes=await readFile(currentFile),beforeStat=await stat(currentFile,{bigint:true});
 await press('s',K.CTRL);
 let stable=0;
 const terminal=await wait(async()=>{
  const value=await evaluate(`const tab=document.querySelector('.office-tab[aria-selected="true"]');const save=document.querySelector('.office-snelknop[aria-label="Save"]');return {ready:!!save&&!save.disabled,clean:!!tab&&!tab.classList.contains('is-gewijzigd'),dialog:[...document.querySelectorAll('[role="dialog"]')].some(e=>e.getClientRects().length),intendedTab:!!tab&&tab.textContent.includes(arguments[0])}`,[basename(currentFile)]);
  stable=value.ready&&value.clean&&!value.dialog&&value.intendedTab?stable+1:0;return stable>=2&&value;
 },'Save terminal unclear/read-only/SaveAs/dirty/driver state at '+name,30000);
 const afterBytes=await readFile(currentFile),afterStat=await stat(currentFile,{bigint:true});
 const persistedChange=sha(beforeBytes)!==sha(afterBytes)||beforeStat.mtimeNs!==afterStat.mtimeNs;
 const copy=join(out,name+(currentKind==='writer'?'.docx':'.pptx'));await writeFile(copy,afterBytes);
 const oracle=JSON.parse(execFileSync('python3',['-B',join(here,'files.py'),'inspect',copy,'--report',copy+'.json','--xml-out',copy+'.xml',...(currentKind==='presentation'?['--baseline',currentBaseline]:[])],{encoding:'utf8'}));
 oracle.expected=expected;oracle.passed=oracle.text===expected;
 const evidence={name,expected,actual:oracle,persistedChange,terminal,savedPath:copy,actualXmlPath:copy+'.xml',beforeSha256:sha(beforeBytes),beforeMtimeNs:String(beforeStat.mtimeNs),afterMtimeNs:String(afterStat.mtimeNs)};
 record({checkpoint:name,oracle,persistence:evidence});await writeFile(copy+'.comparison.json',JSON.stringify(evidence,null,2));
 if(!oracle.passed)throw persistedMismatch(evidence);
 return copy;
}

async function feedbackControls(referenceCases,matrix){
 const rows=[];
 const servicePin=config.sourceInputs.find(x=>x.path==='src/feedback/service.ts');assert(servicePin);assert.equal(sha(await readFile(join(sourceDir,servicePin.path))),servicePin.sha256);record({feedbackClientSource:servicePin,clientAbortGuardOnly:true,backendAcceptance:false});
 const installed=await evaluate(feedbackInstall);assert(installed.installed&&installed.originalDifferent&&installed.origin===officialOrigin);
 const beforeGuard=await evaluate(feedbackInspect);assert(beforeGuard?.installed&&!beforeGuard.unexpected&&beforeGuard.attempts.length===0);
 record({feedbackAbortGuardBefore:beforeGuard,installScriptSha256:sha(feedbackInstall)});
 await click('.office-feedbackknop');await wait(()=>evaluate('return !!document.querySelector(".office-feedback-form")'),'Feedback modal open');
 let value=await evaluate(`const f=document.querySelector('.office-feedback-form');const b=document.querySelector('.office-feedback button[type=submit]');return {context:f?.querySelector('.office-feedback-context')?.textContent,title:f?.querySelector('input[required]')?.value,disabled:b?.disabled}`);
 record({feedbackInitial:value});assert(value.disabled&&value.title==='');assert(value.context.includes('2026.48.2')&&value.context.includes('Linux')&&value.context.includes('desktop'));
 // The required title remains empty throughout; textarea native-key controls never enable Send.
 const fieldSnapshot=()=>evaluate(`const e=document.querySelector('.office-feedback-form textarea');return {value:e.value,start:e.selectionStart,end:e.selectionEnd,focused:document.activeElement===e,documentHasFocus:document.hasFocus(),tag:e.tagName,readOnly:e.readOnly,disabled:e.disabled,requiredTitle:document.querySelector('.office-feedback-form input[required]').value,sendDisabled:document.querySelector('.office-feedback button[type=submit]').disabled}`);
 for(const test of referenceCases){
  await click('.office-feedback-form textarea');await press('a',K.CTRL);await press(K.BACK);
  const cleared=await fieldSnapshot();targetGuard('',cleared);
  const pasteBefore=await probe('reference-'+test.name+'-before-paste');
  let lastPasteTarget;
  try{
   const pasted=await withUtf8Clipboard(test.text,async()=>{
    await press('v',K.CTRL);
    const after=await wait(async()=>{const v=await fieldSnapshot();lastPasteTarget=v;return v.value===test.text&&v;},'Exact native CtrlV UTF8 readback '+test.name,3000);
    targetGuard(test.text,after);
    const trace=await probe('reference-'+test.name+'-after-paste'),events=trace.keys.slice(pasteBefore.keys.length);
    assert(events.some(e=>e.type==='paste'&&e.target==='TEXTAREA')&&events.some(e=>e.type==='input'&&e.inputType==='insertFromPaste'&&e.target==='TEXTAREA'),'Actual native paste delivery required');
    return {after,events};
   },clipboardPrecheck.tool,shutdown.signal);
   record({referenceClipboardSetup:{name:test.name,...pasted}});
  }catch(error){record({referenceClipboardSetupFailure:{name:test.name,receipt:error.clipboardReceipt,lastPasteTarget,error:String(error)}});throw error;}
  await press(K.END);
  for(const key of test.keys){if(key==='SHIFT_LEFT')await press(K.LEFT,K.SHIFT);else await press(K[key]);}
  const beforeTrace=await probe('feedback-linux-'+test.name+'-before');
  const before=await fieldSnapshot();record({referenceInputBeforeDelete:{name:test.name,sourceText:test.text,actual:before}});assert.equal(before.value,test.text,'Native control initial UTF8 source string');
  await press(K.BACK,K.CTRL);
  const after=await fieldSnapshot(),afterTrace=await probe('feedback-linux-'+test.name+'-after');
  const events=afterTrace.keys.slice(beforeTrace.keys.length);
  const qualified=qualify(test,before,after,events);rows.push(qualified);
  record({linuxNativeReference:qualified,historicalWindowsExpected:test.expected,notAnEngineValue:true});

 }
 await press(K.ESC);await wait(()=>evaluate('return !document.querySelector(".office-feedback-form")'),'Escape closes feedback');
 await click('.office-feedbackknop');await wait(()=>evaluate('return !!document.querySelector(".office-feedback-form")'),'Feedback reopen');
 // First footer button is the actual Cancel in the unsent form; never Send.
 await click('.office-feedback .oa-modal-voet button[type=button]');await wait(()=>evaluate('return !document.querySelector(".office-feedback-form")'),'Cancel closes feedback');
 const afterGuard=await evaluate(feedbackInspect);record({feedbackAbortGuardAfter:afterGuard});assert(afterGuard?.installed&&!afterGuard.unexpected&&afterGuard.attempts.length===0&&afterGuard.guardSource===beforeGuard.guardSource);
 record({feedbackScope:'open/invalid-disabled/Escape/reopen/Cancel',noSubmitAction:true,transportAcceptance:false});
 const identity={referenceRoute:'ordinary-native-textarea',engineWordDeleteObserved:false,preflightAlreadyObserved:true,application:config.application,harness:report.harness,executionRun:process.env.GITHUB_RUN_ID,producer:config.producer,payloadSha256:contract.payloadSha256,pid:(await pids())[0],node:process.version,webkit:execFileSync('dpkg-query',['-W','libwebkit2gtk-4.1-0','webkit2gtk-driver'],{encoding:'utf8'}).trim(),fixtures:matrix.map(x=>({kind:x.kind,name:x.name,sha256:x.sha256})),source:'prior real ordinary native textarea; no editor/converter expectation'};
 assert(runtimePolicyByKind.writer,'Actual native runtime/policy receipt must precede new reference seal');identity.runtimePolicy=runtimePolicyByKind.writer;
 const sealed=seal(rows,identity),path=join(out,'references.sealed.json');
 await writeFile(path,sealed.bytes,{flag:'wx'});
 assert.equal(sha(await readFile(path)),sealed.sha256);
 record({referenceSetSealed:{path,sha256:sealed.sha256,count:rows.length,identity,sealedAt:JSON.parse(sealed.bytes).sealedAt}});
 return {path,sha256:sealed.sha256};
}

async function qualifyNativeTableCaret(item){
 // This supplemental gate is disabled until C3/source/package/host are explicitly bound.
 assert.equal(config.candidateLabel,'C3');assert.equal(config.tableCaretProbe?.enabled,true,'Table position requires a separately reviewed C3 adapter allocation');
 assert.equal(sha(await readFile(item.input)),'c32de032ca5ba726e9092a6d5fe52342fea9af6136cbbab20c5c023c1fdaf690');
 assert.deepEqual(config.tableCaretProbe.uiSourceInputs?.map(p=>p.path),['src/tekst/zoeken/ZoekPaneel.tsx','src/tekst/zoeken/ganaar.ts','src/werkruimte/Dialoog.tsx','src/i18n/locales/en/writer.json'],'Exact four ordinary GoTo/dialog/translation inputs required');
 for(const pin of config.tableCaretProbe.uiSourceInputs)assert.equal(sha(await readFile(join(sourceDir,pin.path))),pin.sha256,'Actual candidate UI source: '+pin.path);
 try{
  const result=await tableCaretSteps({press,type,click,probe,
   sourceUnchanged:async()=>assert.equal(sha(await readFile(item.input)),item.sha256),
   waitForDialog:()=>wait(()=>evaluate('return !!document.querySelector(".tw-venster[role=dialog]")'),'Real GoTo dialog must open'),
   waitForTableChoice:script=>wait(async()=>{const value=await evaluate(script);try{return qualifyGoTo(value);}catch{return false;}},'Actual single Table1 choice must qualify'),
   observe:script=>evaluate(script),
   waitForDialogClosed:()=>wait(()=>evaluate('return !document.querySelector(".tw-venster[role=dialog]")'),'Actual numeric GoTo must close dialog'),
   saveCheckpoint:save,
   inspectTable:async(file,phase)=>{
    const value=JSON.parse(execFileSync('python3',['-B',join(here,'table-oracle.py'),item.input,file,'--phase',phase],{encoding:'utf8'}));
    await writeFile(file+'.table-position.json',JSON.stringify(value,null,2));record({tableSavedPosition:value});return value;
   }
  });
  record({tableCaretQualification:result});return result;
 }catch(error){
  record({tableCaretQualificationFailure:{error:String(error),stack:error.stack}});
  // A wrong marker/Undo/save is not an isolatable engine result. Stop before word-delete.
  throw new Error('STOP: table caret positive control not qualified',{cause:error});
 }
}

try{
 assert.deepEqual(config.runtimePolicy?.sources?.map(p=>p.path),policyPaths,'C3 needs exact independently pinned policy sources before driver/app');
 runtimePolicyProbe=buildPolicyProbe(await Promise.all(config.runtimePolicy.sources.map(async pin=>({...pin,bytes:await readFile(join(sourceDir,pin.path))}))));
 await writeFile(join(out,'runtime-policy-script.js'),runtimePolicyProbe.script);
 clipboardPrecheck=JSON.parse(await readFile('.local/clipboard-precheck.json'));assert.equal(clipboardPrecheck.status,'passed-cli-UTF8-only');assert.equal(clipboardPrecheck.executionRun,process.env.GITHUB_RUN_ID);assert.equal(clipboardPrecheck.harness,report.harness);assert.deepEqual(await toolIdentity(),clipboardPrecheck.tool);record({clipboardPrecheck});
 assert.deepEqual(await pids(),[]);assert(process.env.OOS_DRIVER_INSTALL_ROOT);assert.equal(execFileSync('cargo',['install','--list','--root',process.env.OOS_DRIVER_INSTALL_ROOT],{encoding:'utf8'}).split('\n').find(x=>x.startsWith('tauri-driver ')),'tauri-driver v2.1.0:');
 await mkdir(join(env.XDG_CONFIG_HOME,'org.openaec.office-studio'),{recursive:true});await writeFile(join(env.XDG_CONFIG_HOME,'org.openaec.office-studio','voorkeuren.json'),JSON.stringify({taal:'en',updates:{automatisch:false}}));
 const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));port=server.address().port;await new Promise(r=>server.close(r));
 driver=spawn('tauri-driver',['--port',String(port)],{env,detached:true,stdio:['ignore','pipe','pipe']});for(const stream of [driver.stdout,driver.stderr])stream.on('data',b=>driverLog+=b);
 await wait(async()=>(await request('GET','/status'))?.ready,'Tauri driver ready');
 const fixtures=join(out,'fixtures');execFileSync('python3',['-B',join(here,'files.py'),'prepare',fixtures],{cwd:sourceDir,stdio:'inherit'});
 const matrix=JSON.parse(await readFile(join(fixtures,'matrix.json')));
 for(const {kind,preflight:pre,cases} of nativePhases(matrix)){
  record({phaseStart:{kind,preflight:!!pre,cases:cases.map(c=>c.name)}});
  const file=join(out,`${kind}-working.${kind==='writer'?'docx':'pptx'}`);
  if(pre){currentBaseline=pre.input;await copyFile(pre.input,file);
  const first=await launch(kind,file);await type('!');await save(kind+'-preflight-save',pre.text+'!');
  if(kind==='writer'){referenceSeal=await feedbackControls(matrix.filter(x=>x.kind==='writer'&&referenceNames.includes(x.name)),matrix);await focus(kind);await save('writer-feedback-document-isolation',pre.text+'!');}
  await closeNormally();
  const second=await launch(kind,file);assert.notEqual(second,first);await type('?');await save(kind+'-preflight-reopen-type',pre.text+'!?');await closeNormally();
  }
  for(const item of cases){
   assert.equal(sha(await readFile(item.input)),item.sha256);currentBaseline=item.input;await copyFile(item.input,file);const initialPid=await launch(kind,file);
   try{
   await save(`${kind}-${item.name}-before`,item.text);
   if(kind==='writer'&&item.name==='table')await qualifyNativeTableCaret(item);
   if(item.name==='history'){
    await press(K.BACK,K.CTRL);await save(kind+'-history-deleted','Een mooi ');await press('z',K.CTRL);await save(kind+'-history-undo',item.text);await press('y',K.CTRL);await save(kind+'-history-redo','Een mooi ');await closeNormally();
    const nextPid=await launch(kind,file);assert.notEqual(nextPid,initialPid);await type('nieuw');await save(kind+'-newpid-reopen-type','Een mooi nieuw');
   }else if(item.name==='repeat'){await keys([down(K.CTRL),down(K.BACK),up(K.BACK),down(K.BACK),up(K.BACK),up(K.CTRL)]);await save(kind+'-repeat','een ');}
   else if(item.name==='rapid'){await keys([...(' nieuw')].flatMap(k=>[down(k),up(k)]).concat([down(K.CTRL),down(K.BACK),up(K.BACK),up(K.CTRL),down(K.BACK),up(K.BACK)]).concat([...'!'].flatMap(k=>[down(k),up(k)])));await save(kind+'-rapid','Een mooi woord!');}
   else if(item.name==='ordinary'){await press(K.BACK);await save(kind+'-ordinary','Een mooi woor');}
   else{for(const key of item.keys||[]){if(key==='SHIFT_LEFT')await press(K.LEFT,K.SHIFT);else await press(K[key]);}await probe(kind+'-'+item.name+'-before-delete');
    assert(referenceSeal,'No product word-delete before completed sealed native references');
    const expected=referenceNames.includes(item.name)?expectedFromSeal(await readFile(referenceSeal.path),referenceSeal.sha256,item.name,item.text,item.keys):item.expected;
    record({engineComparisonStart:{kind,name:item.name,referenceSha256:referenceSeal.sha256,expected,at:new Date().toISOString()}});
    await press(K.BACK,K.CTRL);await save(kind+'-'+item.name,expected);}
   await closeNormally();assert.equal(sha(await readFile(item.input)),item.sha256);report.cases.push({kind,name:item.name,status:'passed',sourceSha256:item.sha256});
   }catch(error){
    if(!(error instanceof SavedXmlMismatch)||error.evidence.name===`${kind}-${item.name}-before`)throw error;
    const receipt=await closeNormally();const failure=isolatedAfterClose(error,receipt);
    assert.equal(sha(await readFile(item.input)),item.sha256,'Independent source unchanged after mismatch');
    report.cases.push({kind,name:item.name,sourceSha256:item.sha256,...failure});firstFunctionalError||=error;
    await writeFile(join(out,'progress.json'),JSON.stringify(report,null,2));
    if(item.name==='table')throw error; // Last independent route: no test after any table failure.
   }
  }
 }
 report.status=firstFunctionalError?'failed-scoped-functional':'passed-scoped-native';primaryError||=firstFunctionalError;
}catch(e){
 primaryError=e;report.status='failed';report.error=String(e.stack||e);
 cleanupMode=true;failureObservationDeadline=Math.min(cleanupDeadline,Date.now()+3000);
 if(session&&Date.now()<failureObservationDeadline){
  report.failureFocus=await probe('failure-before-cleanup').catch(error=>({unavailable:String(error)}));
  report.failureScreenshot=await optionalScreenshot({url:`http://127.0.0.1:${port}/session/${session}/screenshot`,deadline:failureObservationDeadline,store:bytes=>writeFile(join(out,'failure.png'),bytes)});
 }
 failureObservationDeadline=undefined;
}
finally{
 cleanupMode=true;
 // Only our dedicated hosted VM/app is allowed here. Forced fallback cannot turn any gate green.
 const remaining=await pids();if(remaining.length){report.cleanup.forcedOwnedApplication=remaining;for(const pid of remaining)try{process.kill(pid,'SIGTERM');}catch{}}
 if(session)try{await request('DELETE',`/session/${session}`);}catch{}
 if(driver?.pid){try{process.kill(-driver.pid,'SIGTERM');}catch{}}
 for(let i=0;i<30&&driver?.exitCode===null;i++)await delay(100);
 report.cleanup.ownedApplicationExited=!(await pids()).length;report.cleanup.driverExited=!driver||driver.exitCode!==null||driver.signalCode!==null;
 report.cleanup.residualProfileProcesses=await profileProcesses();report.cleanup.finishedAt=Date.now();report.cleanup.insideReserve=Date.now()<cleanupDeadline;
 if(!report.cleanup.insideReserve){report.status='failed-cleanup-budget';primaryError||=Error('Cleanup reserve exceeded');}
 if(report.cleanup.ownedApplicationExited&&report.cleanup.driverExited&&!report.cleanup.residualProfileProcesses.length){assert(profile.startsWith(out+'/'));await rm(profile,{recursive:true,force:true});report.cleanup.ownedProfileDisposed=true;}
 if(!report.cleanup.ownedApplicationExited||!report.cleanup.driverExited||report.cleanup.residualProfileProcesses.length||report.cleanup.forcedOwnedApplication){report.status='failed-normal-lifecycle-or-cleanup';primaryError||=Error('Normal lifecycle/cleanup incomplete');}
 await writeFile(join(out,'driver.log'),driverLog);await writeFile(join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
}
if(primaryError)throw primaryError;
