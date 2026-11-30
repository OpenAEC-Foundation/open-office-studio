/** Five standalone frontend variants only. No Suite/Database/app-native builder. */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import {SOURCE,TREE,FIVE,QA_ROOT,hash,validateScope,assertSupervised,verifyQa,sourceInputs,qualifySpellingCache} from './office-contract.mjs';
import * as base from './office-base-contracts.mjs';
const [file,digest]=process.argv.slice(2);assert(file&&/^[a-f0-9]{64}$/.test(digest??''));const bytes=await fs.readFile(file);assert.equal(hash(bytes),digest);const r=JSON.parse(bytes);assert.equal(r.executionApproved,true);validateScope(r,true);assertSupervised(r);
r.repo=await fs.realpath(r.repo);assert.equal(process.cwd(),r.repo);const qa=await verifyQa(r),before=await sourceInputs(r),spellingCache=await qualifySpellingCache(r);
const belowLocal=p=>{const rel=path.relative(r.repo,path.resolve(r.repo,p)).replaceAll(path.sep,'/');assert(rel.startsWith('.local/')&&!rel.includes('..'));return rel;};
const absent=async p=>fs.lstat(p).then(()=>{throw Error('Fresh output required; no reuse/overwrite/retry: '+p);},e=>{if(e.code!=='ENOENT')throw e;});
for(const key of FIVE){const p=r.packages[key];assert.equal(p.route,'/office/');assert.equal(p.builderPath,'scripts/writer-proefbuild.mjs');belowLocal(p.outDir);assert.equal(p.receipt,p.outDir+'.build.json');await absent(path.resolve(r.repo,p.outDir));await absent(path.resolve(r.repo,p.receipt));}
const artifact=path.resolve(r.repo,r.artifactDir);belowLocal(r.artifactDir);await fs.mkdir(artifact,{recursive:false});
const summary={source:SOURCE,tree:TREE,version:r.version,qaCommit:r.qaCommit,requestSha256:digest,allocationStartEpochMs:r.allocationStartEpochMs,deadlineEpochMs:r.deadlineEpochMs,spellingCache,verifiedQaFiles:qa,actualProducerSha256:hash(await fs.readFile(fileURLToPath(import.meta.url))),packages:[],passed:false};
try{
  for(const key of FIVE){
    assert.deepEqual(await sourceInputs(r),before);const p=r.packages[key],remaining=r.deadlineEpochMs-Date.now()-120000;assert(remaining>0,'Shared deadline cleanup reserve reached');
    const env={...process.env,VITE_STUDIO_VARIANT:key,OFFICE_TEST_SOURCE:SOURCE,OOS_LETTERTYPEN_OFFLINE:'1',OOS_WOORDENBOEKEN_OFFLINE:'1'};delete env.VITE_DATABASE_APP;delete env.npm_lifecycle_event;
    const args=['scripts/writer-proefbuild.mjs','build',p.outDir,'/office/'],result=spawnSync(process.execPath,args,{cwd:r.repo,env,timeout:remaining,maxBuffer:32*1024*1024,encoding:null,windowsHide:true});
    const stdout=result.stdout??Buffer.alloc(0),stderr=result.stderr??Buffer.alloc(0);await fs.writeFile(path.join(artifact,key+'.stdout'),stdout,{flag:'wx'});await fs.writeFile(path.join(artifact,key+'.stderr'),stderr,{flag:'wx'});
    const record={key,status:result.status,signal:result.signal,error:result.error?String(result.error):null,command:[process.execPath,...args],stdoutSha256:hash(stdout),stderrSha256:hash(stderr)};summary.packages.push(record);assert.equal(result.status,0,'Original '+key+' failure retained; no retry');
    const receiptBytes=await fs.readFile(path.resolve(r.repo,p.receipt)),receiptSha256=hash(receiptBytes);const pkg=await base.verifyPackage({...r,packages:{[key]:{...p,receiptSha256}}},key);assert.deepEqual(await sourceInputs(r),before);
    const envelope={schema:'HOSTED_C2_ACTUAL_VARIANT_V1',source:SOURCE,tree:TREE,version:r.version,variant:key,route:'/office/',outDir:p.outDir,receipt:p.receipt,receiptSha256,qaCommit:r.qaCommit,producerSha256:summary.actualProducerSha256,builderPath:p.builderPath,builderCanonicalSha256:r.sourceInputSha256[p.builderPath],actualWorkingBuilderSha256:before[p.builderPath].executedWorkingSha256,environment:{VITE_STUDIO_VARIANT:key,VITE_DATABASE_APP:null,OFFICE_TEST_SOURCE:SOURCE,OOS_LETTERTYPEN_OFFLINE:'1',OOS_WOORDENBOEKEN_OFFLINE:'1',npm_lifecycle_event:null},allocationStartEpochMs:r.allocationStartEpochMs,deadlineEpochMs:r.deadlineEpochMs,status:0,sourceUnchanged:true,sourceInputs:before,actualArguments:args,outputFiles:Object.keys(pkg.receiptData.files).length,stdoutSha256:hash(stdout),stderrSha256:hash(stderr)};
    const envelopeFile=path.join(artifact,key+'.variant.json'),envelopeBytes=Buffer.from(JSON.stringify(envelope,null,2)+'\n');await fs.writeFile(envelopeFile,envelopeBytes,{flag:'wx'});Object.assign(record,{receipt:p.receipt,receiptSha256,variantEnvelope:belowLocal(envelopeFile),variantEnvelopeSha256:hash(envelopeBytes),outputFiles:envelope.outputFiles});
  }
  summary.passed=true;
}catch(error){summary.failure=String(error.stack??error);process.exitCode=1;}
finally{
  try{assert.deepEqual(await sourceInputs(r),before);summary.sourceUnchangedAtFinish=true;}catch(error){summary.sourceUnchangedAtFinish=false;summary.sourceAuditFailure=String(error);summary.passed=false;process.exitCode=1;}
  summary.finishedUTC=new Date().toISOString();await fs.writeFile(path.join(artifact,'summary.json'),JSON.stringify(summary,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(summary));
}
