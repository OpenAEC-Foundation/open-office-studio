/** Local-file Git transports only: independent object stores, no network/CI/browser. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {execFileSync,spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {commandSpec} from './command.mjs';
import {superviseOwnCommand} from './own-command.mjs';
const root=path.resolve(fileURLToPath(new URL('../..',import.meta.url))),required=['747f0bc7244a5d56bdaceaa6374f2b4d4df74eea','9074b1e686bf1942625378339ba0f49fb80bd31e','7c71b0d87c62daefede8c407f7c762f4c751aaf7','f311b7e5daefca656895304732749cd45d55a25e'];
const isolatedEnv={...process.env};for(const key of['GIT_DIR','GIT_WORK_TREE','GIT_COMMON_DIR','GIT_OBJECT_DIRECTORY','GIT_ALTERNATE_OBJECT_DIRECTORIES'])delete isolatedEnv[key];
test('Fixed object fetch admits only four immutable sources, depth8/no tags/submodules/HEAD updates, original21min floor',()=>{const s=commandSpec('preflight-objects','/app','/qa');assert.equal(s.command,'git');assert.equal(s.cwd,'/qa');assert.equal(s.minimumMs,21*60000);assert.deepEqual(s.args,['fetch','--depth=8','--no-tags','--no-recurse-submodules','--no-write-fetch-head','origin',...required]);assert.throws(()=>commandSpec('preflight-objects --all','/app','/qa'));});
test('Actual four fixed SHAs become available in a genuinely separate store; HEAD/refs unchanged; bad SHA fails',async()=>{
 const parent=fs.realpathSync(os.tmpdir()),temp=fs.realpathSync(fs.mkdtempSync(path.join(parent,'feature-object-store-'))),git=(args,options={})=>execFileSync('git',args,{cwd:temp,env:isolatedEnv,encoding:'utf8',timeout:30000,maxBuffer:16*1024*1024,...options});
 try{
  git(['init','--quiet','--initial-branch=fixture']);git(['config','core.autocrlf','false']);git(['config','protocol.file.allow','always']);fs.writeFileSync(path.join(temp,'own.txt'),'independent store\n');git(['add','own.txt']);git(['-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','--quiet','-m','Independent initial HEAD']);
  const head=git(['rev-parse','HEAD']).trim(),refs=git(['for-each-ref','--format=%(refname) %(objectname)']);
  for(const sha of required)assert.notEqual(spawnSync('git',['cat-file','-e',sha+'^{commit}'],{cwd:temp,env:isolatedEnv,encoding:'utf8'}).status,0,'must be absent before fetch');
  assert.equal(fs.existsSync(path.join(temp,'.git/objects/info/alternates')),false);
  const common=execFileSync('git',['rev-parse','--git-common-dir'],{cwd:root,env:isolatedEnv,encoding:'utf8'}).trim();git(['remote','add','origin',pathToFileURL(path.resolve(root,common)).href]);
  const spec=commandSpec('preflight-objects',temp,temp),receiptPath=path.join(temp,'fetch-receipt.json'),result=await superviseOwnCommand({...spec,env:isolatedEnv,deadlineEpochMs:Date.now()+60000,receiptPath});
  assert.equal(result.status,'PASS');assert.equal(result.ownedRootExitObserved,true);assert.equal(result.timedOut,false);assert.equal(result.signal,null);
  for(const sha of required)assert.equal(git(['cat-file','-t',sha]).trim(),'commit');
  const sample=[['747f0bc7244a5d56bdaceaa6374f2b4d4df74eea','src/tekst/navigator/engine.ts'],['9074b1e686bf1942625378339ba0f49fb80bd31e','qa/navigator447-20261215/consumer.mjs'],['7c71b0d87c62daefede8c407f7c762f4c751aaf7','qa/spreadsheet448-20261215/consumer.mjs'],['f311b7e5daefca656895304732749cd45d55a25e','qa/paste-special-20261210/browser.mjs']];
  for(const[sha,file]of sample){const local=execFileSync('git',['show',sha+':'+file],{cwd:temp,env:isolatedEnv,maxBuffer:16*1024*1024}),original=execFileSync('git',['show',sha+':'+file],{cwd:root,maxBuffer:16*1024*1024});assert.deepEqual(local,original);}
  assert(git(['rev-list','--max-count=8',required[0]]).split('\n').includes('f7681531b1921820d84f06d5c2f50e32cb772f3f'),'APP ancestry reaches required BASE');
  assert.equal(git(['rev-parse','HEAD']).trim(),head);assert.equal(git(['for-each-ref','--format=%(refname) %(objectname)']),refs);assert.equal(fs.existsSync(path.join(temp,'.git/FETCH_HEAD')),false);assert.equal(fs.existsSync(path.join(temp,'.git/objects/info/alternates')),false);
  const bad=[...spec.args];bad[bad.indexOf(required[0])]='0'.repeat(40);const denied=spawnSync(spec.command,bad,{cwd:temp,env:isolatedEnv,encoding:'utf8',timeout:30000,maxBuffer:1024*1024});assert.notEqual(denied.status,0);assert.equal(git(['rev-parse','HEAD']).trim(),head);
  assert.notEqual(spawnSync('git',['cat-file','-e','ddc252ec36e7e59ec98a752eed8b69d13a9d9470^{commit}'],{cwd:temp,env:isolatedEnv,encoding:'utf8'}).status,0,'unrequested proof commit not fetched');
  fs.mkdirSync(path.join(root,'.local/feature-parent-validation'),{recursive:true});fs.writeFileSync(path.join(root,'.local/feature-parent-validation/separate-store.json'),JSON.stringify({result,initialMissing:required,allFourNowAvailable:true,APPBASEWithinDepth8:true,noAlternates:true,HEADUnchanged:true,refsUnchanged:true,fetchHeadNotWritten:true,badSHARejected:true,unrequestedCommitAbsent:true,transport:'file:// existing local Git only; not a network GET'},null,2)+'\n');
 }finally{assert.equal(fs.realpathSync(path.dirname(temp)),parent);assert(path.basename(temp).startsWith('feature-object-store-'));fs.rmSync(temp,{recursive:true,force:true});}
});
test('Object materialization step is unconditional before full23 preflight and all build/input',()=>{const r=createRequire(import.meta.url),p=createRequire(r.resolve('playwright')),core=path.dirname(p.resolve('playwright-core')),y=r(path.join(core,'lib/utilsBundle.js')).yaml.parse(fs.readFileSync(path.join(root,'.github/workflows/office-tab-focus.yml'),'utf8')),steps=y.jobs['feature-private'].steps,i=steps.findIndex(s=>s.run?.includes('command.mjs preflight-objects ')),pre=steps.findIndex(s=>s.run?.includes('command.mjs parent-checks '));assert(i>=0&&i<pre);assert.equal(steps[i].if,undefined);assert.equal(steps[i]['continue-on-error'],undefined);});
