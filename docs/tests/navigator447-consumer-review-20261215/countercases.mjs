import { strict as assert } from 'node:assert';
import { cp,mkdir,mkdtemp,readFile,writeFile } from 'node:fs/promises';
import { join,resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
const root=process.cwd(),source='a063aecf74998be88bd2d744c30b923f648ff1a7';
const canonical=resolve('.local/review447-consumer');const qa=join(canonical,'qa/navigator447-20261215');
const sha=b=>createHash('sha256').update(b).digest('hex');
const spec=JSON.parse(await readFile(join(qa,'ui-fixture.json')));
const sourceSpec=JSON.parse(await readFile(join(qa,'preparation.json')));
const tree=execFileSync('git',['rev-parse',source+'^{tree}'],{encoding:'utf8'}).trim();
const temporary=await mkdtemp(join(root,'.local/review447-peer-'));
let contextCalls=0;globalThis.__447FakeValidator=0;
async function assembly(name,validator) {
 const folder=join(temporary,name);await mkdir(join(folder,'qa'),{recursive:true});
 await cp(qa,join(folder,'qa/navigator447-20261215'),{recursive:true});
 await mkdir(join(folder,'scripts'));await writeFile(join(folder,'scripts/writer-proefbuild.mjs'),validator);
 return {folder,consumer:await import(pathToFileURL(join(folder,'qa/navigator447-20261215/consumer.mjs')))};
}
const receiptFile=join(temporary,'fake-receipt.json');
await writeFile(receiptFile,JSON.stringify({schemaVersion:1,source,tree,route:'/',files:{'index.html':'a'.repeat(64)}}));
function options(name,work=10000,cleanup=15000) {const now=Date.now();return {
 browser:{newContext(){contextCalls++;throw Error('REVIEW_STOP_NO_REAL_BROWSER');}},
 url:'http://127.0.0.1:12345/',fixture:{path:join(qa,'fixtures/three-headings.docx'),sha256:spec.sha256},output:join(temporary,name),
 budget:{workUntil:now+work,cleanupUntil:now+cleanup},allocation:{runNavigator447:true,build:{cwd:root,outDir:join(temporary,'DIST_DOES_NOT_EXIST'),receiptPath:receiptFile,source,tree}}
};}
const actual=await import(pathToFileURL(join(qa,'consumer.mjs')));
const goodResult=await actual.runNavigator447(options('canonical-output'));
assert.equal(contextCalls,0);assert.match(goodResult.failure.message,/ENOENT/);
const fake=await assembly('fake-helper',`import {readFile} from 'node:fs/promises';export async function verifyBuildReceipt(o){globalThis.__447FakeValidator++;return JSON.parse(await readFile(o.receiptPath,'utf8'));}`);
const first=await fake.consumer.runNavigator447(options('mutant-output'));
assert.equal(globalThis.__447FakeValidator,1);assert.equal(contextCalls,1);assert.match(first.failure.message,/REVIEW_STOP_NO_REAL_BROWSER/);
const sameConsumer=sha(await readFile(join(qa,'consumer.mjs')))===sha(await readFile(join(fake.folder,'qa/navigator447-20261215/consumer.mjs')));assert.ok(sameConsumer);
const waiting=await assembly('waiting-helper',`export async function verifyBuildReceipt(){return new Promise(()=>{});}`);
const timeoutOptions=options('waiting-output',40,100);
const started=Date.now();let settled=false;
const pending=waiting.consumer.runNavigator447(timeoutOptions).then(()=>{settled=true;},()=>{settled=true;});
await new Promise(r=>setTimeout(r,160));assert.equal(settled,false);assert.equal(contextCalls,1);
const stale=JSON.parse(await readFile(join(timeoutOptions.output,'report.json')));assert.equal(stale.status,'NOTRUN');
console.log(JSON.stringify({status:'REPRODUCED_447_VALIDATOR_CLOSURE_AND_PREFLIGHT_CLOCK_GAPS',source,tree,canonicalVerifierMissingDist:goodResult.failure.message,unchangedConsumerInAssembly:sameConsumer,all19SourcePinChecksPassedBeforeContext:first.build?.source===source,unqualifiedValidatorCalls:globalThis.__447FakeValidator,mockContextCalls:contextCalls,realContexts:0,waitingPreflightElapsedMs:Date.now()-started,workUntil:timeoutOptions.budget.workUntil,cleanupUntil:timeoutOptions.budget.cleanupUntil,waitingConsumerSettledAfterCleanup:settled,waitingInitialReportStatus:stale.status,actualUIHostBuildNetwork:0,localProof:temporary},null,2));
