/** Root-only Windows-local parent. Does not create/reset its required parent clock. */
import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile,lstat} from 'node:fs/promises';
import {writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {sha256,assertOutputParents} from './contract.mjs';
import {validateLocalRequest,validateLocalClock,verifyLocalQa,loadReference} from './local-contract.mjs';
const qaRoot=resolve(fileURLToPath(new URL('../../../',import.meta.url)));
export async function superviseLocal(requestPath,requestSha256){
  requestPath=resolve(requestPath);const raw=await readFile(requestPath);assert.equal(sha256(raw),requestSha256,'Frozen root request changed');
  const r=validateLocalRequest(JSON.parse(raw));const clockRaw=await readFile(r.local.clockPath);validateLocalClock(r,clockRaw);
  const out=resolve(r.output.root);await assertOutputParents(qaRoot,out);await lstat(out).then(()=>assert.fail('Never reuse local parent output'),e=>assert.equal(e.code,'ENOENT'));await mkdir(out,{recursive:true});
  const hard=setTimeout(()=>{try{writeFileSync(join(out,'local-hard-stop.json'),JSON.stringify({status:'TIMEOUT',executionId:r.local.executionId,at:Date.now(),cleanupUnconfirmed:true}));}finally{process.exit(124);}},Math.max(1,r.deadlines.uploadDeadlineEpochMs-Date.now()));
  try{
    await verifyLocalQa(r,qaRoot);const {superviseOwnCommand}=await loadReference(qaRoot);
    const env={...process.env,D27_LOCAL_SUPERVISED:'1',D27_LOCAL_PARENT_PID:String(process.pid),D27_LOCAL_EXECUTION_ID:r.local.executionId,D27_LOCAL_CLOCK_SHA:r.local.clockSha256,D27_LOCAL_DEADLINE:String(r.deadlines.cleanupDeadlineEpochMs)};
    delete env.GH_TOKEN;delete env.GITHUB_TOKEN;
    const result=await superviseOwnCommand({command:process.execPath,args:[fileURLToPath(new URL('./local-runner.mjs',import.meta.url)),requestPath,requestSha256],cwd:qaRoot,env,deadlineEpochMs:r.deadlines.cleanupDeadlineEpochMs,receiptPath:join(out,'supervisor.json'),metadata:{kind:'windows-headless-local',executionId:r.local.executionId,source:r.c2,qa:r.qa,requestSha256,clockSha256:r.local.clockSha256,supervisorReference:'80e94507446109eca2320cae9b48430ea7956850'}});
    const outcome={kind:'windows-headless-local',executionId:r.local.executionId,supervisor:result,passed:false,githubExecution:false,originalProducerConclusion:'failure',claims:{native:false,build:false,artifactDownload:false}};
    if(result.status==='PASS'&&result.ownedRootExitObserved===true&&!result.timedOut){
      const report=JSON.parse(await readFile(join(out,'consumer/report.json')));outcome.passed=report.passed===true&&report.localExecution?.executionId===r.local.executionId&&Date.now()<r.deadlines.cleanupDeadlineEpochMs;
    }
    outcome.finishedAtMs=Date.now();await writeFile(join(out,'local-outcome.json'),JSON.stringify(outcome,null,2));return outcome;
  }finally{clearTimeout(hard);}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  try{assert.equal(process.argv.length,4,'Usage: node local-supervisor.mjs <root-request.json> <request-sha256>');const result=await superviseLocal(process.argv[2],process.argv[3]);console.log(JSON.stringify(result));process.exitCode=result.passed?0:1;}
  catch(error){console.error('NOT_STARTED_OR_FAILED_LOCAL: '+error.stack);process.exitCode=3;}
}
