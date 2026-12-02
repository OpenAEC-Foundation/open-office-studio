/** Disabled without a separately reviewed Q request. Never changes application C. */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { SOURCE,TREE,OUT,QA_ROOT,hash,inventory,sourceInputs,verifyQa,assertSupervised } from './db-contract.mjs';
const [requestPath,requestSha256]=process.argv.slice(2);assert(requestPath&&/^[a-f0-9]{64}$/.test(requestSha256??''),'Request and exact request SHA required');
const requestBytes=await fs.readFile(requestPath);assert.equal(hash(requestBytes),requestSha256);const r=JSON.parse(requestBytes);assert.equal(r.schemaVersion,2);assert.equal(r.executionApproved,true,'DB build is not allocated');assert.equal(r.route,'/');assert.equal(r.base,'/');assert.equal(r.outDir,OUT);assertSupervised(r);
assert(Number.isSafeInteger(r.deadlineEpochMs)&&Date.now()+120000<r.deadlineEpochMs,'Fresh bounded deadline with cleanup reserve required');
r.repo=await fs.realpath(r.repo);const qa=await verifyQa(r),before=await sourceInputs(r),output=path.join(r.repo,OUT);
await fs.lstat(output).then(()=>{throw Error('DB output already exists: no overwrite or retry');},error=>{if(error.code!=='ENOENT')throw error;});
const artifact=path.resolve(r.repo,r.artifactDir);assert(path.relative(r.repo,artifact).replaceAll(path.sep,'/').startsWith('.local/'));await fs.mkdir(artifact,{recursive:false});
const receipt={schemaVersion:2,kind:'DATABASE_ROOT_PRODUCTION_FRONTEND',allocationStartEpochMs:r.allocationStartEpochMs,deadlineEpochMs:r.deadlineEpochMs,supervisorPid:process.ppid,source:SOURCE,tree:TREE,version:r.version,route:'/',base:'/',outDir:OUT,entryConfig:'apps/database-studio/vite.config.ts',lockSha256:r.sourceInputSha256['pnpm-lock.yaml'],sourceInputs:before,producer:{qaCommit:r.qaCommit,entryPath:QA_ROOT+'producer.mjs',executedEntrySha256:hash(await fs.readFile(fileURLToPath(import.meta.url))),executedModuleSha256:qa[QA_ROOT+'db-contract.mjs'],verifiedQaFiles:qa},requestSha256,steps:[],passed:false};
const require=createRequire(path.join(r.repo,'package.json'));
const steps=[['database-license-prestep',['scripts/kopieer-licenties.mjs','--database']],['typescript-noemit',[path.join(path.dirname(require.resolve('typescript/package.json')),'bin/tsc'),'--noEmit']],['database-vite-default-root',[path.join(path.dirname(require.resolve('vite/package.json')),'bin/vite.js'),'build','--config','apps/database-studio/vite.config.ts']],['unmodified-database-checker',['scripts/controleer-database-bundel.mjs']]];
try{
  for(const [name,args] of steps){const remaining=r.deadlineEpochMs-Date.now()-120000;assert(remaining>0,'Absolute DB deadline cleanup reserve reached');const child=spawnSync(process.execPath,args,{cwd:r.repo,env:{...process.env},encoding:null,timeout:remaining,maxBuffer:32*1024*1024});const stdout=child.stdout??Buffer.alloc(0),stderr=child.stderr??Buffer.alloc(0);await fs.writeFile(path.join(artifact,name+'.stdout'),stdout);await fs.writeFile(path.join(artifact,name+'.stderr'),stderr);receipt.steps.push({name,command:[process.execPath,...args],status:child.status,signal:child.signal,error:child.error?String(child.error):null,stdoutSha256:hash(stdout),stderrSha256:hash(stderr)});assert.equal(child.status,0,name+' failed; preserve original output, no retry');}
  assert.deepEqual(await sourceInputs(r),before,'Application input changed during DB producer');receipt.files=await inventory(output);receipt.passed=true;
}catch(error){receipt.failure=String(error.stack??error);process.exitCode=1;}
finally{try{assert.deepEqual(await sourceInputs(r),before);receipt.sourceUnchangedAtFinish=true;}catch(error){receipt.sourceUnchangedAtFinish=false;receipt.sourceAuditFailure=String(error);receipt.passed=false;process.exitCode=1;}receipt.finishedUTC=new Date().toISOString();await fs.writeFile(path.join(artifact,'receipt.json'),JSON.stringify(receipt,null,2)+'\n');console.log(JSON.stringify({passed:receipt.passed,source:SOURCE,qaCommit:r.qaCommit,receipt:path.join(artifact,'receipt.json'),failure:receipt.failure}));}
