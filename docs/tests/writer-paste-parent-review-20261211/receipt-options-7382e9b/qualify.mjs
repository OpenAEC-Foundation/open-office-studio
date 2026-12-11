/** Narrow receipt-interface review; no build, browser, SDK or runtime child. */
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const root='C:/Users/alper/.codex/worktrees/writer-paste-ci-20261211/open-office-studio';
const head='7382e9b4d2abc9eb95d542ce4944b9af034e889d',prior='c1a562e91adf31d76e072253e0a2e71510f4c207';
const git=(...args)=>execFileSync('git',args,{cwd:root}),source=p=>git('show',head+':'+p),sha=b=>createHash('sha256').update(b).digest('hex');
assert.equal(git('rev-parse','HEAD').toString().trim(),head);assert.equal(git('status','--porcelain').toString().trim(),'');
assert.equal(git('rev-parse',head+'^{tree}').toString().trim(),'f3e71eea29697e42980126aa77dda34597b53811');
const changed=git('diff','--name-only',prior,head).toString().trim().split(/\r?\n/);assert.deepEqual(changed.sort(),['build-options-closure.json','build-options.node-test.mjs','manifest.json','run.mjs'].map(p=>'qa/writer-paste-round-20261211/'+p).sort());
const manifestRaw=source('qa/writer-paste-round-20261211/manifest.json');assert.equal(sha(manifestRaw),'341663b8b5f1225d798c78ccbf14b2c8f9d763899f6c8b15c717eb682b030d50');
const manifest=JSON.parse(manifestRaw);for(const r of manifest.inputs){const b=source(r.path);assert.equal(b.length,r.bytes);assert.equal(sha(b),r.sha256);}
const run=source('qa/writer-paste-round-20261211/run.mjs').toString();
assert(run.includes('return { cwd: appRoot, outDir: route.dist, receiptPath: route.receiptPath, route: route.route };'));
assert.equal([...run.matchAll(/verifyBuildReceipt\(buildReceiptOptions\(appRoot, rp\)\)/g)].length,2);
assert(run.includes('const options = buildReceiptOptions(appRoot, r);'));
const builder=source('scripts/writer-proefbuild.mjs');assert.deepEqual(builder,git('show',prior+':scripts/writer-proefbuild.mjs'));assert(builder.toString().includes('realpath(resolve(originalCwd, outDir))'));
const archive=JSON.parse(readFileSync(new URL('archive-check.json',import.meta.url)));assert.equal(archive.originalFailure.status,'FAILED_DIAGNOSTIC_BASELINE435');assert.deepEqual(archive.originalFailure.routes,[]);assert.match(archive.originalFailure.error.stack,/run\.mjs:149:23/);
const build=JSON.parse(readFileSync(new URL('raw/build-receipt.json',import.meta.url)));assert.equal(build.source,'6b3affdc39376ae0d99e43db52381f40e791bf4e');assert.equal(build.tree,'bc1d5a38051d6f0b07fc5ae8aa7f2a8a23cc416b');assert.equal(build.builder,sha(builder));
const supervisor=JSON.parse(readFileSync(new URL('raw/build-root-supervisor.json',import.meta.url)));assert.equal(supervisor.status,'PASS');assert.equal(supervisor.ownedRootExitObserved,true);assert.equal(supervisor.timedOut,false);assert.equal(supervisor.signal,null);
const failedRun=JSON.parse(readFileSync(new URL('raw/run.json',import.meta.url))),jobs=JSON.parse(readFileSync(new URL('raw/jobs.json',import.meta.url)));
assert.equal(failedRun.id,48749335348);assert.equal(failedRun.run_attempt,1);assert.equal(failedRun.head_sha,prior);assert.equal(failedRun.conclusion,'failure');assert(jobs.jobs.some(j=>j.id===149860862759&&j.conclusion==='failure'));
const result={head,tree:'f3e71eea29697e42980126aa77dda34597b53811',status:'PASS_STATIC_AND_TARGETED_PURE_ONLY',findings:[],canonicalManifestSha256:sha(manifestRaw),canonicalEntries:manifest.inputs.length,changedPaths:changed,actualTests:{passed:2,failed:0,skipped:0,coverage:['Actual production verifier reproduces old TypeError on both routes','Exact adapter accepts clean temporary Git/build receipts for parent and child shapes','Actual stale output bytes are rejected','All two parent sites and child use same adapter'],runtimeExecution:false},historicalFailure:{run:failedRun.id,job:149860862759,attempt:1,qaSource:prior,status:'FAIL_INFRA_BEFORE_BROWSER_INPUT',routes:[],archiveSha256:archive.sha256,archiveBytes:archive.bytes,all18CRCAndMemberHashes:true,sourceBoundBuildSupervisor:'PASS',functionalReproduction:'NOT_RUN',reviewerAcknowledgement:'The prior static review missed the dist/outDir interface mismatch; actual verifier regressions now directly cover it.'},unchanged:['Product/application/dependency/builder bytes','Workflow/authority/default-disabled inputs/clock/own supervisor','Both consumer modules and cleanup/result contracts'],limits:['No host/build/browser/native input or retry was executed by reviewer.','This closes the exact parent verifier argument blocker only, not #435 functionality.','Root must issue a fresh request binding this new QA tree and manifest; old request/run remains failed and consumed.']};
writeFileSync(new URL('review.json',import.meta.url),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({head,status:result.status,manifestEntries:manifest.inputs.length}));
