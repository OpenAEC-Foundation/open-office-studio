const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const cp = require('node:child_process');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const {createRequire} = require('node:module');
const app = process.argv[2];
if (!app) throw Error('Pass the exact candidate checkout path');
const HEAD='0be1dd258d75c10cc030fa4bc3d7ecc304bc0300';
const BASE='ba7df995831e25f3cce9d7881062e13718dbddc3';
const C1='d4ae9aeb17d2790354eb8b9be82d47a86e98cd5c';
const AUTHOR='e3b6c753c1a8bbc9a1aa7bd3e3338914856d9936';
const git=(...args)=>cp.execFileSync('git',args,{cwd:app,maxBuffer:16*1024*1024});
const obj=(ref,p)=>git('show',`${ref}:${p}`);
const oid=(ref,p)=>git('rev-parse',`${ref}:${p}`).toString().trim();
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
assert.equal(git('rev-parse','HEAD').toString().trim(),HEAD);
assert.equal(git('status','--porcelain').toString(),'');
const doc='docs/tests/2026-12-10-odf434-subset/';
const subset=JSON.parse(obj(HEAD,doc+'subset.json'));
assert.equal(sha(obj(HEAD,doc+'subset.json')),'47b32d51da5d16495e62308d6d5d9d4fdc3be690e217d92381631ceef8beaaa3');
const inventory=JSON.parse(obj(HEAD,doc+'source-inventory.json'));
assert.equal(inventory.length,17);
for(const row of inventory){
 const bytes=obj(HEAD,row.path);
 assert.equal(oid(HEAD,row.path),row.GitBlob);
 assert.equal(bytes.length,row.canonicalGitBytes);
 assert.equal(sha(bytes),row.canonicalGitSha256);
 assert.equal(oid(HEAD,row.path),oid(C1,row.path));
 const working=fs.readFileSync(path.join(app,row.path));
 if(/\.(ods|odp)$/.test(row.path)) assert.deepEqual(working,bytes);
 else assert.equal(working.toString().replace(/\r\n/g,'\n'),bytes.toString().replace(/\r\n/g,'\n'));
}
for(const p of subset.IN.productFiles) assert.equal(oid(HEAD,p),oid(AUTHOR,p));
const critical=JSON.parse(obj(HEAD,doc+'critical-reuse.json'));
for(const row of critical){
 assert.equal(oid(HEAD,row.path),row.GitBlobOrTree);
 assert.equal(oid(BASE,row.path),row.GitBlobOrTree);
 assert.equal(oid(C1,row.path),row.GitBlobOrTree);
}
for(const row of JSON.parse(obj(HEAD,doc+'index.json'))){
 const bytes=obj(HEAD,doc+row.path); assert.equal(bytes.length,row.bytes); assert.equal(sha(bytes),row.sha256);
}
const changed=git('diff','--name-only',BASE,HEAD).toString().trim().split('\n');
assert.equal(changed.length,24);
assert.deepEqual(changed.filter(p=>!p.startsWith(doc)).sort(),subset.IN.files.slice().sort());
const report=JSON.parse(obj(HEAD,doc+'local-targeted-tests.json'));
const statuses=report.testResults.flatMap(r=>r.assertionResults).reduce((a,r)=>(a[r.status]=(a[r.status]||0)+1,a),{});
assert.equal(statuses.passed,93); assert.equal(statuses.skipped,15); assert.equal(statuses.failed,undefined);
// Run actual candidate TypeScript modules with their actual parser and fflate.
// Only error-message translation is stubbed; no converter, native IPC, or save.
const req=createRequire(path.join(app,'package.json'));
assert.equal(fs.readFileSync(path.join(app,'node_modules/.pnpm/lock.yaml'),'utf8').replace(/\r\n/g,'\n'),obj(HEAD,'pnpm-lock.yaml').toString().replace(/\r\n/g,'\n'));
const ts=req('typescript'); const zip=req('fflate'); const cache=new Map();
function load(p){
 if(cache.has(p)) return cache.get(p).exports;
 const m={exports:{}}; cache.set(p,m);
 const source=obj(HEAD,p).toString();
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
 const localRequire=s=>s==='../i18n/config'?{__esModule:true,default:{t:k=>k}}:s.startsWith('.')?load(path.posix.normalize(path.posix.join(path.posix.dirname(p),s.replace(/\.ts$/,'')))+'.ts'):req(s);
 vm.runInThisContext(`(function(require,module,exports){${js}\n})`,{filename:`${HEAD}:${p}`})(localRequire,m,m.exports);
 return m.exports;
}
const inspect=load('src/import/odfverlies.ts').inspecteerOdfBron;
const NS='urn:oasis:names:tc:opendocument:xmlns:';
const tested=[];
function check(name,ext,xml,expected){
 const member=ext==='ods'?'META-INF/manifest.xml':'styles.xml';
 const bytes=zip.zipSync({[member]:typeof xml==='string'?zip.strToU8(xml):xml});
 assert.deepEqual(inspect(bytes,ext),expected); tested.push(name);
}
for(const ext of ['ods','odp']){
 const root=ext==='ods'?'manifest':'document-styles';
 const ns=NS+(ext==='ods'?'manifest':'office')+':1.0';
 const plain=`<r:${root} xmlns:r="${ns}"/>`;
 check(`${ext}: UTF-8 BOM`,ext,'\uFEFF'+plain,{status:'volledig',verlies:[]});
 check(`${ext}: DTD refused`,ext,'<!DOCTYPE x [<!ENTITY z "x">]>'+plain,{status:'onbekend',reden:'onleesbaar'});
 check(`${ext}: excessive XML depth`,ext,`<r:${root} xmlns:r="${ns}">`+'<a>'.repeat(257)+'</a>'.repeat(257)+`</r:${root}>`,{status:'onbekend',reden:'onleesbaar'});
 check(`${ext}: explicit foreign root namespace`,ext,plain.replace(ns,'urn:other'),{status:'onbekend',reden:'onleesbaar'});
 const oversized=new Uint8Array(4*1024*1024+1).fill(255);
 check(`${ext}: oversized invalid UTF-8 refused before decode`,ext,oversized,{status:'onbekend',reden:'te-groot'});
}
const result=JSON.stringify({status:'PASS_SOURCE_AND_PURE_ONLY',head:HEAD,tree:git('rev-parse',HEAD+'^{tree}').toString().trim(),changedPaths:changed.length,exactC1Paths:inventory.length,exactAuthorProductPaths:subset.IN.productFiles.length,criticalUnchangedPaths:critical.length,receiptEntries:6,reusedTargetedAssertions:statuses,independentActualModuleCounterchecks:tested,translationStubOnly:true,nativeConversion:false,nativeInput:false,newBuild:false},null,2)+'\n';
if(process.argv[3]) fs.writeFileSync(process.argv[3],result);
process.stdout.write(result);
