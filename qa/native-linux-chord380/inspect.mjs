/** Offline source/reuse/disabled-entry audit. No app, host, installer or network. */
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const here=fileURLToPath(new URL('.',import.meta.url));
const read=async n=>(await readFile(new URL(n,import.meta.url),'utf8')).replaceAll('\r\n','\n');
const git=ref=>execFileSync('git',['show',ref]);
const hash=b=>createHash('sha256').update(b).digest('hex');
const plan=JSON.parse(await read('plan.json')),reuse=JSON.parse(await read('reuse.json'));
assert.equal(plan.ready,false);assert.equal(plan.allocation,null);
assert.equal(execFileSync('git',['rev-parse',plan.application.commit+'^{tree}'],{encoding:'utf8'}).trim(),plan.application.tree);
for(const pin of plan.sourceInputs){
 const b=git(plan.application.commit+':'+pin.path);assert.equal(b.length,pin.bytes);assert.equal(hash(b),pin.sha256);
 assert.equal(execFileSync('git',['rev-parse',plan.application.commit+':'+pin.path],{encoding:'utf8'}).trim(),pin.gitBlob);
}
const original=git(reuse.originalCommit+':'+reuse.originalPath).toString().replaceAll('\r\n','\n'),current=await read('controller.mjs');
const segment=(s,a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a))).trimEnd();
const blocks=[
 [segment(original,'async function request(', '\nasync function focus('),segment(current,'async function request(', '\nasync function closeNormally(){')],
 [segment(original,'async function closeNormally(){','\nasync function save('),segment(current,'async function closeNormally(){','\n async function start(')],
 [segment(original,'finally{\n cleanupMode=true;','\n}\nif(primaryError)').replace(/^finally\{\n/,''),segment(current,' async function cleanup(){\n cleanupMode=true;','\n return primaryError;').replace(/^ async function cleanup\(\)\{\n/,'')],
];
for(let i=0;i<blocks.length;i++){
 assert.equal(blocks[i][0],blocks[i][1],reuse.segments[i].name+' executable reuse');
 // Request/close include their separator newline; the finally body ends before it.
 assert.equal(hash(blocks[i][0]+(i<2?'\n':'')),reuse.segments[i].sha256NormalizedLF,reuse.segments[i].name+' pin');
}
for(const pin of reuse.helperFiles){
 const prior=git(reuse.originalCommit+':scripts/qa-linux-candidate-482/'+pin.path).toString().replaceAll('\r\n','\n');
 assert.equal(await read(pin.path),prior);assert.equal(hash(prior),pin.sha256NormalizedLF);
}
const native=spawnSync(process.execPath,[here+'native.mjs'],{encoding:'utf8'});
assert.notEqual(native.status,0);assert(native.stderr.includes('BLOCKED: disabled380 native adapter'));
// Override only the interpreter path; both entrypoints reject before host/network/app access.
const python=process.env.OOS_REVIEW_PYTHON||'python3';
const intake=spawnSync(python,['-B',here+'intake.py'],{encoding:'utf8'});
assert.ifError(intake.error);assert.notEqual(intake.status,0);assert(intake.stderr.includes('BLOCKED: disabled380 consumer'));
console.log(JSON.stringify({status:'PASS offline source/reuse/disabled audit',sourcePins:plan.sourceInputs.length,reusedBlocks:3,unchangedHelpers:2,nativeExecuted:false,downloaded:false}));
