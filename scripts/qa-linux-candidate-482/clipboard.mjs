/** Only an owned disposable Xvfb clipboard. No DOM/React/editor setter. */
import assert from 'node:assert/strict';
import {spawn,spawnSync,execFileSync} from 'node:child_process';
import {readFile,readdir,realpath,stat,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
import {dirname,join,resolve} from 'node:path';
import {scopeGuard,byteGuard,cleanupGuard} from './clipboard-contract.mjs';
const here=dirname(fileURLToPath(import.meta.url)),hash=b=>createHash('sha256').update(b).digest('hex');
async function info(pid){const data=await readFile(`/proc/${pid}/status`,'utf8');return {ppid:Number(data.match(/^PPid:\s+(\d+)/m)?.[1]),uid:Number(data.match(/^Uid:\s+(\d+)/m)?.[1])};}
export async function ownScope(){
 assert.equal(process.platform,'linux');assert.equal(process.env.GITHUB_ACTIONS,'true');assert.equal(process.env.RUNNER_ENVIRONMENT,'github-hosted');
 const display=process.env.DISPLAY||'',authority=await realpath(process.env.XAUTHORITY||'/missing');assert(/^\/tmp\/xvfb-run[^/]*\/Xauthority$/.test(authority));
 const ancestors=new Set();let current=process.pid;for(let n=0;n<40&&current>1;n++){ancestors.add(current);current=(await info(current)).ppid;}
 const found=[];
 for(const pid of await readdir('/proc'))if(/^\d+$/.test(pid))try{
  if(!((await realpath(`/proc/${pid}/exe`)).endsWith('/Xvfb')))continue;
  const args=(await readFile(`/proc/${pid}/cmdline`)).toString().split('\0'),state=await info(pid);
  if(args[1]!==display.replace(/\.0$/,''))continue;
  const index=args.indexOf('-auth');const auth=index>=0?await realpath(args[index+1]):null;
  found.push({platform:process.platform,githubActions:process.env.GITHUB_ACTIONS,runnerEnvironment:process.env.RUNNER_ENVIRONMENT,display,ownedDisplay:args[1],xvfbPid:Number(pid),parentIsAncestor:ancestors.has(state.ppid),uidMatches:state.uid===process.getuid(),authorityMatches:auth===authority&&(await stat(authority)).uid===process.getuid()});
 }catch{}
 assert.equal(found.length,1,'Exactly our isolated Xvfb required');scopeGuard(found[0]);return found[0];
}
export async function toolIdentity(){
 const path=await realpath(execFileSync('which',['xclip'],{encoding:'utf8'}).trim());assert.equal(path,'/usr/bin/xclip');
 const packageVersion=execFileSync('dpkg-query',['-W','-f=${Version}','xclip'],{encoding:'utf8'}).trim();assert.equal(packageVersion,'0.13-2');
 const version=spawnSync(path,['-version'],{encoding:'utf8',timeout:2000});assert.equal(version.status,0);
 const label=version.stdout+version.stderr;assert(/xclip version 0\.13/.test(label));
 return {path,packageVersion,version:label.trim(),sha256:hash(await readFile(path))};
}
export async function withUtf8Clipboard(text,callback,expectedTool,signal){
 const scope=await ownScope(),tool=await toolIdentity();if(expectedTool)assert.deepEqual(tool,expectedTool,'Clipboard tool changed since precheck');
 const bytes=Buffer.from(text,'utf8'),receipt={scope,tool,sourceBytes:bytes.length,sourceSha256:hash(bytes),foreground:true,ownedChild:false,exited:false};
 let child,result,primary;
 try{
  if(signal?.aborted)throw signal.reason;
  child=spawn(tool.path,['-display',scope.display,'-selection','clipboard','-target','UTF8_STRING','-quiet','-loops','0','-in'],{stdio:['pipe','ignore','pipe']});
  let errors='';child.stderr.on('data',b=>errors+=b);child.stdin.on('error',()=>{});await once(child,'spawn');
  receipt.pid=child.pid;assert.equal(await realpath(`/proc/${child.pid}/exe`),tool.path);assert.equal((await info(child.pid)).ppid,process.pid);receipt.ownedChild=true;
  child.stdin.end(bytes);
  const end=Date.now()+3000;let actual,lastError;
  while(Date.now()<end){
   if(signal?.aborted)throw signal.reason;
   assert(child.exitCode===null&&child.signalCode===null,'Clipboard owner exited/daemonized before paste');
   try{actual=execFileSync(tool.path,['-display',scope.display,'-selection','clipboard','-target','UTF8_STRING','-out'],{timeout:700,maxBuffer:65536,stdio:['ignore','pipe','pipe']});if(actual.equals(bytes))break;}catch(e){lastError=String(e);}
   await delay(30);
  }
  if(actual){receipt.observedReadbackSha256=hash(actual);receipt.observedReadbackBytes=actual.length;}
  byteGuard(text,actual);receipt.readbackSha256=hash(actual);receipt.readbackBytes=actual.length;
  result=await callback(receipt);receipt.ownerStderr=errors;
 }catch(e){primary=e;}
 finally{
  if(child){
   if(child.exitCode===null&&child.signalCode===null)child.kill('SIGTERM');
   for(let n=0;n<40&&child.exitCode===null&&child.signalCode===null;n++)await delay(25);
   if(child.exitCode===null&&child.signalCode===null){child.kill('SIGKILL');for(let n=0;n<20&&child.exitCode===null&&child.signalCode===null;n++)await delay(25);}
   receipt.exited=child.exitCode!==null||child.signalCode!==null;receipt.exitCode=child.exitCode;receipt.signalCode=child.signalCode;
  }
  try{cleanupGuard(receipt);}catch(e){primary=Error(`Clipboard cleanup failed; original=${primary||''}; ${e}`);}
 }
 if(primary){primary.clipboardReceipt=receipt;throw primary;}
 return {value:result,receipt};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 assert.equal(process.argv[2],'--precheck');const config=JSON.parse(await readFile(join(here,'plan.json')));assert(config.ready&&config.allocation?.approved,'BLOCKED: no clipboard precheck allocation');
 assert.equal(process.env.OOS_ALLOCATION_TOKEN,config.allocation.token);assert.equal(process.env.GITHUB_WORKFLOW_REF,config.allocation.workflowRef);
 const samples=['Een mooi woord  ','één café','cafe\u0301','Hoi 👩‍👩‍👧‍👦'];const receipts=[];
 const report={status:'running-cli-precheck',executionRun:process.env.GITHUB_RUN_ID,harness:process.env.GITHUB_SHA,receipts,nativePasteTested:false};let failure;
 try{for(const text of samples){const tested=await withUtf8Clipboard(text,async()=>({cliOnly:true}));receipts.push(tested.receipt);}report.tool=receipts[0].tool;report.status='passed-cli-UTF8-only';}
 catch(error){report.status='failed-cli-precheck';report.error=String(error.stack||error);report.failureReceipt=error.clipboardReceipt;failure=error;}
 const target=resolve(process.argv[3]);await mkdir(dirname(target),{recursive:true});await writeFile(target,JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(report));if(failure)throw failure;
}
