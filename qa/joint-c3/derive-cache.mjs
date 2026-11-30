/** Exact six-file cache-location derivation. No compiler, fetch or source write. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFile,readdir,lstat,mkdir,copyFile,writeFile} from 'node:fs/promises';
import {constants} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
export const SOURCE='9a9bdbab5692ea444030a2e8e5ba7a9be7e58280';
export const TREE='10d9689f84d53f30118a1a5f06a8dd086a5d9854';
const ORIGIN_SOURCE='fe4796f778524115e3769fcb88059b0588684d52';
export const OLD='.local/spelling-wasm/663989181ec0cd4b',NEW='.local/spelling-wasm/f3518dadbbf2a045';
export const RECEIPT='48b77a75f470a5994d44f46d9cb274aead60420eaf4b1aef807b049f58ea4ed2';
const ORIGIN='ff8eb692ca9291455d9a3a1a795fd627e03ded7909c17fe030c6261a2af97ac9';
const NAMES=['licenties/BRONNEN.txt','licenties/foldhash-0.2.0-LICENSE','licenties/hashbrown-0.17.1-LICENSE-APACHE','licenties/hashbrown-0.17.1-LICENSE-MIT','licenties/spellbook-0.4.2-LICENSE','oos_spelling.wasm'];
export const sha=b=>createHash('sha256').update(b).digest('hex');
export function validateInputs(receipt,inputs){
  assert.equal(receipt.source,ORIGIN_SOURCE);assert.equal(receipt.tree,'51d9867740b7cafc461dd9729d336f4c52001d9b');
  assert.equal(receipt.actualWorkingFingerprint,'663989181ec0cd4b');assert.equal(receipt.canonicalGitLfFingerprint,'f3518dadbbf2a045');
  assert.deepEqual(receipt.inputs.map(i=>i.path),['src/spelling/rust/Cargo.toml','src/spelling/rust/Cargo.lock','src/spelling/rust/src/lib.rs']);
  const oldHash=createHash('sha256'),newHash=createHash('sha256');
  for(const input of receipt.inputs){
    const {actual,canonical}=inputs[input.path];assert(actual.equals(canonical),'Current source must be canonical LF');
    assert.equal(sha(canonical),input.canonicalSha256);assert.equal(canonical.length,input.canonicalBytes);
    assert(!canonical.includes(13),'Standalone CR not permitted');
    const original=Buffer.from(canonical.toString('utf8').replaceAll('\n','\r\n'));
    assert.equal(sha(original),input.actualSha256,'Reconstructed original CRLF bytes differ');assert.equal(original.length,input.actualBytes);
    assert.equal((original.toString('utf8').match(/\r\n/g)||[]).length,input.crlfPairs);assert.equal(input.standaloneCrCount,0);
    assert(Buffer.from(original.toString('utf8').replaceAll('\r\n','\n')).equals(canonical));
    for(const [h,b]of [[oldHash,original],[newHash,canonical]]){h.update(input.path);h.update(b);}
  }
  assert.equal(oldHash.digest('hex').slice(0,16),'663989181ec0cd4b');assert.equal(newHash.digest('hex').slice(0,16),'f3518dadbbf2a045');
  const lib=inputs['src/spelling/rust/src/lib.rs'].actual.toString('utf8'),toml=inputs['src/spelling/rust/Cargo.toml'].actual.toString('utf8');
  assert(!/\binclude_(?:str|bytes)\s*!/.test(lib));assert(!/\b(?:r|br)#+"|\b(?:r|br)"/.test(lib));
  assert(!/^\s*build\s*=|\[build-dependencies\]/m.test(toml));
  assert.equal(receipt.originalCompilerIdentityKnown,false);assert.equal(receipt.bitReproducibleBuildClaim,false);
  assert.equal(receipt.originalOrigin.sha256,ORIGIN);assert.equal(receipt.payloadWasmSha256,'df537c45d45e504f3bc448b0b110137f47955866af596dc925f25604ab6ff103');
  assert.deepEqual(receipt.proposedSixCopyMappingsNotExecuted.map(m=>m.from),NAMES.map(n=>OLD+'/'+n));
  assert.deepEqual(receipt.proposedSixCopyMappingsNotExecuted.map(m=>m.to),NAMES.map(n=>NEW+'/'+n));
  return receipt.proposedSixCopyMappingsNotExecuted;
}
export async function cacheInventory(app){
  const result={};
  async function walk(path,prefix){for(const name of (await readdir(path)).sort()){const target=join(path,name),key=prefix+'/'+name,s=await lstat(target);assert(!s.isSymbolicLink());if(s.isDirectory())await walk(target,key);else{assert(s.isFile());const b=await readFile(target);result[key]={size:b.length,sha256:sha(b)};}}}
  for(const root of ['.local/lettertypen-cache','.local/woordenboeken-cache','.local/spelling-wasm']){const s=await lstat(join(app,root));assert(s.isDirectory()&&!s.isSymbolicLink());await walk(join(app,root),root);}
  return result;
}
export async function copyExactSix(app,mappings){
  assert.equal(mappings.length,6);assert.deepEqual(mappings.map(m=>m.from),NAMES.map(n=>OLD+'/'+n));assert.deepEqual(mappings.map(m=>m.to),NAMES.map(n=>NEW+'/'+n));
  await lstat(join(app,NEW)).then(()=>assert.fail('Derived target already exists'),e=>{assert.equal(e.code,'ENOENT');});
  const bytes=[];for(const m of mappings){const b=await readFile(join(app,m.from));assert.equal(b.length,m.size);assert.equal(sha(b),m.sha256);bytes.push(b);}
  await mkdir(join(app,NEW));
  for(let i=0;i<mappings.length;i++){const m=mappings[i];await mkdir(join(app,m.to,'..'),{recursive:true});await copyFile(join(app,m.from),join(app,m.to),constants.COPYFILE_EXCL);assert((await readFile(join(app,m.to))).equals(bytes[i]));}
}
async function main(){
  assert.equal(process.platform,'linux');assert.equal(process.env.GITHUB_ACTIONS,'true');assert.match(process.env.CHORD380_SCOPE??'',/^[a-f0-9]{32}$/);
  const app=resolve(process.argv[2]),provider=resolve(process.argv[3]),r=JSON.parse(await readFile(process.argv[4]));assert.equal(app,process.cwd());assert.equal(r.cache.derivationReviewed,true);
  const p=r.cache.provider,receiptRaw=await readFile(join(provider,p.derivationReceiptPath));assert.equal(sha(receiptRaw),RECEIPT);assert.equal(p.derivationReceiptSha256,RECEIPT);
  const receipt=JSON.parse(receiptRaw);assert.equal(sha(await readFile(join(provider,p.originReceiptPath))),ORIGIN);assert.equal(p.originReceiptSha256,ORIGIN);
  const inputs={};for(const i of receipt.inputs)inputs[i.path]={actual:await readFile(join(app,i.path)),canonical:execFileSync('git',['show','HEAD:'+i.path],{cwd:app})};
  assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:app,encoding:'utf8'}).trim(),SOURCE);
  assert.equal(execFileSync('git',['rev-parse','HEAD^{tree}'],{cwd:app,encoding:'utf8'}).trim(),TREE);
  assert(!execFileSync('git',['ls-tree','-r','--name-only','HEAD','src/spelling/rust'],{cwd:app,encoding:'utf8'}).split('\n').some(n=>n.endsWith('/build.rs')));
  await lstat(join(app,'src/spelling/rust/build.rs')).then(()=>assert.fail('Unexpected build.rs'),e=>assert.equal(e.code,'ENOENT'));
  const mappings=validateInputs(receipt,inputs);
  // Use actual production helper's LF digest; importing it cannot enter CLI/Cargo.
  const {bronHash}=await import(pathToFileURL(join(app,'scripts/bouw-spelling-wasm.mjs')));assert.equal(await bronHash(),'f3518dadbbf2a045');
  const external=await readFile(join(provider,p.manifestPath));assert.equal(sha(external),r.cache.manifestSha256);
  const before=await cacheInventory(app);assert.deepEqual(before,JSON.parse(external).files,'Original110 cache inventory differs');
  assert.equal(Object.keys(before).length,110);
  await copyExactSix(app,mappings);
  const after=await cacheInventory(app),expected={...before};for(const m of mappings)expected[m.to]={size:m.size,sha256:m.sha256};assert.deepEqual(after,expected);
  for(const i of receipt.inputs)assert((await readFile(join(app,i.path))).equals(inputs[i.path].actual));
  const report={schema:'joint-c3-exact-eol-cache-derivation-v1',passed:true,label:'DERIVED_CACHE_LOCATION_FROM_EOL_EQUIVALENT_INPUTS_NOT_REBUILT',source:SOURCE,tree:TREE,originSource:ORIGIN_SOURCE,receiptSha256:RECEIPT,originalProvenanceSha256:ORIGIN,originalPayloads:Object.keys(before).length,derivedCopies:mappings,afterPayloads:Object.keys(after).length,sourceUnchanged:true,original110ByteUnchanged:true,claims:{cargo:false,rebuilt:false,compilerIdentityKnown:false,bitReproducible:false,genericAlias:false}};
  await writeFile(join(process.env.GITHUB_WORKSPACE,'.chord380-supervisor/cache-derivation.json'),JSON.stringify(report,null,2));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)main().catch(e=>{console.error(e);process.exitCode=3;});
