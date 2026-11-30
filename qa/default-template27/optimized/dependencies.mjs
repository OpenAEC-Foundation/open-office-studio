import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile,realpath,stat} from 'node:fs/promises';
import {resolve,join,dirname} from 'node:path';
import {below,sha256} from './contract.mjs';

/** Only the already-qualified application checkout may provide test libraries. */
export async function applicationLibraries(appRoot,names=['playwright','fflate','@xmldom/xmldom']){
  appRoot=await realpath(appRoot);
  const packagePath=join(appRoot,'package.json'),packageBytes=await readFile(packagePath),application=JSON.parse(packageBytes);
  const dependencyRoot=await realpath(join(appRoot,'node_modules'));assert((await stat(dependencyRoot)).isDirectory());
  const require=createRequire(packagePath),modules={},receipt={appRoot,dependencyRoot,applicationPackageSha256:sha256(packageBytes),packages:[]};
  for(const name of names){
    assert(['playwright','fflate','@xmldom/xmldom'].includes(name),'Unexpected test dependency');
    const expected=application.dependencies?.[name]??application.devDependencies?.[name];
    assert(typeof expected==='string'&&/^\d+\.\d+\.\d+$/.test(expected),'Exact application dependency pin required: '+name);
    const entry=await realpath(require.resolve(name));assert(below(dependencyRoot,entry),'Dependency resolved outside application node_modules: '+name);
    let directory=dirname(entry),metadataPath,metadata,metadataBytes;
    while(below(dependencyRoot,directory)){
      const candidate=join(directory,'package.json');
      try{metadataBytes=await readFile(candidate);metadata=JSON.parse(metadataBytes);metadataPath=candidate;break;}
      catch(error){if(error.code!=='ENOENT')throw error;directory=dirname(directory);}
    }
    assert(metadataPath&&metadata?.name===name,'Dependency package identity mismatch: '+name);
    assert.equal(metadata.version,expected,'Application dependency version mismatch: '+name);
    // There is deliberately no catch/fallback to imports relative to QAroot.
    modules[name]=require(name);
    receipt.packages.push({name,version:metadata.version,entry,entrySha256:sha256(await readFile(entry)),metadataPath,metadataSha256:sha256(metadataBytes)});
  }
  return {modules,receipt};
}
