/** Supervised child only: same browser body, truthful local identity, old output. */
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {sha256} from './contract.mjs';
import {globalBudget} from './budget.mjs';
import {validateLocalRequest,validateLocalClock,assertLocalOwnership,verifyLocalQa,verifyLocalInputs,loadReference} from './local-contract.mjs';
import {applicationLibraries} from './dependencies.mjs';
import {consumePrepared} from './run.mjs';
const qaRoot=resolve(fileURLToPath(new URL('../../../',import.meta.url)));
export async function consumeLocal(requestPath,requestSha256){
  const requestBytes=await readFile(requestPath);assert.equal(sha256(requestBytes),requestSha256);const request=validateLocalRequest(JSON.parse(requestBytes));assertLocalOwnership(request);
  validateLocalClock(request,await readFile(request.local.clockPath));
  const budget=globalBudget(request.deadlines,{workHandoffMs:1000,cleanupReserveMs:5000});
  await budget.work('local source and QA',()=>verifyLocalQa(request,qaRoot));const {contracts}=await budget.work('canonical supervisor reference',()=>loadReference(qaRoot));
  const bound=await budget.work('root-qualified existing C2 output',()=>verifyLocalInputs(request,qaRoot,contracts));
  const libraries=await budget.work('qualified AppRoot dependencies',()=>applicationLibraries(bound.appRoot));
  return consumePrepared({request,requestBytes,shared:{scope:request.local.executionId},budget,bound,libraries});
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  try{assert.equal(process.argv.length,4);const result=await consumeLocal(resolve(process.argv[2]),process.argv[3]);console.log(JSON.stringify({passed:result.passed,localExecution:result.localExecution}));process.exitCode=result.passed?0:1;}
  catch(error){console.error('NOT_STARTED_OR_FAILED_LOCAL_CHILD: '+error.stack);process.exitCode=3;}
}
