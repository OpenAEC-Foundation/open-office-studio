// Parse real module contracts without instantiation or calling exports.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const [unpacked,npm,metadata]=process.argv.slice(2);
const meta=JSON.parse(fs.readFileSync(metadata));
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const contract=b=>{const m=new WebAssembly.Module(b);return {
 imports:WebAssembly.Module.imports(m).map(x=>`${x.module}:${x.name}:${x.kind}`).sort(),
 exports:WebAssembly.Module.exports(m).map(x=>`${x.name}:${x.kind}`).sort()};};
const result={};
for(const [role,name,key] of [['edit','docx_edit','oorspronkelijkWasmSha256'],['layout','docx_layout','oorspronkelijkLayoutWasmSha256']]){
 const actual=fs.readFileSync(path.join(unpacked,'_temp/math-core',name+'_bg.wasm'));
 const original=fs.readFileSync(path.join(npm,'dist/generated',role,name+'_bg.wasm'));
 assert.equal(sha(original),meta[key]);
 const got=contract(actual),before=contract(original); assert.deepEqual(got,before);
 result[role]={bytes:actual.length,sha256:sha(actual),originalNpmSha256:sha(original),imports:got.imports.length,exports:got.exports.length,contract:got,contractSha256:sha(JSON.stringify(got)),instantiated:false};
}
process.stdout.write(JSON.stringify({status:'PASS_REAL_MODULE_NAME_KIND_CONTRACT',kernels:result},null,2)+'\n');
