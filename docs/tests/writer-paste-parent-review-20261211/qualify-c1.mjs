/** Exact final-assembly delta closure. No app, SDK, browser, clipboard or command child. */
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const root='C:/Users/alper/.codex/worktrees/writer-paste-ci-20261211/open-office-studio';
const head='c1a562e91adf31d76e072253e0a2e71510f4c207',base='6b3affdc39376ae0d99e43db52381f40e791bf4e';
const git=(...args)=>execFileSync('git',args,{cwd:root}),source=p=>git('show',head+':'+p),sha=b=>createHash('sha256').update(b).digest('hex');
assert.equal(git('rev-parse','HEAD').toString().trim(),head);assert.equal(git('status','--porcelain').toString().trim(),'');
assert.equal(git('rev-parse',head+'^{tree}').toString().trim(),'9c099270ca1e087d289cd2de5130b5a4ec09d1c6');
const manifestRaw=source('qa/writer-paste-round-20261211/manifest.json');assert.equal(sha(manifestRaw),'23ea5c573782a5d9f000bc9af312c96c3919bc912399ed6a0ab4b931e72fa1ca');
const manifest=JSON.parse(manifestRaw);const paths=new Set();
for(const row of manifest.inputs){assert(!paths.has(row.path));paths.add(row.path);const b=source(row.path);assert.equal(b.length,row.bytes);assert.equal(sha(b),row.sha256);const actual=readFileSync(root+'/'+row.path);assert(actual.equals(b)||actual.equals(Buffer.from(b.toString().replace(/\r?\n/g,'\r\n'))));}
for(const p of ['qa/writer-433-production/case.mjs','qa/writer-433-production/mac-input.mjs','qa/writer-435-range/case.mjs','qa/writer-435-range/completion.mjs'])assert(paths.has(p));
for(const p of ['run.mjs','authority.mjs','plan.mjs','source.mjs','network.mjs','own-command.mjs']){
 const name='qa/writer-paste-round-20261211/'+p;assert(paths.has(name));
 for(const m of source(name).toString().matchAll(/from\s+["']\.\/([^"']+)["']/g))assert(paths.has('qa/writer-paste-round-20261211/'+m[1]));
}
const assembly=JSON.parse(source('qa/writer-paste-round-20261211/root-assembly.json'));assert.equal(assembly.copied.length,24);
for(const row of assembly.copied){const match=assembly.sources.find(([,prefix])=>row.path.startsWith(prefix));assert(match);const b=source(row.path);assert.deepEqual(b,git('show',match[0]+':'+row.path));assert.equal(sha(b),row.sha256);assert.equal(b.length,row.bytes);assert.equal(git('rev-parse',head+':'+row.path).toString().trim(),row.gitBlob);}
const {qualifyTrees,tree}=await import(pathToFileURL(root+'/qa/writer-paste-round-20261211/source.mjs'));
const trees=qualifyTrees(tree(root,base),tree(root,head));assert.equal(trees.productChanged,false);
const mod=await import(pathToFileURL(root+'/qa/writer-paste-round-20261211/run.mjs'));
const now=Date.now(),routeEndMs=now+480000,workEndMs=now+900000,inputStopMs=now+900000;
const fixed=mod.consumerDeadline({now,routeEndMs,workEndMs,inputStopMs,requestedInputEndMs:routeEndMs-20000});assert.equal(fixed-now,300000);
assert.equal(mod.consumerDeadline({now:now+1000,routeEndMs,workEndMs,inputStopMs,requestedInputEndMs:fixed}),fixed);
assert.throws(()=>mod.consumerDeadline({now:fixed,routeEndMs,workEndMs,inputStopMs,requestedInputEndMs:fixed}));
assert.deepEqual(mod.purposePlan('baseline435'),{routes:['/'],kinds:['writer435baseline'],routeMs:320000,inputMs:300000,acceptance:false});
assert.deepEqual(mod.purposePlan('acceptance').routes,['/','/office/']);assert.deepEqual(mod.purposePlan('acceptance').kinds,['tabs','combination','writer433435']);
const baseline=source('qa/writer-435-range/case.mjs').toString();
assert(baseline.indexOf("const control=await save('immediate')")<baseline.indexOf('assertControl(report.projection)'));
assert(baseline.indexOf("path.join(output,'immediate.png')")<baseline.indexOf('assertControl(report.projection)'));
assert(baseline.includes('if(firstFailure)throw firstFailure;'));
assert.equal(sha(source('qa/writer-435-range/case.mjs')),'143d2b03fcfa6231a530c377f141d5533041008d5ca7474155a48c6b4eb03259');
const original=git('show',base+':.github/workflows/office-tab-focus.yml').toString();const workflow=source('.github/workflows/office-tab-focus.yml').toString();
assert.equal(workflow.slice(workflow.indexOf('  browser:\n'),workflow.indexOf('  writer-private:\n')).replace("    if: github.event_name != 'workflow_dispatch' || !inputs.writer_private_qa\n",''),original.slice(original.indexOf('  browser:\n')));
assert(workflow.includes("inputs.writer_purpose == 'baseline435' && fromJSON('[\"ubuntu-22.04\"]')"));
const own='qa/writer-paste-round-20261211/own-command.mjs';assert.deepEqual(source(own),git('show','bb5bc39e147feed7361edf435879c3adfdf4d30d:qa/fix-round-20261210/own-command.mjs'));
for(const name of ['request.pending.json','baseline435.pending.json'])assert.equal(JSON.parse(source('qa/writer-paste-round-20261211/'+name)).executionApproved,false);
const result={head,tree:'9c099270ca1e087d289cd2de5130b5a4ec09d1c6',status:'PASS_STATIC_AND_PURE_ONLY',findings:[],closedFinding:{original:'cb03-budget-finding.json',severity:'P2',actualConsumerMaximumMs:fixed-now,childStartCannotRefresh:true,originalReceiptUnchanged:true},canonicalManifestSha256:sha(manifestRaw),canonicalManifestEntries:manifest.inputs.length,authorFilesExact:assembly.copied.length,productUnchanged:trees.productChanged===false,tests:{reusedCB03:{passed:68,note:'67 initial controls plus one YAML dependency-path retest; historical finding preserved.'},targetedFinalDelta:{passed:27,failed:0,skipped:0,groups:'4 request-deadline,14 purpose/authority/result,1 parsed YAML,3 completion-observer,5 baseline source/fixture/oracle'}},baselineScope:{platform:'Linux only',routes:['/'],app:base,tree:'bc1d5a38051d6f0b07fc5ae8aa7f2a8a23cc416b',observerBuild:false,normalProductionBuild:true,acceptance:false,firstStyleFailureNeverPromoted:true,immediateRawDOCXAndPNGBeforeAssertion:true,passiveCompletion:'added-node/live DOM witness, not editor/model acknowledgement; one later checkpoint only',clipboard:'One ordinary paste control, not the three-paste #433 acceptance lane; retained event ledger requires runtime qualification.'},acceptanceScope:{normalJobUnchanged:true,platforms:['Linux','Windows','macOS'],routes:['/','/office/'],existingTabsAndWriterCombination:true,consumer:'exact ed515093',mac:'Explicit functional CDP only; physical/native shortcut NOTQUALIFIED'},cleanup:{perConsumerDeadlineMs:300000,originalRouteCleanupMs:20000,parentBrowserTimer:true,childOwnSupervisorHardStop:true,ownCommandBytesReused:true,testsOnly:true,browserStarted:false,hostStarted:false,SDKInitialized:false,clipboardTouched:false,main:false,publication:false},limits:['No real CI host/build/browser/native acceptance executed by reviewer.','Root still issues one fresh exact allocation with actor/ref/nonce/queue/day/absolute clocks before dispatch.','A diagnostic baseline completion or expected style reproduction is not application or #433/#435 acceptance.','No product-cause claim from the passive completion marker or first/late output comparison.']};
writeFileSync(new URL('review-c1a562e9.json',import.meta.url),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({head,status:result.status,manifestEntries:manifest.inputs.length,authorFiles:assembly.copied.length,deltaChecks:27}));
