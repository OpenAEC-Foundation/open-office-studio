import { strict as assert } from 'node:assert';
import { mkdtemp, mkdir, readFile, writeFile, cp } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
const root = process.cwd(), source = '63c48e01f81bc0dcebe4f7487f26d8eb5fee57f0';
const sha = b => createHash('sha256').update(b).digest('hex');
const testRoot = await mkdtemp(join(root, '.local/review448-validator-'));
const original = join(root, 'qa/spreadsheet448-20261215');
const assembly = join(testRoot,'assembly');
await mkdir(join(assembly,'qa'),{recursive:true});
await cp(original,join(assembly,'qa/spreadsheet448-20261215'),{recursive:true});
await mkdir(join(assembly,'scripts'));
await writeFile(join(assembly,'scripts/writer-proefbuild.mjs'), `
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
export async function verifyBuildReceipt(o) {
 globalThis.__review448FakeVerifierCalls=(globalThis.__review448FakeVerifierCalls||0)+1;
 return JSON.parse(await readFile(resolve(o.cwd,o.receiptPath),'utf8'));
}
`);
const q4Root=resolve('.local/review448-q4');
const pins=JSON.parse(await readFile(join(original,'source-pins.json')));
for(const [p,v] of Object.entries(pins.q4)) assert.equal(sha(await readFile(join(q4Root,p))),v.sha256);
const tree=execFileSync('git',['rev-parse',source+'^{tree}'],{encoding:'utf8'}).trim();
const receiptPath=join(testRoot,'not-a-real-build.json');
const receiptBytes=Buffer.from(JSON.stringify({schemaVersion:1,source,tree}));await writeFile(receiptPath,receiptBytes);
const manifest=await readFile(join(original,'files.json'));
const now=Date.now(); let browserCalls=0;
function args(output) {return {
 browser:{newContext(){browserCalls++;return Promise.reject(Error('REVIEW_STOP_BEFORE_ANY_REAL_CONTEXT'));}},
 url:'http://127.0.0.1:12345/', fixture:join(original,'fixtures'),output,
 budget:{check(){},workDeadlineMs:now+60000,cleanupDeadlineMs:now+90000},
 allocation:{authorized:true,scope:'spreadsheet448-browser-ctrlenter-locale',route:'/',url:'http://127.0.0.1:12345/',output,source,tree,platform:process.platform,stopAtUTC:new Date(now+90000).toISOString(),qaManifestSha256:sha(manifest),buildReceiptSha256:sha(receiptBytes),appRoot:root,dist:join(testRoot,'DIST_DOES_NOT_EXIST'),receipt:receiptPath,q4Root,python:process.execPath}
};}
const realConsumer=await import(pathToFileURL(join(original,'consumer.mjs')));
let originalError;
try { await realConsumer.runSpreadsheet448(args(join(testRoot,'original-output'))); } catch(e) { originalError=String(e); }
assert.equal(browserCalls,0); assert.match(originalError,/ENOENT/);
const unchangedConsumer=await import(pathToFileURL(join(assembly,'qa/spreadsheet448-20261215/consumer.mjs')));
let mutationError;
try { await unchangedConsumer.runSpreadsheet448(args(join(testRoot,'mutant-output'))); } catch(e) { mutationError=String(e); }
assert.equal(browserCalls,0); assert.equal(globalThis.__review448FakeVerifierCalls,1);
assert.match(mutationError,/ENOBUFS/);
assert.equal(sha(await readFile(join(original,'consumer.mjs'))),sha(await readFile(join(assembly,'qa/spreadsheet448-20261215/consumer.mjs'))));
console.log(JSON.stringify({status:'REPRODUCED_UNHASHED_VALIDATOR_CALL_AND_LATER_WASM_ENOBUFS',source,allFourQ4CanonicalHashesPassed:true,consumerAndRuntimeManifestUnchanged:true,missingDist:true,originalValidatorRejectsBeforeBrowser:originalError,unhashedSiblingValidatorCalled:globalThis.__review448FakeVerifierCalls,browserNewContextCallsBeforeLaterMandatoryBufferStop:browserCalls,mutationError,realBrowserHostBuildNetwork:0,localTestRoot:testRoot},null,2));
