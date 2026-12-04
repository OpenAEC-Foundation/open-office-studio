/** Released49.6 native template/SaveAs qualification. Disabled until explicit root allocation. Own consumer; no product edits. */
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {closeSync,createReadStream,openSync,readFileSync} from 'node:fs';
import {access,mkdir,readFile,writeFile,stat} from 'node:fs/promises';
import {createServer} from 'node:net';
import {dirname,join,resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {unzipSync,strFromU8} from 'fflate';
import {DOMParser} from '@xmldom/xmldom';
import {installSaveObserver} from './save-observer.mjs';
import {testCombination} from './case.mjs';
import {installNoFeedbackSendGuard,assertFeedbackGuardReady} from './feedback-guard.mjs';
import {validateRequest,validateRelease,validateProducer,validateSignature,dpiRestorationContract,canonicalDpiContract,dpiContractArgs,assertCanonicalChild} from './policy.mjs';
import {assertFreshProcess,createInteractionBudget} from './budget.mjs';
assert.equal(process.platform,'win32');
assert.equal(process.env.GITHUB_ACTIONS,'true');
assert.equal(process.env.RUNNER_ENVIRONMENT,'github-hosted');
const [manifestFile,outputDirectory]=process.argv.slice(2);assert(manifestFile&&outputDirectory);
const identity=JSON.parse(await readFile(manifestFile,'utf8'));
validateRequest(identity,{runtime:true,manifestFile});
const jobStarted=Number(process.env.COMBINATION_JOB_START_MS);assert(Number.isFinite(jobStarted)&&jobStarted>0&&jobStarted<=Date.now());
const nativeDeadline=jobStarted+23*60000; // Two minutes left for artifact upload before the 25min job cap.
const preparationDeadline=Math.min(Date.now()+8*60000,nativeDeadline-11*60000);
function prepTimeout(max){const left=preparationDeadline-Date.now();assert(left>0,'Preparation reserve exhausted before native interaction');return Math.max(1,Math.min(max,left));}
const out=resolve(outputDirectory);await mkdir(dirname(out),{recursive:true});await mkdir(out);
const sha=b=>createHash('sha256').update(b).digest('hex');
async function fileSha(path){const h=createHash('sha256');for await(const b of createReadStream(path))h.update(b);return h.digest('hex');}
const api=(path,jq)=>JSON.parse(execFileSync('gh',['api',`repos/OpenAEC-Foundation/open-office-studio/${path}`,...(jq?['--jq',jq]:[])],{encoding:'utf8',windowsHide:true,maxBuffer:4*1024*1024,timeout:prepTimeout(30000)}));
const report={status:'running',identity,jobStarted,nativeDeadline,preparationDeadline,harnessCommit:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8',windowsHide:true}).trim(),harnessSha256:sha(await readFile(new URL(import.meta.url))),checks:[],errors:[],cleanup:{},signatureObservations:[],platform:'Isolated github-hosted Windows / signed published49.6 Suite / native WebView2 and own Win32 SaveAs',limits:['Only source460c/released49.6; no currentmain25 or otherOS acceptance','Template snapshot and normal SaveAs only; no original366 or380 acceptance','Missing passive IPC remains UNKNOWN; no atomic-write internal observer claim']};
let app,browser,page,policy,installation,interactionBudget,cleanupDeadline,currentSaveObserver;
const processes=[];
const receiptTasks=[];
const ownership=new Map();
const env={...process.env,APPDATA:join(out,'profile/Roaming'),LOCALAPPDATA:join(out,'profile/Local')};
for(const key of ['GH_TOKEN','GITHUB_TOKEN','OPENAEC_CONVERSIE_PROGRAMMA','OPENAEC_CONVERSIE_PROFIEL'])delete env[key];
const documentPath=join(out,'unused-default.docx');
function cleanupTimeout(max) {
  const remaining=cleanupDeadline-Date.now();assert(remaining>0,'Bounded cleanup deadline expired');return Math.max(1,Math.min(max,remaining));
}
function abortInteraction(){
  report.interactionDeadlineAbortedAt=Date.now();
  try {void browser?.close().catch(e=>{report.cleanup.abortDisconnectError=String(e);});}catch(e){report.cleanup.abortDisconnectError=String(e);}
}
function ps(script,cleanup=false) {
  return execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], { encoding: "utf8", windowsHide: true, timeout: cleanup?cleanupTimeout(3000):interactionBudget?interactionBudget.timeout(30000):prepTimeout(30000) }).trim();
}
function signature(label,path) {
 const quoted=path.replaceAll("'","''");
 const script=`$ErrorActionPreference='Stop';$s=Get-AuthenticodeSignature -LiteralPath '${quoted}';$h=[Security.Cryptography.SHA256]::Create();@{status=$s.Status.ToString();publisher=if($s.SignerCertificate){$s.SignerCertificate.GetNameInfo([Security.Cryptography.X509Certificates.X509NameType]::SimpleName,$false)}else{''};signerSubject=$s.SignerCertificate.Subject;signerCertificateDerBase64=if($s.SignerCertificate){[Convert]::ToBase64String($s.SignerCertificate.RawData)}else{''};signerIssuer=$s.SignerCertificate.Issuer;signerThumbprint=$s.SignerCertificate.Thumbprint;signerCertificateSha256=if($s.SignerCertificate){([BitConverter]::ToString($h.ComputeHash($s.SignerCertificate.RawData))).Replace('-','').ToLowerInvariant()}else{''};timestampSubject=$s.TimeStamperCertificate.Subject;timestampThumbprint=$s.TimeStamperCertificate.Thumbprint}|ConvertTo-Json -Compress`;
 const result=JSON.parse(execFileSync('pwsh',['-NoProfile','-NonInteractive','-Command',script],{encoding:'utf8',windowsHide:true,timeout:prepTimeout(60000)}));
 report.signatureObservations.push({label,...result});validateSignature(result);
}
async function waitFor(check, label, timeout = 45_000, deadlineOverride) {
  const end = Math.min(Date.now()+timeout,deadlineOverride??interactionBudget?.expiresAt??Infinity);
  let last;
  while (Date.now() < end) {
    try { const value = await (interactionBudget&&!deadlineOverride?interactionBudget.run(check):check()); if (value) return value; } catch (e) { last = String(e); }
    await delay(200);
  }
  throw new Error(`${label}${last ? `: ${last}` : ""}`);
}
function isAlive(process_) {
  if (!process_?.pid || process_.exitCode !== null) return false;
  try { process.kill(process_.pid, 0); return true; } catch { return false; }
}
async function captureOwnership(pid) {
  const item=ownership.get(pid);assert(item);
  const {run,exe,path,port}=item;
  if(run.ownerEndedAt)return run;
  run.ownerStartedAt=Date.now();
  run.processIdentity=JSON.parse(ps(`Get-CimInstance Win32_Process -Filter 'ProcessId=${pid}' | Select-Object ProcessId,ParentProcessId,ExecutablePath,CommandLine,@{Name='CreationTimeUtc';Expression={$_.CreationDate.ToUniversalTime().ToString('o')}} | ConvertTo-Json -Compress`));
  assert.equal(resolve(run.processIdentity.ExecutablePath).toLowerCase(),resolve(exe).toLowerCase());
  assert(run.processIdentity.CommandLine.includes(path),'Actual native process command line must carry the intended document path');
  run.cdpProcessChain=JSON.parse(ps(`$taskPeer=Get-NetTCPConnection -LocalPort ${port} -State Listen | Select-Object -First 1;$taskPid=$taskPeer.OwningProcess;$taskChain=@();for($taskDepth=0;$taskPid -and $taskDepth -lt 12;$taskDepth++){$taskInfo=Get-CimInstance Win32_Process -Filter "ProcessId=$taskPid";if(!$taskInfo){break};$taskChain+=@{pid=[int]$taskInfo.ProcessId;parent=[int]$taskInfo.ParentProcessId;exe=$taskInfo.ExecutablePath};$taskPid=$taskInfo.ParentProcessId};ConvertTo-Json -InputObject @($taskChain) -Compress`));
  assert(run.cdpProcessChain.some(p=>p.pid===pid),'Actual CDP listener must belong to this newly launched app process tree');
  run.nativeStartedAt=Date.parse(run.processIdentity.CreationTimeUtc);
  const position=processes.findIndex(p=>p.record===run);
  assertFreshProcess(position>0?processes[position-1].record:null,run);
  run.ownerEndedAt=Date.now();return run;
}

async function startApplication(exe, port, path = documentPath, tableBaseline = false, arm = "owner-observed") {
  assert(["fast","owner-observed"].includes(arm));
  assert(processes.length<6,"At most six own process lifetimes");
  interactionBudget?.check();
  // A real visible native window is intentional on this disposable test host.
  app = spawn(exe, [path], { env, cwd: dirname(exe), stdio: ["ignore", "pipe", "pipe"] });
  const run = { pid: app.pid, executable: exe, stdout: "", stderr: "" };
  const previousPid=processes.at(-1)?.record.pid;
  processes.push({ process: app, record: run });
  run.requestedDocument=path;run.arm=arm;ownership.set(app.pid,{run,exe,path,port});
  for (const type of ["stdout", "stderr"]) app[type].on("data", b => run[type] = (run[type] + b).slice(-32_000));
  app.once("error", e => run.error = String(e));
  app.once("exit", (code, signal) => run.exit = { code, signal, at:Date.now() });
  assert.notEqual(run.pid,previousPid,"Each restart must use a distinct PID; reuse is inconclusive");
  await waitFor(async () => {
    if (run.error || app.exitCode !== null) throw new Error(JSON.stringify(run));
    try {
      const connected=await chromium.connectOverCDP(`http://127.0.0.1:${port}`,{timeout:interactionBudget?interactionBudget.timeout(1000):1000});
      if(interactionBudget?.signal.aborted){void connected.close().catch(()=>{});interactionBudget.check();}
      browser=connected;return true;
    }catch{return false;}
  }, "Actual installed WebView2 must be accessible", 90_000);
  page = await waitFor(() => browser.contexts().flatMap(c => c.pages()).find(p => /tauri|localhost/.test(p.url())), "Native page");
  page.setDefaultTimeout(interactionBudget?interactionBudget.timeout(30000):30000);
  // Native IPC remains untouched. The sole network guard aborts external feedback to prevent any accidental live send; never supplies a receipt.
  run.ipcReceipts=[];run.saveObservations=[];currentSaveObserver=installSaveObserver(page,run.saveObservations);
  const commands=new Set(['claim_systeembestand','lees_werkbestand','bewaar_document','vergeet_werkbestand','conversie_status']);
  const commandOf=request=>{try{return decodeURIComponent(new URL(request.url()).pathname.slice(1));}catch{return '';}};
  run.ipcObservationLimit='Passive network observation begins only after CDP attach; absent events do not establish absent IPC. conversie_status supplies a post-attach visibility control.';
  page.on('request',request=>{
    const command=commandOf(request);if(!commands.has(command))return;
    receiptTasks.push((async()=>{
      const h=await request.allHeaders();const token=h['x-office-token'];
      run.ipcReceipts.push({kind:'request',command,at:Date.now(),format:h['x-office-ext']??null,tokenSha256:token?sha(Buffer.from(token)):null});
    })().catch(e=>run.ipcReceipts.push({kind:'observation-error',error:String(e)})));
  });
  page.on('response',response=>{
    const command=commandOf(response.request());if(!commands.has(command)||command==='lees_werkbestand')return;
    receiptTasks.push((async()=>{
      const body=await response.json();
      run.ipcReceipts.push({kind:'response',command,at:Date.now(),httpStatus:response.status(),status:body?.status??null,tokenSha256:body?.token?sha(Buffer.from(body.token)):null,name:body?.naam??null});
    })().catch(e=>run.ipcReceipts.push({kind:'observation-error',command,error:String(e)})));
  });
  page.on("pageerror", e => report.errors.push(String(e)));
  run.feedbackRequests=await installNoFeedbackSendGuard(page.context(),()=>{report.errors.push('Feedback network attempt blocked: NO SEND test');});run.feedbackGuardReady=true;
  await page.waitForFunction(() => typeof window.__TAURI_INTERNALS__?.invoke === "function");
  assert.equal(await page.evaluate(() => Boolean(window.__writerApis || window.__writerWarmup)), false, "No compiled diagnostic editor bridge");
  await page.waitForFunction(table => document.fonts.status === "loaded" && Boolean(document.querySelector(table==='pptx'?'[data-testid=pptx-slide-canvas]':table==='xlsx'?'[data-testid=xlsx-formula-input]':'.canvas-page canvas')) && (table!==true || [...document.querySelectorAll('[role="table"]')].some(e => !e.closest("[hidden],[inert]") && e.getAttribute("aria-colcount") === "3")), tableBaseline);
  await page.waitForFunction(() => { const b = document.querySelector(".office-snelknop:has(.lucide-save-all)"); return b && !b.disabled; });
  run.appIdentifier = await page.evaluate(() => window.__TAURI_INTERNALS__.invoke("plugin:app|identifier"));
  assert.equal(run.appIdentifier, "org.openaec.office-studio");
  run.runtimeStatus = await page.evaluate(() => window.__TAURI_INTERNALS__.invoke("conversie_status"));
  run.runtimeStatusLimit="Observed only; no converter or bundled-runtime acceptance for modern OOXML.";
  run.startReadyAt=Date.now();
  if(arm==="owner-observed")await captureOwnership(app.pid);
  return app.pid;
}
async function closeApplication(discard = false) {
  interactionBudget?.check();
  let error;
  try { await page.locator(".office-vensterknop-sluiten").click(); } catch (e) { error = e; }
  if(discard)await waitFor(async()=>{
    if(!isAlive(app))return true;
    const d=page.getByRole('alertdialog');
    if(await d.count())await d.getByRole('button',{name:/Don.t save|Discard changes/}).click();
    return !isAlive(app);
  },'Own synthetic unsaved changes must close through real discard');
  await waitFor(() => !isAlive(app), "Normal native window close must fully exit");
  await waitFor(() => app.exitCode !== null, "Native exit code");
  assert.equal(app.exitCode, 0, "Normal native close exits successfully");
  // WebView2 can disconnect before the click acknowledgement reaches CDP.
  // Accept that transport outcome only after the owned app actually exits0.
  if (error && !/closed|disconnected/i.test(String(error))) throw error;
  await browser?.close().catch(() => {});
  browser = undefined; page = undefined;
}

try {
  assert.equal(ps("@(Get-Process -Name open-office-studio -ErrorAction SilentlyContinue).Count"),'0','No app may intercept the private test');
  const run=api(`actions/runs/${identity.runId}/attempts/1`);
  const job=api(`actions/runs/${identity.runId}/attempts/1/jobs?per_page=100`).jobs.find(j=>j.id===identity.producerJobId);
  validateProducer(run,job,api(`git/commits/${identity.applicationCommit}`).tree.sha);
  const ref=api(`git/ref/tags/${identity.tag}`);let tagObject=ref.object;
  if(tagObject.type==='tag')tagObject=api(`git/tags/${tagObject.sha}`).object;
  assert.equal(tagObject.type,'commit');assert.equal(tagObject.sha,identity.applicationCommit);
  const release=api(`releases/${identity.releaseId}`),asset=release.assets.find(a=>a.id===identity.assetId);validateRelease(release,asset);
  report.producerBinding={run,job,release,asset};
  if(identity.runDpiBaselinePreflight===true){
    const path=join(out,'dpi-baseline-preflight.json'),deadline=Date.now()+prepTimeout(5000),helperStartedAt=Date.now();const canonical=dpiRestorationContract(identity)===canonicalDpiContract;
    report.dpiBaselinePreflight={requested:true,deadline,scope:'No input before installer download; baseline only, not post-Save restoration'};
    try{
      execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-File','qa/windows-saveas496-20261204/dpi-preflight.ps1',...dpiContractArgs(identity),'-Nonce',identity.nonce,'-OutputRoot',out,'-ReportPath',path,'-DeadlineMs',String(deadline)],{env:{...env,OOS_SAVEAS496_NONCE:identity.nonce},windowsHide:true,stdio:'pipe',timeout:Math.max(1,deadline-Date.now())});
      if(canonical)report.dpiBaselinePreflight.helperExitCode=0;
      const actual=JSON.parse(await readFile(path,'utf8').then(s=>s.replace(/^\uFEFF/,'')));report.dpiBaselinePreflight.actual=actual;
      if(canonical)assertCanonicalChild(actual,process.pid,helperStartedAt);
      assert.equal(actual.passed,true);assert.equal(actual.status,'PASS_DPI_BASELINE_ONLY');assert.equal(actual.noInput,true);
      assert(actual.finished<=deadline,'Shared absolute five-second preflight budget');
    }finally{
      // Retain a partial/error report too; absent diagnostics never qualify the probe.
      report.dpiBaselinePreflight.raw=await readFile(path,'utf8').catch(()=>null);
    }
  }
  const installer=join(out,'installer-setup.exe');
  const response=await fetch(asset.browser_download_url,{signal:AbortSignal.timeout(prepTimeout(180000))});assert.equal(response.status,200);
  const fd=openSync(installer,'wx');let bytes=0;
  try {for await(const chunk of response.body){bytes+=chunk.length;assert(bytes<=identity.packageBytes);await import('node:fs').then(fs=>fs.writeSync(fd,chunk));}}finally{closeSync(fd);}
  report.installerDownload={assetId:identity.assetId,actualBytes:(await stat(installer)).size,streamBytes:bytes,actualSha256:await fileSha(installer),expectedBytes:identity.packageBytes,expectedSha256:identity.packageSha256,measuredAt:Date.now()};
  await writeFile(join(out,'installer-download.json'),JSON.stringify(report.installerDownload,null,2));
  assert.equal(report.installerDownload.actualBytes,identity.packageBytes);assert.equal(bytes,identity.packageBytes);assert.equal(report.installerDownload.actualSha256,identity.packageSha256);
  const afterRelease=api(`releases/${identity.releaseId}`);validateRelease(afterRelease,afterRelease.assets.find(a=>a.id===identity.assetId));
  signature('published signed installer',installer);
  report.checks.push({name:'Official release/source/tree/tag/successful Windows job and full public asset SHA256 before input'});
  const payload=join(out,'payload');await mkdir(payload);
  const sevenZip='C:\\Program Files\\7-Zip\\7z.exe';
  const extraction=execFileSync(sevenZip,['e','-y','-r',`-o${payload}`,installer,'open-office-studio.exe'],{encoding:'utf8',windowsHide:true,timeout:prepTimeout(180000)});
  await writeFile(join(out,'payload-extraction.log'),extraction);
  const payloadExe=join(payload,'open-office-studio.exe'),payloadBytes=await readFile(payloadExe);
  assert(payloadBytes.length>64&&payloadBytes.subarray(0,2).equals(Buffer.from('MZ')));
  const pe=payloadBytes.readUInt32LE(0x3c);assert(pe>=64&&pe+26<=payloadBytes.length);
  assert(payloadBytes.subarray(pe,pe+4).equals(Buffer.from('PE\0\0')));
  assert.equal(payloadBytes.readUInt16LE(pe+4),0x8664);assert.equal(payloadBytes.readUInt16LE(pe+24),0x20b);
  signature('signed independent NSIS payload',payloadExe);
  report.payloadExecutableSha256=sha(payloadBytes);
  await mkdir(env.APPDATA,{recursive:true});await mkdir(env.LOCALAPPDATA,{recursive:true});
  installation=join(out,'installed');
  execFileSync(installer,['/S',`/D=${installation}`],{env,windowsHide:true,timeout:prepTimeout(600000),stdio:'inherit'});
  const exe=join(installation,'open-office-studio.exe');await access(exe);await access(join(installation,'uninstall.exe'));
  const installed=await readFile(exe);report.installedExecutableSha256=sha(installed);
  assert.equal(installed.length,payloadBytes.length);assert.equal(report.installedExecutableSha256,report.payloadExecutableSha256);
  signature('signed installed application',exe);signature('signed installed uninstaller',join(installation,'uninstall.exe'));
  report.fileVersion=ps(`(Get-Item -LiteralPath '${exe.replaceAll("'","''")}').VersionInfo.ProductVersion`);
  assert([identity.version,identity.version+'.0'].includes(report.fileVersion));
  report.checks.push({name:'Full official release asset hash; independently extracted x64 payload equals installed PE/version; four actual Valid signatures and timestamps'});
  const server=createServer();await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const port=server.address().port;await new Promise(done=>server.close(done));
  env.WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=`--remote-debugging-port=${port} --remote-debugging-address=127.0.0.1`;
  env.WEBVIEW2_USER_DATA_FOLDER=join(out,'webview-profile');policy=join(out,'policy-state.json');
  execFileSync('pwsh',['-NoProfile','-File','qa/windows-saveas496-20261204/webview2.ps1','-Phase','Enable','-StateFile',policy,'-Port',String(port)],{env,windowsHide:true,stdio:'inherit',timeout:prepTimeout(15000)});
  assert(Date.now()+11*60000<=nativeDeadline,'Reserve full interaction plus cleanup before opening app');
  async function observeFile(path){const a=await stat(path);const windows=JSON.parse(ps(`$f=Get-Item -LiteralPath '${path.replaceAll("'", "''")}';@{attributes=$f.Attributes.ToString();readonly=$f.IsReadOnly}|ConvertTo-Json -Compress`));return{at:Date.now(),bytes:a.size,mtimeMs:a.mtimeMs,birthtimeMs:a.birthtimeMs,windowsAttributes:windows.attributes,windowsReadonly:windows.readonly};}
  const result=await testCombination({out,exe,port,identity,getOwnedPid:()=>app.pid,getOwnedCreationUtc:()=>processes.at(-1).record.processIdentity.CreationTimeUtc,deadline:()=>interactionBudget.expiresAt,getSaveObserver:()=>currentSaveObserver,observeFile,startApplication,closeApplication,getPage:()=>page,waitFor,report,captureOwnership,profileBinding:{APPDATA:env.APPDATA,LOCALAPPDATA:env.LOCALAPPDATA,webview:env.WEBVIEW2_USER_DATA_FOLDER},setInteractionBudget:b=>{interactionBudget=b;},abortInteraction,assertFeedbackGuard:()=>assertFeedbackGuardReady(page.context(),processes.at(-1).record.feedbackRequests)});
  assert.deepEqual(report.errors,[]);assert(processes.length<=6);assert(processes.every(p=>p.record.feedbackRequests.length===0),'No feedback network attempt is allowed');
  for(const p of processes){assert.equal(p.record.exit.code,0);assert(!p.record.forcedCleanup);}
  report.status=result.status;
} catch(error) {
  report.status='failed';report.error=String(error.stack||error);process.exitCode=1;
  if(report.templateQualification)report.templateQualification.failure=report.error;
  cleanupDeadline=Date.now()+60000;report.cleanup.startedAt=Date.now();
  if(page){
    const observer=createInteractionBudget(cleanupTimeout(5000),{onExpire:()=>{try{void browser?.close().catch(()=>{});}catch{}}});
    try {
      await observer.run(async()=>{
        report.failureState=await page.evaluate(()=>({title:document.title,active:document.activeElement?.outerHTML.slice(0,700),dialogs:[...document.querySelectorAll('[role="dialog"]')].map(e=>e.textContent.slice(0,2000))})).catch(()=>null);
        observer.check();
        await page.screenshot({path:join(out,'failure.png'),timeout:observer.timeout(2000)}).catch(()=>{});
      });
    }catch(e){report.cleanup.failureObservationError=String(e);}
    finally{observer.dispose();}
  }
} finally {
  cleanupDeadline??=Date.now()+60000;report.cleanup.startedAt??=Date.now();
  await Promise.race([Promise.allSettled(receiptTasks),delay(2000)]);
  await Promise.race([browser?.close().catch(()=>{}),delay(2000)]);
  for(const {process:proc,record} of processes){
    try {
      if(isAlive(proc)){
        const actual=ps(`(Get-CimInstance Win32_Process -Filter 'ProcessId=${proc.pid}').ExecutablePath`,true);
        if(resolve(actual).toLowerCase()===resolve(record.executable).toLowerCase()){proc.kill();record.forcedCleanup=true;}
      }
      await waitFor(()=>!isAlive(proc),'Owned process cleanup',5000,cleanupDeadline);
    }catch(e){(report.cleanup.processErrors??=[]).push({pid:record.pid,error:String(e)});process.exitCode=1;}
  }
  report.processes=processes.map(p=>p.record);report.cleanup.ownedAppsClosed=processes.every(p=>!isAlive(p.process));
  if(policy){
    try {execFileSync('pwsh',['-NoProfile','-File','qa/windows-saveas496-20261204/webview2.ps1','-Phase','Restore','-StateFile',policy],{env,windowsHide:true,stdio:'inherit',timeout:cleanupTimeout(15000)});report.cleanup.policyRestored=true;}
    catch(e){report.cleanup.policyError=String(e);process.exitCode=1;}
  }
  if(installation&&report.cleanup.ownedAppsClosed){
    try {await access(join(installation,'uninstall.exe'));execFileSync(join(installation,'uninstall.exe'),['/S',`_?=${installation}`],{env,windowsHide:true,timeout:cleanupTimeout(30000)});report.cleanup.uninstallerExited=true;}
    catch(e){report.cleanup.uninstallError=String(e);process.exitCode=1;}
  }
  if(!report.cleanup.ownedAppsClosed||process.exitCode)report.status='failed';
  report.cleanup.finishedAt=Date.now();report.cleanup.maxBudgetMs=60000;
  report.cleanup.localComputerUseOrRecordingStarted=false;
  report.cleanup.limit='Uninstaller exit is recorded; no separate remaining-file inventory is claimed.';
  await writeFile(join(out,'report.json'),JSON.stringify(report,null,2));
  console.log(JSON.stringify({status:report.status,error:report.error,cleanup:report.cleanup}));
}
