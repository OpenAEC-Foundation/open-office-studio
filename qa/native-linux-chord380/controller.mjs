/** Reviewed native W3C/owned-lifecycle core; only the XLSX launch adapter is new. */
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {mkdir,readFile,writeFile,readdir,realpath,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createServer} from 'node:net';
import {join,basename} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {pointerActions} from './pointer.mjs';
import {UI_SOURCE,readinessProbe,awaitCompleteUI} from './readiness.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
export async function createController({config,contract,out,here,report}){
 assert(config.ready&&config.allocation?.approved,'BLOCKED: unallocated native controller');
 assert.equal(process.platform,'linux');assert.equal(process.env.GITHUB_ACTIONS,'true');assert.equal(process.env.RUNNER_ENVIRONMENT,'github-hosted');
 assert.equal(process.env.OOS_ALLOCATION_TOKEN,config.allocation.token);assert.equal(process.env.GITHUB_WORKFLOW_REF,config.allocation.workflowRef);
 const app='/usr/bin/open-office-studio',profile=join(out,'profile'),receipts=join(out,'launch-receipts');await mkdir(receipts,{recursive:true});
 const env={...process.env,OOS_LAUNCH_RECEIPTS:receipts,XDG_CONFIG_HOME:join(profile,'config'),XDG_DATA_HOME:join(profile,'data'),GDK_BACKEND:'x11',LIBGL_ALWAYS_SOFTWARE:'1',WEBKIT_DISABLE_DMABUF_RENDERER:'1'};
 let session,driver,port,driverLog='',currentFile,currentReceipt,lastClosedPid,primaryError,fieldProcessBinding;
 const jobStart=Number(process.env.OOS_JOB_START_EPOCH)*1000;assert(Number.isFinite(jobStart));
 const workDeadline=Math.min(jobStart+22*60*1000,Date.now()+15*60*1000,Date.parse(config.timing.workStopUtc)),cleanupDeadline=Math.min(jobStart+23*60*1000,Date.parse(config.timing.cleanupStopUtc));
 report.budget={jobStart,workDeadline,cleanupDeadline,uploadDeadline:jobStart+25*60*1000};
 let deadline=workDeadline,cleanupMode=false,failureObservationDeadline;
 const shutdown=new AbortController();for(const signal of ['SIGTERM','SIGINT'])process.once(signal,()=>{deadline=Date.now();shutdown.abort(Error('Allocated host deadline/stop'));});
 const record=v=>report.steps.push(v);
async function request(method,route,body,optionalDeadline){
 assert(optionalDeadline===undefined||Number.isFinite(optionalDeadline),'Finite optional deadline only');
 const phaseDeadline=Math.min(cleanupMode?Math.min(cleanupDeadline,failureObservationDeadline??Infinity):deadline,optionalDeadline??Infinity);
 assert(Date.now()<phaseDeadline,'Absolute allocated phase deadline exceeded');
 const response=await fetch(`http://127.0.0.1:${port}${route}`,{method,headers:{'content-type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:cleanupMode?AbortSignal.timeout(Math.max(1,Math.min(10000,phaseDeadline-Date.now()))):AbortSignal.any([shutdown.signal,AbortSignal.timeout(Math.max(1,Math.min(30000,phaseDeadline-Date.now())))])});
 const result=await response.json();if(!response.ok||result.value?.error){const error=Error(JSON.stringify(result));error.webdriverError=result.value?.error;throw error;}return result.value;
}
const evaluate=(script,args=[],optionalDeadline)=>request('POST',`/session/${session}/execute/sync`,{script,args},optionalDeadline);
const evaluateAsync=(script,args=[])=>request('POST',`/session/${session}/execute/async`,{script,args});
async function wait(check,message,ms=45000){const end=Math.min(cleanupMode?cleanupDeadline:deadline,Date.now()+ms);let last;while(Date.now()<Math.min(end,cleanupMode?cleanupDeadline:deadline)){try{const value=await check();if(value)return value;}catch(e){last=String(e);}await delay(150);}throw Error(`${message}; ${last||''}`);}
async function pids(){const ids=[];for(const pid of await readdir('/proc'))if(/^\d+$/.test(pid)){try{if(await realpath(`/proc/${pid}/exe`)===await realpath(app))ids.push(Number(pid));}catch{}}return ids;}
async function profileProcesses(){const rows=[];for(const pid of await readdir('/proc'))if(/^\d+$/.test(pid)){try{const e=(await readFile(`/proc/${pid}/environ`)).toString().split('\0');if(e.includes('XDG_CONFIG_HOME='+env.XDG_CONFIG_HOME))rows.push({pid:Number(pid),executable:await realpath(`/proc/${pid}/exe`)});}catch{}}return rows;}
async function element(css,optionalDeadline){const value=await request('POST',`/session/${session}/element`,{using:'css selector',value:css},optionalDeadline);return value['element-6066-11e4-a52e-4f735466cecf'];}
async function click(css){const id=await element(css);await request('POST',`/session/${session}/element/${id}/click`,{});}
const down=value=>({type:'keyDown',value}),up=value=>({type:'keyUp',value});
async function keys(actions,optionalDeadline){await request('POST',`/session/${session}/actions`,{actions:[{type:'key',id:'native-keyboard',actions}]},optionalDeadline);await request('DELETE',`/session/${session}/actions`,undefined,optionalDeadline);}
async function press(key,modifier,optionalDeadline){await keys([...(modifier?[down(modifier)]:[]),down(key),up(key),...(modifier?[up(modifier)]:[])],optionalDeadline);}
async function type(text,optionalDeadline){await keys([...text].flatMap(k=>[down(k),up(k)]),optionalDeadline);}
const K={CTRL:'\uE009',SHIFT:'\uE008',HOME:'\uE011',END:'\uE010',LEFT:'\uE012',BACK:'\uE003',ESC:'\uE00C'};
async function probe(label){const value=await evaluate(`const e=document.activeElement;return {documentHasFocus:document.hasFocus(),active:e?{tag:e.tagName,role:e.getAttribute('role'),testid:e.getAttribute('data-testid'),connected:e.isConnected,readOnly:!!e.readOnly,contentEditable:e.isContentEditable}:null,start:e?.selectionStart??null,end:e?.selectionEnd??null,selection:String(getSelection()),keys:window.__candidateKeyTrace||[]}`);record({label,focus:value});await writeFile(join(out,'progress.json'),JSON.stringify(report,null,2));return value;}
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

 async function start(){
  assert.deepEqual(await pids(),[],'No pre-existing Suite on own fresh host');
  assert.equal(sha(await readFile(app)),contract.payloadSha256,'Installed ELF equals independently extracted released payload');
  assert.equal(execFileSync('cargo',['install','--list','--root',process.env.OOS_DRIVER_INSTALL_ROOT],{encoding:'utf8'}).split('\n').find(x=>x.startsWith('tauri-driver ')),'tauri-driver v2.1.0:');
  await mkdir(join(env.XDG_CONFIG_HOME,'org.openaec.office-studio'),{recursive:true});await writeFile(join(env.XDG_CONFIG_HOME,'org.openaec.office-studio','voorkeuren.json'),JSON.stringify({taal:'en',thema:'light',updates:{automatisch:false}}));
  const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));port=server.address().port;await new Promise(r=>server.close(r));
  driver=spawn('tauri-driver',['--port',String(port)],{env,detached:true,stdio:['ignore','pipe','pipe']});for(const stream of [driver.stdout,driver.stderr])stream.on('data',b=>driverLog+=b);
  await wait(async()=>(await request('GET','/status'))?.ready,'Tauri driver ready');
 }
 async function launch(file){
  assert.deepEqual(await pids(),[],'No previous Suite process');currentFile=file;
  const created=await request('POST','/session',{capabilities:{alwaysMatch:{'tauri:options':{application:join(here,'launcher.py'),args:[file]}}}});session=created.sessionId;assert(session);
  // One original, clipped launch window. Requests share this absolute deadline;
  // restoration retains the original work ceiling and never renews its budget.
  const priorDeadline=deadline,readyDeadline=Math.min(deadline,Date.now()+90000);
  deadline=readyDeadline;
  try{
   assert.deepEqual({commit:config.application.commit,tree:config.application.tree,version:config.application.version},{commit:UI_SOURCE.commit,tree:UI_SOURCE.tree,version:UI_SOURCE.version});
   for(const pin of UI_SOURCE.inputs){const bytes=await readFile(join(process.env.OOS_CANDIDATE_SOURCE,pin.path));assert.equal(bytes.length,pin.bytes);assert.equal(sha(bytes),pin.sha256);}
   const initialIds=await pids();assert.equal(initialIds.length,1);const readyPid=initialIds[0];assert.notEqual(readyPid,lastClosedPid);
   assert.equal(sha(await readFile(`/proc/${readyPid}/exe`)),contract.payloadSha256);
   const binding={session,pid:readyPid,source:{commit:UI_SOURCE.commit,tree:UI_SOURCE.tree,version:UI_SOURCE.version,payloadSha256:contract.payloadSha256}};
   await awaitCompleteUI({expected:binding,deadline:readyDeadline,signal:shutdown.signal,record,pause:(ms,signal)=>delay(ms,undefined,{signal}),read:async()=>{
    assert.deepEqual(await pids(),[readyPid],'Actual owned PID must remain the same throughout readiness');
    return {...await evaluate(readinessProbe,[basename(file)]),binding:{...binding,session}};
   }});
  }finally{deadline=shutdown.signal.aborted?Math.min(priorDeadline,Date.now()):priorDeadline;}
  const tab=await evaluate(`const e=document.querySelector('.office-tab[aria-selected="true"]');return e?{text:e.textContent,kind:e.getAttribute('data-soort')}:null`);
  assert(tab?.kind==='xlsx'&&tab.text.includes(basename(file)),'Intended XLSX selected');record({actualTab:tab,file});
  assert.equal(await evaluate('return typeof window.__TAURI_INTERNALS__?.invoke'),'function');
  const identity=await evaluateAsync(`const done=arguments[arguments.length-1];Promise.all(['plugin:app|identifier','plugin:app|version','plugin:app|name'].map(cmd=>window.__TAURI_INTERNALS__.invoke(cmd))).then(v=>done({id:v[0],version:v[1],name:v[2],userAgent:navigator.userAgent,platform:navigator.platform})).catch(e=>done({error:String(e)}))`);
  assert.equal(identity.id,config.application.id);assert.equal(identity.version,config.application.version);assert.equal(identity.name,config.application.name);assert(/^Linux/i.test(identity.platform));
  const ids=await pids();assert.equal(ids.length,1);const pid=ids[0];assert.notEqual(pid,lastClosedPid);
  assert.equal(sha(await readFile(`/proc/${pid}/exe`)),contract.payloadSha256);
  const names=await wait(async()=>{for(const n of await readdir(receipts)){if(!n.endsWith('.json'))continue;const r=JSON.parse(await readFile(join(receipts,n)));if(r.pid===pid&&r.state==='running')return n;}},'Owned actual launcher running receipt');currentReceipt=join(receipts,names);
  record({identity,pid,actualExecutable:await realpath(`/proc/${pid}/exe`),launcherReceipt:JSON.parse(await readFile(currentReceipt))});
  report.lifecycle.push({event:'launch',pid,file,actualExecutable:await realpath(`/proc/${pid}/exe`),ownProfile:env.XDG_CONFIG_HOME});
  await evaluate(`window.__candidateKeyTrace=[];for(const type of ['keydown','keyup','beforeinput','input'])window.addEventListener(type,e=>window.__candidateKeyTrace.push({type:e.type,key:e.key??null,ctrl:e.ctrlKey??null,shift:e.shiftKey??null,inputType:e.inputType??null,data:e.data??null,target:e.target?.tagName,testid:e.target?.getAttribute?.('data-testid')??null}),true)`);
  return pid;
 }
 function fieldClock(ms){
  assert(ms===undefined||ms===10000||ms===45000,'Only existing field windows');
  return {deadline:Math.min(deadline,ms===undefined?Infinity:Date.now()+ms),signal:shutdown.signal};
 }
 async function fieldBinding(end){
  assert(!cleanupMode&&Number.isFinite(end)&&Date.now()<Math.min(deadline,end));
  if(shutdown.signal.aborted)throw shutdown.signal.reason;
  const ids=await pids();assert.equal(ids.length,1);const owned=JSON.parse(await readFile(currentReceipt));
  assert(owned.state==='running'&&owned.pid===ids[0]);assert.deepEqual(owned.command,[app,currentFile]);assert.deepEqual(owned.forwardedSignals,[]);
  const ready=report.steps.findLast(v=>v.uiReadiness)?.uiReadiness;assert.equal(ready?.status,'complete-two-stable-observations');
  assert.equal(ready.binding.session,session);assert.equal(ready.binding.pid,ids[0]);
  const stat=(await readFile(`/proc/${ids[0]}/stat`,'utf8'));const startTicks=stat.slice(stat.lastIndexOf(')')+2).trim().split(/\s+/)[19];assert(/^\d+$/.test(startTicks));
  const processKey={session,pid:ids[0],startTicks,launcherStarted:owned.started};
  if(fieldProcessBinding?.session===session)assert.deepEqual(processKey,fieldProcessBinding,'Same owned process instance');
  else{assert.equal(sha(await readFile(`/proc/${ids[0]}/exe`)),contract.payloadSha256);fieldProcessBinding=processKey;}
  assert(Date.now()<Math.min(deadline,end));if(shutdown.signal.aborted)throw shutdown.signal.reason;
  return {...ready.binding,process:processKey,fileName:basename(currentFile)};
 }
 async function fieldElement(selector,end){
  assert(['.rekenblad-naamvak','[data-testid="xlsx-formula-input"]'].includes(selector));
  return {'element-6066-11e4-a52e-4f735466cecf':await element(selector,end)};
 }
 async function capture(name){
  const previous=deadline;deadline=Math.min(deadline,Date.now()+3000);
  try{const value=await request('GET',`/session/${session}/screenshot`);const bytes=Buffer.from(value,'base64');assert(bytes.length>8&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])));await writeFile(join(out,name+'.png'),bytes);record({nativeScreenshot:{name,sha256:sha(bytes),bytes:bytes.length,pixelReview:'pending artifact visual audit'}});}
  finally{deadline=previous;}
 }
 async function clickPoint(point,optionalDeadline){
  await request('POST',`/session/${session}/actions`,pointerActions(point),optionalDeadline);
  await request('DELETE',`/session/${session}/actions`,undefined,optionalDeadline);
 }
 async function failure(error){primaryError=error;report.status='failed';report.error=String(error.stack||error);cleanupMode=true;failureObservationDeadline=Math.min(cleanupDeadline,Date.now()+3000);if(session&&Date.now()<failureObservationDeadline)report.failureFocus=await probe('failure-before-cleanup').catch(e=>({unavailable:String(e)}));failureObservationDeadline=undefined;}
 async function cleanup(){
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
 return primaryError;
 }
 return {start,launch,closeNormally,capture,clickPoint,failure,cleanup,evaluate,probe,wait,press,type,click,K,record,fieldClock,fieldBinding,fieldElement};
}
