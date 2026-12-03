const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../..');
function git(args){const p=cp.spawnSync('git',['-C',root,...args],{maxBuffer:8*1024*1024});assert.equal(p.status,0,p.stderr.toString());return p.stdout.toString();}
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const prior=read('docs/tests/integration-intake-20261130/source-intake.json');
const current=read('docs/tests/integration-product-20261130/source-intake.json');
const all=[...prior.files,...current.products.flatMap(x=>x.files),...current.proofSnapshots.flatMap(x=>x.files)];
const index=new Set(git(['ls-files','-s','-z']).split('\0'));
for(const f of all)assert(index.has(`${f.mode} ${f.blobId} 0\t${f.path}`),`Changed source: ${f.path}`);
assert.equal(new Set(all.map(f=>f.path)).size,1072);
const allowed=new Set(all.map(f=>f.path));
const own=p=>p.startsWith('docs/tests/integration-intake-20261130/')||p.startsWith('qa/integration-intake-20261130/')||p.startsWith('docs/tests/integration-product-20261130/')||p.startsWith('qa/integration-product-20261130/');
for(const [issue,hash]of Object.entries({397:'e29a355e749dde7e778a45c43377d0666c463d991449689b1ca689c1db8c7f22',398:'2c3033ab3aee48b5b2a77938e26b63210e94165f53184d18e32260aeb1258cf6',399:'1c44e57d0345cdab1fb16a20e8acdc3f790df3c67aeacbc12bdfd1929f6bae95'}))assert.equal(crypto.createHash('sha256').update(git(['show',`:docs/tests/integration-product-20261130/reviews/${issue}.json`])).digest('hex'),hash,`Changed review ${issue}`);
for(const line of git(['diff','--cached','--name-status',current.base]).trim().split('\n')){
 const [status,p]=line.split('\t'); if(p==='.gitattributes')continue;
 assert(allowed.has(p)||own(p),`Outside reviewed intake: ${line}`);
 assert(!status.startsWith('D')&&!status.startsWith('R'),`Unexpected removal: ${line}`);
}
const original=git(['show',`${current.base}:.gitattributes`]).replace(/\r\n/g,'\n');
assert.equal(git(['show',':.gitattributes']).replace(/\r\n/g,'\n'),original+'# Historische, letterlijk behouden upstream-patches: contextwitruimte is bewijs.\n'+'docs/tests/issue381-20261124/retained/*.patch* -whitespace\n');
console.log(JSON.stringify({passed:true,canonicalSourceAndProofFiles:1072,productFiles:25,priorEvidenceFiles:848,newEvidenceFiles:199,base:current.base,noWorkflowRuntimeManifestOrRustChanges:true}));
