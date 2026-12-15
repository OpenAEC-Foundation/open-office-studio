import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync,spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {authorize,checkClock,verifyPersistedPlan,sha256,APP_SOURCE,APP_TREE,PRIVATE_REF} from './authority.mjs';
import {tree,qualifyTrees,assertTextCheckout,BASE} from './source.mjs';
import {routePlan,buildReceiptOptions,childDeadline,budgetUntil,validateResult} from './run.mjs';
import {commandSpec} from './command.mjs';
import {allowedRequest,assetKey,guardContext} from './network.mjs';
import {resolveRuntimeTools} from './runtime-tools.mjs';
const root=path.resolve(fileURLToPath(new URL('../..',import.meta.url)));
export const pending={schema:'presentation-layout-round-20261215-v1',purpose:'presentation443',executionApproved:false,native:false,buildByConsumer:false,main:false,publication:false,qaRef:PRIVATE_REF,appSource:APP_SOURCE,appTree:APP_TREE,qaSource:null,qaTree:null,nonce:null,manifestSha256:null,consumerPath:'qa/presentation-layout-history-20261215/case.mjs',consumerSha256:'72986e0726eff8fe92058d25d29077c9e4c71fbef69f1e0e8b10a5a540745c06',fixtureModuleSha256:'a614cdafeb2699e20bcdb530b0eb397e4a39100a6c8976fe4f5160ab6c50957b',fixturePath:'docs/voorbeelden/Ontwerpvisie.pptx',fixtureSha256:'08e6720f7820dae375fe7b39f26bd66698fdc8e0b4edee88ae28e561ccb8fca4',issuedAtUTC:null,startNotAfterUTC:null,stopAtUTC:null,inputStopAtUTC:null,workMinutes:35,cleanupMinutes:5,uploadMinutes:3,routeMinutes:6};
function context(){const now=Date.parse('2026-12-15T10:00:00Z'),r={...pending,executionApproved:true,qaSource:'a'.repeat(40),qaTree:'b'.repeat(40),nonce:'c'.repeat(32),manifestSha256:'d'.repeat(64),issuedAtUTC:'2026-12-15T09:59:59Z',startNotAfterUTC:'2026-12-15T10:04:59Z',stopAtUTC:'2026-12-15T11:00:00Z',inputStopAtUTC:'2026-12-15T10:50:00Z'};const env={CI:'true',GITHUB_ACTIONS:'true',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'layout-private',GITHUB_RUN_ID:'123',GITHUB_ACTOR:'jungle-diff',GITHUB_TRIGGERING_ACTOR:'jungle-diff',GITHUB_REPOSITORY:'OpenAEC-Foundation/open-office-studio',RUNNER_OS:'Linux',GITHUB_REF:PRIVATE_REF,GITHUB_SHA:r.qaSource,GITHUB_WORKFLOW_SHA:r.qaSource,GITHUB_WORKFLOW_REF:`OpenAEC-Foundation/open-office-studio/.github/workflows/office-tab-focus.yml@${PRIVATE_REF}`,LAYOUT_PURPOSE:'presentation443'};return{r,env,now};}
const auth=c=>{const raw=Buffer.from(JSON.stringify(c.r));return authorize({raw,expectedHash:sha256(raw),env:c.env,now:c.now});};
test('Actual authority: three platforms; 31 mutated requests/env/time reject',()=>{for(const platform of['Linux','Windows','macOS']){const c=context();c.env.RUNNER_OS=platform;assert.equal(auth(c).request.appSource,APP_SOURCE);}const c=context();for(const[k,v]of Object.entries({purpose:'other',executionApproved:false,native:true,buildByConsumer:true,main:true,publication:true,qaRef:'refs/heads/main',appSource:'e'.repeat(40),appTree:'e'.repeat(40),qaSource:'e'.repeat(40),nonce:'bad',consumerPath:'evil.mjs',consumerSha256:'e'.repeat(64),fixtureModuleSha256:'e'.repeat(64),fixturePath:'other',fixtureSha256:'e'.repeat(64),routeMinutes:7,workMinutes:36,cleanupMinutes:4,uploadMinutes:2,stopAtUTC:'2026-12-15T13:50:01Z',inputStopAtUTC:'2026-12-15T13:40:01Z',startNotAfterUTC:'2026-12-15T10:05:00Z'}))assert.throws(()=>auth({...c,r:{...c.r,[k]:v}}),k);for(const[k,v]of Object.entries({GITHUB_ACTOR:'other',GITHUB_TRIGGERING_ACTOR:'other',GITHUB_RUN_ATTEMPT:'2',GITHUB_EVENT_NAME:'push',GITHUB_REF:'refs/heads/main',GITHUB_WORKFLOW_SHA:'e'.repeat(40),RUNNER_OS:'Other',LAYOUT_PURPOSE:'other'}))assert.throws(()=>auth({...c,env:{...c.env,[k]:v}}),k);assert.throws(()=>auth({...c,now:c.now+6*60000}));assert.throws(()=>auth({...c,now:Date.parse('2026-12-16T10:00:00Z')}));});
test('Clock persists original budgets and cannot extend/tamper/reset',()=>{const c=context(),p=auth(c),raw=Buffer.from(JSON.stringify(c.r));verifyPersistedPlan(p,{raw,expectedHash:sha256(raw),env:c.env,now:c.now+100});assert.throws(()=>verifyPersistedPlan({...p,firstStepAtMs:p.firstStepAtMs+1},{raw,expectedHash:sha256(raw),env:c.env,now:c.now+100}));assert.throws(()=>checkClock(p,{now:p.workEndMs}));assert.throws(()=>checkClock(p,{now:p.workEndMs-100,minimumMs:100}));assert.equal(childDeadline({now:c.now,routeEndMs:c.now+360000,plan:p}),c.now+300000);});
test('Actual fixed APP14 vs QA-only trees; every changed and ordinary product mutation rejects',()=>{const base=tree(root,BASE),app=tree(root,APP_SOURCE),pins=JSON.parse(fs.readFileSync(path.join(root,'qa/presentation-layout-round-20261215/app-inputs.json')));assert.equal(qualifyTrees(base,app,base,pins.changes).appChanges.length,14);for(const e of pins.changes){const bad=new Map(app);bad.set(e.path,'100644 blob '+'f'.repeat(40));assert.throws(()=>qualifyTrees(base,bad,base,pins.changes));}const qa=new Map(base);qa.set('qa/presentation-layout-round-20261215/x.mjs','100644 blob '+'f'.repeat(40));qualifyTrees(base,app,qa,pins.changes);qa.set('src/OfficeStudio.tsx','100644 blob '+'f'.repeat(40));assert.throws(()=>qualifyTrees(base,app,qa,pins.changes));});
test('Checkout exact LF/CRLF only, no mixed or mutation',()=>{assertTextCheckout(Buffer.from('a\r\nb\r\n'),Buffer.from('a\nb\n'));assert.throws(()=>assertTextCheckout(Buffer.from('a\r\nb\n'),Buffer.from('a\nb\n')));});
test('Fixed commands cannot inject argv or build another route/source',()=>{for(const k of['app-install','qa-install','browser-install','build-root','build-hosted'])assert(commandSpec(k,'/app','/qa').minimumMs>0);assert.throws(()=>commandSpec('evil','/app','/qa'));assert.equal(commandSpec('qa-install','/app','/qa').cwd,'/qa');assert(commandSpec('qa-install','/app','/qa').args.at(-1).includes('--offline'));assert.equal(commandSpec('build-hosted','/app','/qa').args.at(-1),'/office/');});
test('Actual buildReceiptOptions uses outDir on both routes',async()=>{const{verifyBuildReceipt}=await import('../../scripts/writer-proefbuild.mjs');for(const route of['/','/office/']){const r=routePlan(route,root),options=buildReceiptOptions(root,r);assert.equal(options.outDir,r.dist);assert.equal(options.route,route);await assert.rejects(verifyBuildReceipt({cwd:root,dist:r.dist,receiptPath:r.receiptPath,route}),TypeError);assert.throws(()=>routePlan('/evil/',root));}});
test('Budget/result reject late/failed/cleanup, preserve errors',()=>{const b=budgetUntil(100,()=>50);assert.equal(b.timeout(200),50);assert.throws(()=>budgetUntil(100,()=>100).check());validateResult({status:'passed',cleanup:{contextsClosed:true,errors:[]}});assert.throws(()=>validateResult({status:'failed',cleanup:{contextsClosed:true,errors:[]}}));assert.throws(()=>validateResult({status:'passed',cleanup:{contextsClosed:false,errors:['original']}}));});
test('Named/default exports passive and ambiguous/missing refuse',()=>{const chromium={launch(){}},preview=()=>{};assert.equal(resolveRuntimeTools({default:{preview}},{default:{chromium}}).chromium,chromium);assert.equal(resolveRuntimeTools({preview},{chromium}).preview,preview);assert.throws(()=>resolveRuntimeTools({preview,default:{preview(){}}},{chromium}));assert.throws(()=>resolveRuntimeTools({preview},{}));});
test('HTTP own origin only; WS closes without server connect before pages',async()=>{assert(allowedRequest('http://127.0.0.1:123/office/a','http://127.0.0.1:123'));for(const s of['https://evil.test','http://127.0.0.1:124/','ws://127.0.0.1:123/'])assert(!allowedRequest(s,'http://127.0.0.1:123'));let handler;const attempts=[],context={async route(){},async unroute(){},async routeWebSocket(_,h){handler=h;}};await guardContext(context,'http://127.0.0.1:123',attempts);let close=0,connect=0;await handler({url:()=> 'ws://127.0.0.1:123/x',async close(){close++;},connectToServer(){connect++;}});assert.equal(close,1);assert.equal(connect,0);assert.equal(attempts.length,1);await assert.rejects(guardContext({route(){},unroute(){}},'http://127.0.0.1:123',[]));});
function canonicalCheckout(file, actual = fs.readFileSync(path.join(root, file))) {
 const canonical = execFileSync('git', ['show', 'HEAD:' + file], {cwd: root});
 assertTextCheckout(actual, canonical);
 return canonical.toString('utf8');
}
test('Workflow normal job and authority qualify checkout LF/CRLF before canonical comparison',()=>{
 const workflowPath = '.github/workflows/office-tab-focus.yml', authorityPath = 'qa/presentation-layout-round-20261215/authority.mjs';
 const workflow = canonicalCheckout(workflowPath), authority = canonicalCheckout(authorityPath);
 const base = execFileSync('git',['show',BASE+':'+workflowPath],{cwd:root,encoding:'utf8'});
 for (const [file, canonical] of [[workflowPath, workflow], [authorityPath, authority]]) {
  for (const actual of [Buffer.from(canonical), Buffer.from(canonical.replace(/\n/g,'\r\n'))]) assert.equal(canonicalCheckout(file,actual),canonical);
  assert.throws(()=>canonicalCheckout(file,Buffer.from(canonical.replace('\n','\r\n'))),'mixed EOL must reject');
  assert.throws(()=>canonicalCheckout(file,Buffer.from(canonical+'\n')),'other bytes must reject');
 }
 const normal=workflow.slice(workflow.indexOf('  browser:\n'),workflow.indexOf('  layout-private:\n')).replace("    if: github.event_name != 'workflow_dispatch' || !inputs.layout_private_qa\n",'');
 assert.equal(normal,base.slice(base.indexOf('  browser:\n')));
 const indented=authority.split('\n').map(l=>l?'          '+l:'').join('\n');
 assert.equal(workflow.split(indented.trimEnd()).length-1,2,'two verbatim canonical authority embeddings');
 assert(!workflow.includes('push:\n'));assert(workflow.includes('default: false'));
});
test('Import/default CLI cannot launch round',()=>{const p=spawnSync(process.execPath,['qa/presentation-layout-round-20261215/run.mjs'],{cwd:root,encoding:'utf8'});assert.notEqual(p.status,0);assert(p.stderr.includes('DISABLED'));});

test('actual APP and current QA include required BASE within frozen depth8; missing BASE remains terminal',()=>{
 for(const source of[APP_SOURCE,'HEAD']){const commits=execFileSync('git',['rev-list','--max-count=8',source],{cwd:root,encoding:'utf8'}).trim().split('\n');assert(commits.includes(BASE),source+' required BASE absent within depth8');}
 assert.throws(()=>tree(root,'0'.repeat(40)),/Command failed/);
 const workflow=fs.readFileSync(path.join(root,'.github/workflows/office-tab-focus.yml'),'utf8');assert.equal((workflow.match(/fetch-depth: 8/g)||[]).length,2);assert(!workflow.includes('fetch-depth: 0'));assert(!workflow.includes('unshallow'));
});
