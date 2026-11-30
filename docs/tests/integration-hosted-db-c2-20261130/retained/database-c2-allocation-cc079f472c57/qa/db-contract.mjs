import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
export const SOURCE='fe4796f778524115e3769fcb88059b0588684d52';
export const TREE='51d9867740b7cafc461dd9729d336f4c52001d9b';
export const OUT='apps/database-studio/dist';
export const QA_ROOT='qa/hosted-database-20261130/';
export const QA_FILES=['producer.mjs','db-contract.mjs','contracts.mjs','office-contracts.mjs','run-database.mjs','supervisor.mjs','diagnostics.mjs'];
export const SOURCE_INPUTS=['package.json','pnpm-lock.yaml','versie.json','apps/database-studio/vite.config.ts','apps/database-studio/index.html','apps/database-studio/src/main.tsx','scripts/kopieer-licenties.mjs','scripts/controleer-database-bundel.mjs'];
export const hash=b=>createHash('sha256').update(b).digest('hex');
export const git=(repo,...args)=>execFileSync('git',args,{cwd:repo,encoding:'utf8'}).trim();
export const gitBytes=(repo,commit,file)=>execFileSync('git',['show',commit+':'+file],{cwd:repo});
export function assertSupervised(r){
  assert.equal(process.env.OOS_DB_QA_SUPERVISED,'1','External reviewed supervisor is mandatory');
  assert.equal(process.env.OOS_DB_QA_PARENT_PID,String(process.ppid));
  assert.equal(process.env.OOS_DB_QA_DEADLINE_MS,String(r.deadlineEpochMs));
  assert(Number.isSafeInteger(r.allocationStartEpochMs)&&Number.isSafeInteger(r.deadlineEpochMs));
  assert(r.allocationStartEpochMs<=Date.now()&&r.deadlineEpochMs>Date.now());
  assert(r.deadlineEpochMs-r.allocationStartEpochMs<=900000,'No per-phase deadline uplift');
}
export async function inventory(root){
  assert(!(await fs.lstat(root)).isSymbolicLink());const files={};
  async function visit(dir,prefix=''){for(const e of (await fs.readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){assert(!e.isSymbolicLink());const name=prefix+e.name,p=path.join(dir,e.name);if(e.isDirectory())await visit(p,name+'/');else{assert(e.isFile());files[name]=hash(await fs.readFile(p));}}}
  await visit(root);assert(files['index.html']);return files;
}
export async function sourceInputs(r){
  assert.equal(r.source,SOURCE);assert.equal(r.tree,TREE);assert.equal(r.version,'2026.48.2');
  assert.equal(git(r.repo,'rev-parse','HEAD'),SOURCE);assert.equal(git(r.repo,'rev-parse','HEAD^{tree}'),TREE);assert.equal(git(r.repo,'status','--porcelain'),'');
  const result={};for(const file of SOURCE_INPUTS){const canonical=gitBytes(r.repo,SOURCE,file),local=await fs.readFile(path.join(r.repo,file));assert.equal(hash(canonical),r.sourceInputSha256[file]);assert.equal(local.toString().replaceAll('\r\n','\n'),canonical.toString().replaceAll('\r\n','\n'));result[file]={canonicalSha256:hash(canonical),executedWorkingSha256:hash(local),equalAfterOnlyCRLFNormalization:true};}
  const pkg=JSON.parse(await fs.readFile(path.join(r.repo,'package.json'),'utf8'));assert.equal(pkg.scripts['predatabase:build'],'node scripts/kopieer-licenties.mjs --database');assert.equal(pkg.scripts['database:build'],'tsc --noEmit && vite build --config apps/database-studio/vite.config.ts && node scripts/controleer-database-bundel.mjs');assert.equal(pkg.version,r.version);assert.equal(JSON.parse(await fs.readFile(path.join(r.repo,'versie.json'),'utf8')).versie,r.version);
  return result;
}
export async function verifyQa(r){
  assert(/^[a-f0-9]{40}$/.test(r.qaCommit??''),'Actual reviewed QA commit Q required');const directory=path.dirname(fileURLToPath(import.meta.url)),result={};
  for(const name of QA_FILES){const file=QA_ROOT+name,canonical=gitBytes(r.repo,r.qaCommit,file),actual=await fs.readFile(path.join(directory,name));assert.equal(hash(canonical),r.qaFileSha256[file]);assert.deepEqual(actual,canonical,'Executed/copied QA bytes must exactly match Q: '+name);result[file]=hash(actual);}
  return result;
}
export function qualifyRootHtml(html,files){
  assert(html.includes('Open Database Studio'));assert(!html.includes('/src/')&&!html.includes('/@vite/'));
  for(const [,value] of html.matchAll(/\b(?:src|href)\s*=\s*["']([^"']+)["']/g)){
    assert(!/^(?:[a-z]+:)?\/\//i.test(value)&&!value.startsWith('data:'),'No external entry resources');
    const url=new URL(value,'http://127.0.0.1/'),name=decodeURIComponent(url.pathname.slice(1));assert.equal(url.origin,'http://127.0.0.1');assert(files[name],'Root absolute/relative asset must be receipt-bound: '+value);
  }
}
export function validateReceipt(receipt,r){
  assert.equal(receipt.allocationStartEpochMs,r.allocationStartEpochMs);assert.equal(receipt.deadlineEpochMs,r.deadlineEpochMs);
  assert.equal(receipt.schemaVersion,2);assert.equal(receipt.kind,'DATABASE_ROOT_PRODUCTION_FRONTEND');
  assert.equal(receipt.source,SOURCE);assert.equal(receipt.tree,TREE);assert.equal(receipt.version,'2026.48.2');assert.equal(receipt.route,'/');assert.equal(receipt.base,'/');assert.equal(receipt.outDir,OUT);assert.equal(receipt.entryConfig,'apps/database-studio/vite.config.ts');
  assert.equal(receipt.producer.qaCommit,r.qaCommit);assert.equal(receipt.producer.entryPath,QA_ROOT+'producer.mjs');assert.equal(receipt.producer.executedEntrySha256,r.qaFileSha256[QA_ROOT+'producer.mjs']);assert.equal(receipt.producer.executedModuleSha256,r.qaFileSha256[QA_ROOT+'db-contract.mjs']);
  for(const p of SOURCE_INPUTS)assert.equal(receipt.sourceInputs[p].canonicalSha256,r.sourceInputSha256[p]);
  assert.equal(receipt.lockSha256,r.sourceInputSha256['pnpm-lock.yaml']);assert.deepEqual(receipt.steps.map(s=>s.name),['database-license-prestep','typescript-noemit','database-vite-default-root','unmodified-database-checker']);assert(receipt.steps.every(s=>s.status===0));assert.equal(receipt.passed,true);assert.equal(receipt.sourceUnchangedAtFinish,true);assert(receipt.files['index.html']);
}
export async function verifyDatabasePackage(r,key){
  assert.equal(key,'database');assert.deepEqual(r.selectedShells,['database']);assert.equal(r.combinedWordDelete,false);
  assert(Number.isSafeInteger(r.deadlineEpochMs)&&Date.now()+30000<r.deadlineEpochMs,'Allocated DB deadline is expired or lacks cleanup time');
  await verifyQa(r);await sourceInputs(r);const p=r.packages.database;assert.equal(p.route,'/');assert.equal(p.outDir,OUT);assert.equal(p.entryConfig,'apps/database-studio/vite.config.ts');assert.equal(p.separateEntryConfirmed,true);
  const output=await fs.realpath(path.join(r.repo,OUT));assert.equal(path.relative(await fs.realpath(r.repo),output).replaceAll(path.sep,'/'),OUT);
  const bytes=await fs.readFile(path.resolve(r.repo,p.receipt));assert.equal(hash(bytes),p.receiptSha256);const receipt=JSON.parse(bytes);validateReceipt(receipt,r);assert.deepEqual(await inventory(output),receipt.files);qualifyRootHtml(await fs.readFile(path.join(output,'index.html'),'utf8'),receipt.files);
  return {...p,key,output,receiptData:receipt,receiptSha256:hash(bytes)};
}
