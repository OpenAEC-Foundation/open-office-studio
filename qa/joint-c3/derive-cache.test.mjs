import assert from 'node:assert/strict';
import test from 'node:test';
import {execFileSync} from 'node:child_process';
import {readFile,mkdtemp,mkdir,writeFile,rm,lstat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {validateInputs,copyExactSix,cacheInventory,OLD,NEW,SOURCE,RECEIPT,sha} from './derive-cache.mjs';
const root=fileURLToPath(new URL('../../',import.meta.url));
const raw=await readFile(new URL('./reference-eol-receipt.json',import.meta.url));assert.equal(sha(raw),RECEIPT);
const receipt=JSON.parse(raw),inputs={};for(const i of receipt.inputs){const canonical=execFileSync('git',['show',SOURCE+':'+i.path],{cwd:root});inputs[i.path]={actual:canonical,canonical};}
test('three actual canonical Git source blobs prove only recorded EOL equivalence',()=>{
  const maps=validateInputs(receipt,inputs);assert.equal(maps.length,6);assert.equal(maps[5].sha256,'df537c45d45e504f3bc448b0b110137f47955866af596dc925f25604ab6ff103');
});
test('working CRLF or changed source rejected before derivation',()=>{
  for(const mutation of ['crlf','char']){const changed=Object.fromEntries(Object.entries(inputs).map(([k,v])=>[k,{...v}]));const p=receipt.inputs[0].path;changed[p].actual=mutation==='crlf'?Buffer.from(inputs[p].actual.toString().replaceAll('\n','\r\n')):Buffer.concat([inputs[p].actual,Buffer.from('x')]);assert.throws(()=>validateInputs(receipt,changed),/canonical LF/);}
});
test('receipt cannot change canonical hash, original CRLF hash, source, provenance or copy destination',()=>{
  const variants=[r=>r.inputs[0].canonicalSha256='0'.repeat(64),r=>r.inputs[0].actualSha256='0'.repeat(64),r=>r.source='0'.repeat(40),r=>r.originalOrigin.sha256='0'.repeat(64),r=>r.proposedSixCopyMappingsNotExecuted[0].to='../escape'];
  for(const change of variants){const r=structuredClone(receipt);change(r);assert.throws(()=>validateInputs(r,inputs));}
});
async function fixture(action){
  const app=await mkdtemp(join(tmpdir(),'joint-cache-six-contract-'));
  try{
    for(const dir of ['.local/lettertypen-cache','.local/woordenboeken-cache'])await mkdir(join(app,dir),{recursive:true});
    await writeFile(join(app,'.local/lettertypen-cache/font'),Buffer.from('synthetic font'));await writeFile(join(app,'.local/woordenboeken-cache/dict'),Buffer.from('synthetic dictionary'));
    const maps=receipt.proposedSixCopyMappingsNotExecuted.map((m,i)=>{const bytes=Buffer.from('synthetic resource '+i);return{from:m.from,to:m.to,size:bytes.length,sha256:sha(bytes),bytes};});
    for(const m of maps){await mkdir(join(app,m.from,'..'),{recursive:true});await writeFile(join(app,m.from),m.bytes);}
    await action(app,maps);
  }finally{await rm(app,{recursive:true,force:true});}
}
test('only six named synthetic payloads copied and original inventory unchanged',()=>fixture(async(app,maps)=>{
  const before=await cacheInventory(app);await copyExactSix(app,maps);const after=await cacheInventory(app),expected={...before};for(const m of maps)expected[m.to]={size:m.size,sha256:m.sha256};assert.deepEqual(after,expected);
  for(const m of maps)assert((await readFile(join(app,m.from))).equals(await readFile(join(app,m.to))));
}));
test('target-existing condition cannot overwrite or retry derivation',()=>fixture(async(app,maps)=>{
  await mkdir(join(app,NEW));const before=await cacheInventory(app);await assert.rejects(()=>copyExactSix(app,maps),/already exists/);assert.deepEqual(await cacheInventory(app),before);
}));
test('wrong source hash leaves target absent and all source bytes intact',()=>fixture(async(app,maps)=>{
  const before=await cacheInventory(app);maps[2].sha256='0'.repeat(64);await assert.rejects(()=>copyExactSix(app,maps));assert.deepEqual(await cacheInventory(app),before);await assert.rejects(()=>lstat(join(app,NEW)),{code:'ENOENT'});
}));
test('seventh file or destination escape rejected without writes',()=>fixture(async(app,maps)=>{
  const before=await cacheInventory(app);await assert.rejects(()=>copyExactSix(app,[...maps,maps[0]]));const changed=structuredClone(maps);changed[0].to='../outside';await assert.rejects(()=>copyExactSix(app,changed));assert.deepEqual(await cacheInventory(app),before);
}));
