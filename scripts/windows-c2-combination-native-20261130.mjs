/** C3 Windows pending #27/#380 acceptance. Disabled until allocator binds the one existing Suite package. */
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
import {installSaveObserver} from './windows-c2-save-observer-20261130.mjs';
import {testCombination} from './windows-c2-combination-case-20261130.mjs';
import {installNoFeedbackSendGuard,assertFeedbackGuardReady} from './windows-c2-combination-feedback-guard-20261130.mjs';
import {validateCombinationRequest,validateSelectedWindowsJob} from './windows-c2-combination-policy-20261130.mjs';
import {assertFreshProcess,createInteractionBudget} from './windows-c2-combination-budget-20261130.mjs';
assert.equal(process.platform,'win32');
assert.equal(process.env.GITHUB_ACTIONS,'true');
assert.equal(process.env.RUNNER_ENVIRONMENT,'github-hosted');
const [manifestFile,outputDirectory]=process.argv.slice(2);assert(manifestFile&&outputDirectory);
const identity=JSON.parse(await readFile(manifestFile,'utf8'));
validateCombinationRequest(identity,{runtime:true,manifestFile});
const jobStarted=Number(process.env.COMBINATION_JOB_START_MS);assert(Number.isFinite(jobStarted)&&jobStarted>0&&jobStarted<=Date.now());
const nativeDeadline=jobStarted+23*60000; // Two minutes left for artifact upload before the 25min job cap.
const preparationDeadline=Math.min(Date.now()+8*60000,nativeDeadline-11*60000);
function prepTimeout(max){const left=preparationDeadline-Date.now();assert(left>0,'Preparation reserve exhausted before native interaction');return Math.max(1,Math.min(max,left));}
const out=resolve(outputDirectory);await mkdir(dirname(out),{recursive:true});await mkdir(out);
const sha=b=>createHash('sha256').update(b).digest('hex');
async function fileSha(path){const h=createHash('sha256');for await(const b of createReadStream(path))h.update(b);return h.digest('hex');}
const api=(path,jq)=>JSON.parse(execFileSync('gh',['api',`repos/OpenAEC-Foundation/open-office-studio/${path}`,...(jq?['--jq',jq]:[])],{encoding:'utf8',windowsHide:true,maxBuffer:4*1024*1024,timeout:prepTimeout(30000)}));
const report={status:'running',identity,jobStarted,nativeDeadline,preparationDeadline,harnessCommit:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8',windowsHide:true}).trim(),harnessSha256:sha(await readFile(new URL(import.meta.url))),checks:[],errors:[],cleanup:{},signatureObservations:[],platform:'Isolated github-hosted Windows / installed unsigned Desktop NSIS / actual WebView2 pointer and keyboard',limits:['Unsigned DEV build only; not signed release acceptance','Only C3 pending #27/#380 with network-abort feedback guard; historical C2 core results are baseline only']};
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
function signature(label, path) {
  const script = `$ErrorActionPreference='Stop';$s=Get-AuthenticodeSignature -LiteralPath '${path.replaceAll("'", "''")}';@{status=$s.Status.ToString();signerSubject=$s.SignerCertificate.Subject;signerThumbprint=$s.SignerCertificate.Thumbprint;timestampSubject=$s.TimeStamperCertificate.Subject;timestampThumbprint=$s.TimeStamperCertificate.Thumbprint}|ConvertTo-Json -Compress`;
  const result = JSON.parse(execFileSync("pwsh", ["-NoProfile", "-NonInteractive", "-Command", script], { encoding: "utf8", windowsHide: true, timeout: prepTimeout(60_000) }));
  assert.equal(result.status, 'NotSigned', `${label}: expected explicitly unsigned Desktop package`);
  assert(!result.signerSubject && !result.timestampSubject);
  report.signatureObservations.push({label,...result});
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
  assert(processes.length<16,"At most sixteen own process lifetimes");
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
  assert.equal(run.runtimeStatus.bron, "meegeleverd");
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
  const run=api(`actions/runs/${identity.runId}/attempts/${identity.producerRunAttempt}`);
  assert.equal(run.id,identity.runId);assert.equal(run.run_attempt,identity.producerRunAttempt);
  assert.equal(run.head_sha,identity.applicationCommit);assert.equal(run.path,'.github/workflows/desktop.yml');
  assert.equal(run.head_repository.full_name,'OpenAEC-Foundation/open-office-studio');
  const job=api(`actions/runs/${identity.runId}/attempts/${identity.producerRunAttempt}/jobs?per_page=100`).jobs.find(j=>j.id===identity.producerJobId);
  validateSelectedWindowsJob(job,identity);
  assert(job);assert.equal(job.name,'desktop (windows-latest)');
  assert.equal(job.run_id,identity.runId);assert.equal(job.run_attempt,identity.producerRunAttempt);
  assert.equal(job.head_sha,identity.applicationCommit);assert.equal(job.status,'completed');assert.equal(job.conclusion,'success');
  const gates=['Windows-pakket bouwen','Windows-installer werkelijk uitpakken en controleren'].map(name=>{
    const found=job.steps.filter(s=>s.name===name);assert.equal(found.length,1);
    assert.equal(found[0].status,'completed');assert.equal(found[0].conclusion,'success');return found[0];
  });
  assert.equal(api(`git/commits/${identity.applicationCommit}`).tree.sha,identity.applicationTree);
  function artifact(id,name,bytes,digest) {
    const a=api(`actions/artifacts/${id}`);
    assert.equal(a.id,id);assert.equal(a.name,name);assert.equal(a.expired,false);
    assert.equal(a.workflow_run.id,identity.runId);assert.equal(a.workflow_run.head_sha,identity.applicationCommit);
    assert.equal(a.workflow_run.repository_id,1427673882);assert.equal(a.size_in_bytes,bytes);assert.equal(a.digest,`sha256:${digest}`);
    const created=Date.parse(a.created_at);
    assert(Date.parse(job.started_at)<=created&&created<=Date.parse(job.completed_at));
    assert(gates.every(g=>Date.parse(g.completed_at)<=created));return a;
  }
  const packageArtifact=artifact(identity.artifactId,'open-office-studio-Windows',identity.archiveBytes,identity.archiveSha256);
  const reportArtifact=artifact(identity.reportArtifactId,'pakketcontrole-Windows',identity.reportArchiveBytes,identity.reportArchiveSha256);
  const reportZip=execFileSync('gh',['api',`repos/OpenAEC-Foundation/open-office-studio/actions/artifacts/${identity.reportArtifactId}/zip`],{windowsHide:true,maxBuffer:1024*1024,timeout:prepTimeout(60000)});
  assert.equal(reportZip.length,identity.reportArchiveBytes);assert.equal(sha(reportZip),identity.reportArchiveSha256);
  const reports=unzipSync(reportZip);assert.deepEqual(Object.keys(reports),['pakketcontrole-Windows.json']);
  const raw=reports['pakketcontrole-Windows.json'];assert.equal(sha(raw),identity.reportSha256);
  const receipt=JSON.parse(strFromU8(raw));
  assert.equal(receipt.platform,'windows');assert.equal(receipt.programma,'open-office-studio');assert.equal(receipt.versie,identity.version);
  assert.equal(receipt.pakketten.length,1);const packageReceipt=receipt.pakketten[0];
  assert.equal(packageReceipt.naam,identity.packageMember.split('/').at(-1));
  assert.equal(packageReceipt.bytes,identity.packageBytes);assert.equal(packageReceipt.sha256,identity.packageSha256);
  report.producerBinding={run:{id:run.id,head_sha:run.head_sha,path:run.path,run_attempt:run.run_attempt,status:run.status,conclusion:run.conclusion},job,packageArtifact,reportArtifact,receipt};
  await writeFile(join(out,'canonical-package-report.json'),raw);
  report.checks.push({name:'Exact source/tree/fix ancestry/selected successful Windows attempt/job/archive/report binding'});
  const zip=join(out,'office-artifact.zip'),fd=openSync(zip,'wx');
  try {execFileSync('gh',['api',`repos/OpenAEC-Foundation/open-office-studio/actions/artifacts/${identity.artifactId}/zip`],{windowsHide:true,stdio:['ignore',fd,'pipe'],timeout:prepTimeout(300000)});} finally {closeSync(fd);}
  assert.equal(Number(ps(`(Get-Item -LiteralPath '${zip.replaceAll("'","''")}').Length`)),identity.archiveBytes);
  assert.equal(await fileSha(zip),identity.archiveSha256);
  const installer=join(out,'installer-setup.exe');
  execFileSync('python',['-B','scripts/windows-c2-combination-zip-member-20261130.py',zip,identity.packageMember,installer],{windowsHide:true,stdio:'inherit',timeout:prepTimeout(60000)});
  assert.equal(Number(ps(`(Get-Item -LiteralPath '${installer.replaceAll("'","''")}').Length`)),identity.packageBytes);
  assert.equal(await fileSha(installer),identity.packageSha256);
  signature('unsigned Desktop installer',installer);
  const payload=join(out,'payload');await mkdir(payload);
  const sevenZip='C:\\Program Files\\7-Zip\\7z.exe';
  const extraction=execFileSync(sevenZip,['e','-y','-r',`-o${payload}`,installer,'open-office-studio.exe'],{encoding:'utf8',windowsHide:true,timeout:prepTimeout(180000)});
  await writeFile(join(out,'payload-extraction.log'),extraction);
  const payloadExe=join(payload,'open-office-studio.exe'),payloadBytes=await readFile(payloadExe);
  assert(payloadBytes.length>64&&payloadBytes.subarray(0,2).equals(Buffer.from('MZ')));
  const pe=payloadBytes.readUInt32LE(0x3c);assert(pe>=64&&pe+26<=payloadBytes.length);
  assert(payloadBytes.subarray(pe,pe+4).equals(Buffer.from('PE\0\0')));
  assert.equal(payloadBytes.readUInt16LE(pe+4),0x8664);assert.equal(payloadBytes.readUInt16LE(pe+24),0x20b);
  signature('unsigned independent NSIS payload',payloadExe);
  report.payloadExecutableSha256=sha(payloadBytes);
  await mkdir(env.APPDATA,{recursive:true});await mkdir(env.LOCALAPPDATA,{recursive:true});
  installation=join(out,'installed');
  execFileSync(installer,['/S',`/D=${installation}`],{env,windowsHide:true,timeout:prepTimeout(600000),stdio:'inherit'});
  const exe=join(installation,'open-office-studio.exe');await access(exe);await access(join(installation,'uninstall.exe'));
  const installed=await readFile(exe);report.installedExecutableSha256=sha(installed);
  assert.equal(installed.length,payloadBytes.length);assert.equal(report.installedExecutableSha256,report.payloadExecutableSha256);
  signature('unsigned installed application',exe);signature('unsigned installed uninstaller',join(installation,'uninstall.exe'));
  report.fileVersion=ps(`(Get-Item -LiteralPath '${exe.replaceAll("'","''")}').VersionInfo.ProductVersion`);
  assert([identity.version,identity.version+'.0'].includes(report.fileVersion));
  report.checks.push({name:'Full official Office ZIP and NSIS hashes; independently extracted x64 payload equals installed PE/version; explicit unsigned status'});
  const server=createServer();await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const port=server.address().port;await new Promise(done=>server.close(done));
  env.WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=`--remote-debugging-port=${port} --remote-debugging-address=127.0.0.1`;
  env.WEBVIEW2_USER_DATA_FOLDER=join(out,'webview-profile');policy=join(out,'policy-state.json');
  execFileSync('pwsh',['-NoProfile','-File','scripts/windows-c2-combination-webview2-20261130.ps1','-Phase','Enable','-StateFile',policy,'-Port',String(port)],{env,windowsHide:true,stdio:'inherit',timeout:prepTimeout(15000)});
  assert(Date.now()+11*60000<=nativeDeadline,'Reserve full interaction plus cleanup before opening app');
  async function observeFile(path){const a=await stat(path);const windows=JSON.parse(ps(`$f=Get-Item -LiteralPath '${path.replaceAll("'", "''")}';@{attributes=$f.Attributes.ToString();readonly=$f.IsReadOnly}|ConvertTo-Json -Compress`));return{at:Date.now(),bytes:a.size,mtimeMs:a.mtimeMs,birthtimeMs:a.birthtimeMs,windowsAttributes:windows.attributes,windowsReadonly:windows.readonly};}
  const result=await testCombination({out,exe,port,getSaveObserver:()=>currentSaveObserver,observeFile,completeInitialNativeSave:(target,expectedName)=>{interactionBudget.check();const log=join(out,expectedName+'.native-dialog.json');execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-File','scripts/windows-c2-new-save-dialog-20261130.ps1','-Mode','NEW_UNSAVED_INITIAL_SAVEAS','-OwnedPid',String(app.pid),'-ExpectedExe',exe,'-Target',target,'-ExpectedName',expectedName,'-DeadlineMs',String(interactionBudget.expiresAt),'-ReportPath',log],{env,windowsHide:true,timeout:interactionBudget.timeout(20000),stdio:'inherit'});interactionBudget.check();return JSON.parse(readFileSync(log,'utf8').replace(/^\uFEFF/,''));},startApplication,closeApplication,getPage:()=>page,waitFor,report,captureOwnership,profileBinding:{APPDATA:env.APPDATA,LOCALAPPDATA:env.LOCALAPPDATA,webview:env.WEBVIEW2_USER_DATA_FOLDER},setInteractionBudget:b=>{interactionBudget=b;},abortInteraction,assertFeedbackGuard:()=>assertFeedbackGuardReady(page.context(),processes.at(-1).record.feedbackRequests)});
  assert.deepEqual(report.errors,[]);assert(processes.length<=16);assert(processes.every(p=>p.record.feedbackRequests.length===0),'No feedback network attempt is allowed');
  for(const p of processes){assert.equal(p.record.exit.code,0);assert(!p.record.forcedCleanup);}
  report.status=result.status;
} catch(error) {
  report.status='failed';report.error=String(error.stack||error);process.exitCode=1;
  if(report.combination?.status==='running'){report.combination.status='inconclusive-driver-or-observation';report.combination.cause=report.error;}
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
    try {execFileSync('pwsh',['-NoProfile','-File','scripts/windows-c2-combination-webview2-20261130.ps1','-Phase','Restore','-StateFile',policy],{env,windowsHide:true,stdio:'inherit',timeout:cleanupTimeout(15000)});report.cleanup.policyRestored=true;}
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
