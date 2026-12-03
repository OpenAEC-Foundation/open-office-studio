import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath,pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import * as base from './office-base-contracts.mjs';
export const SOURCE='fe4796f778524115e3769fcb88059b0588684d52',TREE='51d9867740b7cafc461dd9729d336f4c52001d9b',QA_ROOT='qa/hosted-office-c2-20261130/';
export const FIVE=['writer','spreadsheet','presentation','email','notition'];
export const QA_FILES=['producer.mjs','office-contract.mjs','contracts.mjs','office-base-contracts.mjs','run-hosted.mjs','diagnostics.mjs','supervisor.mjs'];
export const hash=b=>createHash('sha256').update(b).digest('hex');
const git=(repo,...args)=>execFileSync('git',args,{cwd:repo,encoding:'utf8'}).trim();
const gitBytes=(repo,c,p)=>execFileSync('git',['show',c+':'+p],{cwd:repo});
export function validateScope(r,producer=false){
  assert.equal(r.schemaVersion,1);
  assert.equal(r.source,SOURCE);assert.equal(r.tree,TREE);assert.equal(r.version,'2026.48.2');assert.equal(r.syntheticDataOnly,true);
  if(producer){assert.equal(r.mode,'standalone-five','No Suite/Database builder in this allocation');assert.deepEqual(r.selectedShells,FIVE);assert.equal(r.combinedWordDelete,false);return;}
  if(r.mode==='suite-core'){
    assert.deepEqual(r.selectedShells,['office']);assert.equal(r.combinedWordDelete,true);
    throw Error('PENDING_D410_ACTUAL_ENVELOPE_ADAPTER_AND_FINAL_FREEZE: no Suite browser authority from a hypothetical receipt');
  }
  assert.equal(r.mode,'standalone-five');assert.deepEqual(r.selectedShells,FIVE);assert.equal(r.combinedWordDelete,false);
}
export function assertSupervised(r){
  assert.equal(process.env.OOS_HOSTED_C2_SUPERVISED,'1');assert.equal(process.env.OOS_HOSTED_C2_PARENT_PID,String(process.ppid));assert.equal(process.env.OOS_HOSTED_C2_DEADLINE_MS,String(r.deadlineEpochMs));
  const maximum=r.mode==='suite-core'?600000:900000;assert(Number.isSafeInteger(r.allocationStartEpochMs)&&Number.isSafeInteger(r.deadlineEpochMs));assert(r.allocationStartEpochMs<=Date.now()&&r.deadlineEpochMs>Date.now());assert(r.deadlineEpochMs-r.allocationStartEpochMs<=maximum,'No per-phase deadline uplift');
}
export async function sourceInputs(r){
  assert.equal(git(r.repo,'rev-parse','HEAD'),SOURCE);assert.equal(git(r.repo,'rev-parse','HEAD^{tree}'),TREE);assert.equal(git(r.repo,'status','--porcelain'),'');
  const result={};for(const [file,digest] of Object.entries(r.sourceInputSha256)){
    const canonical=gitBytes(r.repo,SOURCE,file),working=await fs.readFile(path.join(r.repo,file));assert.equal(hash(canonical),digest);assert.equal(working.toString().replaceAll('\r\n','\n'),canonical.toString().replaceAll('\r\n','\n'));result[file]={canonicalSha256:digest,executedWorkingSha256:hash(working)};
  }
  for(const p of ['package.json','pnpm-lock.yaml','versie.json','vite.config.ts','assets/studios.json','src/studios/gekozen.ts','src/studios/model.ts','scripts/writer-proefbuild.mjs','scripts/controleer-hosted.mjs','scripts/kopieer-assets.mjs','scripts/bouw-spelling-wasm.mjs'])assert(result[p],'Missing producer source binding '+p);
  assert.equal(JSON.parse(await fs.readFile(path.join(r.repo,'package.json'),'utf8')).version,r.version);assert.equal(JSON.parse(await fs.readFile(path.join(r.repo,'versie.json'),'utf8')).versie,r.version);return result;
}
export async function verifyQa(r){
  assert(/^[a-f0-9]{40}$/.test(r.qaCommit??''));const directory=path.dirname(fileURLToPath(import.meta.url)),files={};
  for(const name of QA_FILES){const file=QA_ROOT+name,canonical=gitBytes(r.repo,r.qaCommit,file),actual=await fs.readFile(path.join(directory,name));assert.equal(hash(canonical),r.qaFileSha256[file]);assert.deepEqual(actual,canonical,'Executed Q bytes: '+name);files[file]=hash(actual);}return files;
}
async function fileMap(root){
  const out={};assert(!(await fs.lstat(root)).isSymbolicLink());async function walk(dir,prefix=''){for(const e of await fs.readdir(dir,{withFileTypes:true})){assert(!e.isSymbolicLink());const p=path.join(dir,e.name),key=prefix+e.name;if(e.isDirectory())await walk(p,key+'/');else{assert(e.isFile());out[key]=hash(await fs.readFile(p));}}}await walk(root);return out;
}
export async function qualifySpellingCache(r){
  const pin=r.spellingCache;assert(pin?.sourceDigest&&pin.wasmSha256&&pin.licenseFiles&&pin.origin,'Existing qualified spelling cache required; no Cargo allocation');
  const spelling=await import(pathToFileURL(path.join(r.repo,'scripts/bouw-spelling-wasm.mjs')).href),digest=await spelling.bronHash();assert.equal(digest,pin.sourceDigest);
  const cache=path.join(r.repo,'.local/spelling-wasm',digest);assert.equal(hash(await fs.readFile(path.join(cache,'oos_spelling.wasm'))),pin.wasmSha256);const licenseFiles=await fileMap(path.join(cache,'licenties'));assert(licenseFiles['BRONNEN.txt']&&Object.keys(licenseFiles).length>1);assert.deepEqual(licenseFiles,pin.licenseFiles);return {sourceDigest:digest,wasmSha256:pin.wasmSha256,licenseFiles,origin:pin.origin};
}
export function qualifyVariantEnvelope(e,r,key,p,receiptSha){
  assert(FIVE.includes(key));assert.equal(e.schema,'HOSTED_C2_ACTUAL_VARIANT_V1');assert.equal(e.source,SOURCE);assert.equal(e.tree,TREE);assert.equal(e.version,r.version);assert.equal(e.variant,key);assert.equal(e.route,'/office/');assert.equal(e.outDir,p.outDir);assert.equal(e.receiptSha256,receiptSha);
  assert.equal(e.qaCommit,r.qaCommit);assert.equal(e.producerSha256,r.qaFileSha256[QA_ROOT+'producer.mjs']);assert.equal(e.builderPath,'scripts/writer-proefbuild.mjs');assert.equal(e.builderCanonicalSha256,r.sourceInputSha256[e.builderPath]);
  assert.deepEqual(e.actualArguments,['scripts/writer-proefbuild.mjs','build',p.outDir,'/office/']);
  for(const [file,digest] of Object.entries(r.sourceInputSha256))assert.equal(e.sourceInputs[file].canonicalSha256,digest);
  assert.equal(e.actualWorkingBuilderSha256,e.sourceInputs[e.builderPath].executedWorkingSha256);
  assert.equal(e.environment.VITE_STUDIO_VARIANT,key);assert.equal(e.environment.VITE_DATABASE_APP,null);assert.equal(e.environment.OFFICE_TEST_SOURCE,SOURCE);assert.equal(e.environment.OOS_LETTERTYPEN_OFFLINE,'1');assert.equal(e.environment.OOS_WOORDENBOEKEN_OFFLINE,'1');
  assert.equal(e.allocationStartEpochMs,r.allocationStartEpochMs);assert.equal(e.deadlineEpochMs,r.deadlineEpochMs);assert.equal(e.status,0);assert.equal(e.sourceUnchanged,true);
}
export async function verifyRequest(file,digest){
  const bytes=await fs.readFile(file);assert.equal(hash(bytes),digest);const r=JSON.parse(bytes);assert.equal(r.executionApproved,true);validateScope(r);assertSupervised(r);assert(r.deadlineEpochMs-Date.now()>120000,'No consumer launch without two-minute test/cleanup reserve');await verifyQa(r);await sourceInputs(r);return base.verifyRequest(file,digest);
}
export async function verifyPackage(r,key){
  assert(FIVE.includes(key),'Suite envelope adapter is deliberately pending; no DB route here');const p=r.packages[key];assert.equal(p.route,'/office/');assert(p.variantEnvelope&&/^[a-f0-9]{64}$/.test(p.variantEnvelopeSha256??''));
  const pkg=await base.verifyPackage(r,key),bytes=await fs.readFile(path.resolve(r.repo,p.variantEnvelope));assert.equal(hash(bytes),p.variantEnvelopeSha256);qualifyVariantEnvelope(JSON.parse(bytes),r,key,p,pkg.receiptSha256);
  const studios=JSON.parse(await fs.readFile(path.join(r.repo,'assets/studios.json'),'utf8'));assert((await fs.readFile(path.join(pkg.output,'index.html'),'utf8')).includes('<title>'+studios.find(s=>s.sleutel===key).naam+' \u00b7 OpenAEC</title>'));return pkg;
}
