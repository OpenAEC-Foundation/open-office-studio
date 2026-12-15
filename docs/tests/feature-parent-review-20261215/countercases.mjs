import { strict as assert } from 'node:assert';
import fsp from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';
import path from 'node:path';
import { fileURLToPath,pathToFileURL } from 'node:url';
import ts from 'typescript';
import { authorize,checkClock,APP_SOURCE,APP_TREE,PRIVATE_REF } from '../../../qa/feature-round-20261215/authority.mjs';
import { routePlan,buildReceiptOptions,ROUTE_MS } from '../../../qa/feature-round-20261215/run.mjs';
const root=process.cwd(),parent='531a8f0a099f0354d9ef9a545e4423487cfd8089';
const sha=b=>createHash('sha256').update(b).digest('hex');
const template=JSON.parse(readFileSync('qa/feature-round-20261215/request.disabled.json'));
const now=Date.parse('2026-12-15T10:00:00Z');
const request={...template,executionApproved:true,qaSource:parent,qaTree:execFileSync('git',['rev-parse',parent+'^{tree}'],{encoding:'utf8'}).trim(),nonce:'c'.repeat(32),manifestSha256:sha(readFileSync('qa/feature-round-20261215/manifest.json')),consumer447ReviewSha256:'059ea0a202fa088fbc03044f4dbed5ef11cd0cbbf3602fc229d74e39473b6119',consumer448ReviewSha256:'c73dbdb519fdd808e95c5791e3074e88d599bd0943bb3e37434767ccc9547352',issuedAtUTC:'2026-12-15T09:59:59Z',startNotAfterUTC:'2026-12-15T10:04:59Z',stopAtUTC:'2026-12-15T11:00:00Z',inputStopAtUTC:'2026-12-15T10:50:00Z'};
const env={CI:'true',GITHUB_ACTIONS:'true',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'feature-private',GITHUB_RUN_ID:'123',GITHUB_ACTOR:'jungle-diff',GITHUB_TRIGGERING_ACTOR:'jungle-diff',GITHUB_REPOSITORY:'OpenAEC-Foundation/open-office-studio',RUNNER_OS:'Linux',GITHUB_REF:PRIVATE_REF,GITHUB_SHA:parent,GITHUB_WORKFLOW_SHA:parent,GITHUB_WORKFLOW_REF:`OpenAEC-Foundation/open-office-studio/.github/workflows/office-tab-focus.yml@${PRIVATE_REF}`,FEATURE_PURPOSE:'feature447448'};
const auth=r=>{const raw=Buffer.from(JSON.stringify(r));return authorize({raw,expectedHash:sha(raw),env,now});};
assert.equal(auth(request).request.consumer448ReviewSha256,request.consumer448ReviewSha256);
const wrong={...request,consumer448ReviewSha256:'e'.repeat(64)};
assert.equal(auth(wrong).request.consumer448ReviewSha256,wrong.consumer448ReviewSha256);
// Isolate the exact main function. Only its import.meta URL is projected to the original URL.
// Source qualification is a dependency adapter here; actual tree/manifest checks are tested separately.
const runPath=path.resolve('qa/feature-round-20261215/run.mjs');
const source=readFileSync(runPath,'utf8'),ast=ts.createSourceFile('run.mjs',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
const declaration=ast.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text==='main');assert.ok(declaration);
const original=declaration.getText(ast),isolated=original.replaceAll('import.meta.url',JSON.stringify(pathToFileURL(runPath).href));
const temporary=await fsp.mkdtemp(path.join(root,'.local/feature-parent-peer-'));const appRoot=path.join(temporary,'app');
await fsp.mkdir(path.join(appRoot,'scripts'),{recursive:true});await fsp.mkdir(path.join(appRoot,'.local'));
const helper=execFileSync('git',['show',parent+':scripts/writer-proefbuild.mjs']);
await fsp.writeFile(path.join(appRoot,'scripts/writer-proefbuild.mjs'),helper);
const realNow=Date.now,started=realNow(),plan={firstStepAtMs:started,workEndMs:started+35*60000,cleanupEndMs:started+40*60000,uploadEndMs:started+43*60000,absoluteEndMs:Date.parse('2026-12-15T13:50:00Z'),request:{appSource:APP_SOURCE,appTree:APP_TREE,qaSource:parent,qaTree:request.qaTree,inputStopAtUTC:'2026-12-15T13:40:00Z'},requestSha256:'a'.repeat(64)};
let helperReached=0,settled=false,finalError;
const originalRealpath=fsp.realpath;
fsp.realpath=(p,...args)=>{if(path.resolve(String(p))===appRoot){helperReached++;return new Promise(()=>{});}return originalRealpath(p,...args);};syncBuiltinESMExports();
const fakeSource=()=>({model:'separately qualified source dependency, no runtime source acceptance from this model'});
const write=(p,x)=>fsp.writeFile(p,JSON.stringify(x)+'\n',{flag:'wx'});
const main=new Function('loadPlan','checkClock','ROUTE_MS','path','fs','write','qualifySources','qaRoot','routePlan','buildReceiptOptions','superviseOwnCommand','process','fileURLToPath','pathToFileURL','sha256','detail',`return (${isolated});`)(()=>plan,checkClock,ROUTE_MS,path,fsp,write,fakeSource,root,routePlan,buildReceiptOptions,()=>{throw Error('NO_SUPERVISOR_REACHED');},process,fileURLToPath,pathToFileURL,sha,e=>({message:String(e)}));
try {
 void main(appRoot).then(()=>{settled=true;},e=>{settled=true;finalError=String(e);});
 await new Promise(r=>setTimeout(r,60));assert.equal(helperReached,1);
 Date.now=()=>plan.cleanupEndMs+1;assert.throws(()=>checkClock(plan));
 await new Promise(r=>setTimeout(r,25));assert.equal(settled,false);
 console.log(JSON.stringify({status:'REPRODUCED_PARENT_CLOCK_AND_REVIEW_BINDING_GAPS',parent,incorrect448ReviewAccepted:wrong.consumer448ReviewSha256,canonicalHelperSha256:sha(helper),isolatedMainOriginalFunctionSha256:sha(original),modelDependencyAdapter:'Only source qualifier adapted and import.meta URL projected. Canonical verifier actually imported; its own realpath is held by a built-in model.',canonicalHelperReached:helperReached,virtualElapsedFromFirstMs:Date.now()-started,unsettledBeyondOriginalCleanupEnd:!settled,finalError:finalError??null,routeOrBrowserChildrenStarted:0,allocationOrCIHostOrNetwork:0,localProof:temporary},null,2));
} finally {Date.now=realNow;fsp.realpath=originalRealpath;syncBuiltinESMExports();}
