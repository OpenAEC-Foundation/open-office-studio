// One official small Mac proof GET; never downloads the Office archive.
const fs=require('node:fs');
const path=require('node:path');
const cp=require('node:child_process');
const raw=path.join(__dirname,'raw'); fs.mkdirSync(raw,{recursive:true});
const base='repos/OpenAEC-Foundation/open-office-studio/';
for(const [name,endpoint] of [
 ['run.json','actions/runs/48531487600'],
 ['jobs.json','actions/runs/48531487600/jobs'],
 ['artifacts.json','actions/runs/48531487600/artifacts'],
 ['../original-proof.zip','actions/artifacts/16399199723/zip']
]){
 const target=path.resolve(raw,name);
 if(fs.existsSync(target)){console.log(JSON.stringify({existingPreserved:name}));continue;}
 const call=cp.spawnSync('gh',['api',base+endpoint],{timeout:60000,maxBuffer:8*1024*1024,windowsHide:true});
 if(call.status!==0){
  fs.writeFileSync(target+'.partial',call.stdout||Buffer.alloc(0));
  fs.writeFileSync(target+'.error',call.stderr||String(call.error));
  throw Error(`Official GET failed ${endpoint}; ${call.status}; ${call.error||''}`);
 }
 fs.writeFileSync(target,call.stdout,{flag:'wx'});
 console.log(JSON.stringify({retained:name,bytes:call.stdout.length}));
}
