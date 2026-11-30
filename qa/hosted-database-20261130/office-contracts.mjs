import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
export const hash=data=>createHash('sha256').update(data).digest('hex');
export const products={office:'Open Office Studio',writer:'Open Writer Studio',spreadsheet:'Open Spreadsheet Studio',presentation:'Open Presentation Studio',email:'Open Email Studio',notition:'Open Notition Studio',database:'Open Database Studio'};
export const privateEndpoint='https://open-feedback-studio.pages.dev/api/private-feedback';
export const git=(repo,...args)=>execFileSync('git',args,{cwd:repo,encoding:'utf8'}).trim();
const child=(root,target)=>{const rel=path.relative(root,target);assert(rel&&!rel.startsWith('..')&&!path.isAbsolute(rel),'Path must stay under declared root');return rel.replaceAll(path.sep,'/');};
export async function inventory(root){
  assert(!(await fs.lstat(root)).isSymbolicLink(),'Output root cannot be a symlink');const result={};
  async function walk(dir,prefix=''){
    for(const e of (await fs.readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){
      assert(!e.isSymbolicLink(),'Output cannot contain symlinks');const p=path.join(dir,e.name),name=prefix+e.name;
      if(e.isDirectory())await walk(p,name+'/');else {assert(e.isFile());result[name]=hash(await fs.readFile(p));}
    }
  }
  await walk(root);assert(result['index.html']);return result;
}
export async function verifyRequest(file,expectedHash){
  assert(/^[a-f0-9]{64}$/.test(expectedHash??''),'Explicit request SHA256 required');const bytes=await fs.readFile(file);assert.equal(hash(bytes),expectedHash);
  const r=JSON.parse(bytes);assert.equal(r.schemaVersion,1);assert.equal(r.executionApproved,true,'Preparation request remains disabled');
  assert(/^[a-f0-9]{40}$/.test(r.source??'')&&/^[a-f0-9]{40}$/.test(r.tree??''),'NEW final source/tree required');assert(r.version&&/^[a-f0-9]{40}$/.test(r.feedbackReviewedCommit??'')&&/^[a-f0-9]{64}$/.test(r.feedbackReviewSha256??''));
  r.repo=await fs.realpath(r.repo);assert.equal(git(r.repo,'status','--porcelain'),'','Candidate source must be clean');
  assert.equal(git(r.repo,'rev-parse','HEAD'),r.source);assert.equal(git(r.repo,'rev-parse','HEAD^{tree}'),r.tree);
  const version=JSON.parse(await fs.readFile(path.join(r.repo,'versie.json'),'utf8')).versie;
  assert.equal(version,r.version);assert.equal(JSON.parse(await fs.readFile(path.join(r.repo,'package.json'),'utf8')).version,r.version);
  assert(Object.keys(r.sourceFileSha256??{}).length>=6,'Explicit final fix/feedback source-file bindings required');
  for(const p of ['scripts/tekstengine-compatibiliteit.ts','scripts/tekst-woordwissen.ts','src/tekst/bewerken/woordwissen.ts','scripts/presentatieengine-compatibiliteit.ts','scripts/presentatie-woordwissen.ts','src/feedback/service.ts','src/feedback/FeedbackKnop.tsx'])assert(/^[a-f0-9]{64}$/.test(r.sourceFileSha256[p]??''),'Missing final source file binding: '+p);
  for(const [p,digest] of Object.entries(r.sourceFileSha256))assert.equal(hash(execFileSync('git',['show',r.source+':'+p],{cwd:r.repo})),digest,'Canonical source binding: '+p);
  assert(Array.isArray(r.selectedShells)&&r.selectedShells.length&&new Set(r.selectedShells).size===r.selectedShells.length);
  for(const key of r.selectedShells)assert(products[key],'Unknown shell');
  assert(r.combinedWordDelete!==true||r.selectedShells.includes('office'),'Combined Writer/Presentation proof needs Suite');
  r.output=path.resolve(r.output);await fs.mkdir(r.output,{recursive:false});
  return {...r,requestSha256:hash(bytes)};
}
export async function verifyPackage(r,key){
  const p=r.packages[key];assert(p&&p.outDir&&p.receipt&&p.receiptSha256&&p.builderPath,'Missing actual package/receipt allocation: '+key);
  if(key!=='database')assert.equal(p.route,'/office/','Office shell must use actual hosted /office/ route');
  else assert(p.route&&p.separateEntryConfirmed===true&&p.entryConfig==='apps/database-studio/vite.config.ts','Database needs separate actual entry/prefix receipt');
  assert(p.route.startsWith('/')&&p.route.endsWith('/')&&!p.route.includes('..'));
  const output=await fs.realpath(path.resolve(r.repo,p.outDir));child(r.repo,output);
  const receiptBytes=await fs.readFile(path.resolve(r.repo,p.receipt));assert.equal(hash(receiptBytes),p.receiptSha256);
  const receipt=JSON.parse(receiptBytes);assert.equal(receipt.schemaVersion,1);assert.equal(receipt.source,r.source);assert.equal(receipt.tree,r.tree);assert.equal(receipt.route,p.route);
  assert.equal(receipt.base,p.route==='/'?'/':'./','Production relative-base binding required');
  assert.equal(receipt.outDir,child(r.repo,output));assert.equal(receipt.lockSha256,hash(await fs.readFile(path.join(r.repo,'pnpm-lock.yaml'))));
  const localBuilder=await fs.readFile(path.join(r.repo,p.builderPath)),canonical=execFileSync('git',['show',r.source+':'+p.builderPath],{cwd:r.repo});
  assert.equal(localBuilder.toString().replaceAll('\r\n','\n'),canonical.toString().replaceAll('\r\n','\n'),'Builder differs beyond checkout EOL');
  assert([hash(localBuilder),hash(canonical)].includes(receipt.builder),'Builder receipt hash must match pinned canonical or CRLF-only checkout bytes');
  assert.deepEqual(await inventory(output),receipt.files,'Every production output file must match receipt; no added/stale assets');
  const html=await fs.readFile(path.join(output,'index.html'),'utf8');assert(!html.includes('/@vite/client')&&!html.includes('/src/'));
  for(const m of html.matchAll(/\b(?:src|href)\s*=\s*["']([^"']+)["']/g))assert(!/^(?:https?:)?\/\//.test(m[1])&&!m[1].startsWith('/'),'Production entry must use bundled relative paths');
  return {...p,key,output,receiptData:receipt,receiptSha256:hash(receiptBytes)};
}
export async function verifyFixture(r,name){const f=r.fixtures[name];assert(f?.path&&f.sha256&&f.origin);const bytes=await fs.readFile(path.resolve(f.path));assert.equal(hash(bytes),f.sha256);return {bytes,sha256:f.sha256,origin:f.origin};}
