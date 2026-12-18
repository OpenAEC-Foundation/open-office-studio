/** Test-fixture evidence only; never alters an owned-child controller or verdict. */
import fs from 'node:fs';
import path from 'node:path';
export function retainEntryFixture(qaRoot,mode,receiptPath,phasePath,error){
 const parent=path.join(qaRoot,'.local/feature-round-parent');fs.mkdirSync(parent,{recursive:true});
 const output=fs.mkdtempSync(path.join(parent,'entry-fixture-'+mode+'-'));
 const sources={'supervisor.json':receiptPath,'stdout.txt':receiptPath+'.stdout','stderr.txt':receiptPath+'.stderr','phase.json':phasePath},missing=[];
 for(const[name,source]of Object.entries(sources)){if(fs.existsSync(source))fs.copyFileSync(source,path.join(output,name));else missing.push(name);}
 fs.writeFileSync(path.join(output,'evidence.json'),JSON.stringify({mode,error:error?{name:error.name,message:error.message,stack:error.stack}:null,missing,scope:'Original fixture bytes retained before temporary-folder cleanup; no cause or cleanup promotion'},null,2)+'\n',{flag:'wx'});
 return output;
}
