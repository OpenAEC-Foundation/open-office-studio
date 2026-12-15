/** Fixed APP C and a separate QA-only child of original main. */
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {sha256,APP_SOURCE,APP_TREE} from './authority.mjs';
export const BASE='e482327ef97da7eded8a8ae98698a02f729b9abe';
export const allowed=p=>p==='.github/workflows/office-tab-focus.yml'||p.startsWith('qa/presentation-layout-round-20261215/')||p.startsWith('qa/presentation-layout-history-20261215/');
export const git=(cwd,...args)=>execFileSync('git',args,{cwd,encoding:'utf8',maxBuffer:8*1024*1024}).trim();
export function tree(root,source){const result=new Map();for(const row of execFileSync('git',['ls-tree','-r','-z',source],{cwd:root,maxBuffer:8*1024*1024}).toString().split('\0').filter(Boolean)){const at=row.indexOf('\t');assert(at>0);const file=row.slice(at+1);assert(!result.has(file));result.set(file,row.slice(0,at));}return result;}
export function qualifyTrees(base,application,control,expectedAppChanges){
 assert(base.size>0&&base.size<=30000&&application.size<=30000&&control.size<=30000);
 const expected=new Map(expectedAppChanges.map(x=>[x.path,x.object]));assert.equal(expected.size,14);
 const appChanges=[],qaChanges=[];let unchanged=0;
 for(const p of new Set([...base.keys(),...application.keys(),...control.keys()])){
  if(base.get(p)!==application.get(p)){assert(expected.has(p),`Unreviewed APP input: ${p}`);assert.equal(application.get(p),expected.get(p));appChanges.push(p);}
  if(base.get(p)!==control.get(p)){assert(allowed(p)&&control.has(p),`QA changed/removed product input: ${p}`);assert(/^100(?:644|755) blob /.test(control.get(p)));qaChanges.push(p);}else unchanged++;
 }
 assert.deepEqual(appChanges.sort(),[...expected.keys()].sort());return{unchanged,qaChanges,appChanges,productChangedByQA:false};
}
export function assertTextCheckout(actual,canonical){assert(actual.equals(canonical)||actual.equals(Buffer.from(canonical.toString('utf8').replace(/\r?\n/g,'\r\n'))),'Checkout differs from canonical Git bytes/exact CRLF representation');}
export function qualifySources(appRoot,qaRoot,r){
 assert.equal(r.appSource,APP_SOURCE);assert.equal(r.appTree,APP_TREE);
 for(const[root,commit,expectedTree]of[[appRoot,r.appSource,r.appTree],[qaRoot,r.qaSource,r.qaTree]]){assert.equal(git(root,'rev-parse','HEAD'),commit);assert.equal(git(root,'rev-parse','HEAD^{tree}'),expectedTree);assert.equal(git(root,'status','--porcelain'),'','Source checkout must be clean');}
 const canonical=p=>execFileSync('git',['show',`${r.qaSource}:${p}`],{cwd:qaRoot,maxBuffer:4*1024*1024});
 const pins=JSON.parse(canonical('qa/presentation-layout-round-20261215/app-inputs.json'));assert.equal(pins.base,BASE);assert.equal(pins.source,APP_SOURCE);assert.equal(pins.tree,APP_TREE);
 const app=tree(appRoot,r.appSource),qa=tree(qaRoot,r.qaSource),result=qualifyTrees(tree(qaRoot,BASE),app,qa,pins.changes);
 for(const e of pins.changes){const b=execFileSync('git',['show',`${r.appSource}:${e.path}`],{cwd:appRoot});assert.equal(sha256(b),e.sha256);assert.equal(b.length,e.bytes);assertTextCheckout(readFileSync(path.join(appRoot,e.path)),b);}
 for(const p of['package.json','pnpm-lock.yaml','scripts/writer-proefbuild.mjs']){assert.equal(app.get(p),qa.get(p));assert.deepEqual(readFileSync(path.join(appRoot,p)),readFileSync(path.join(qaRoot,p)));}
 assert.equal(sha256(canonical(r.consumerPath)),r.consumerSha256);assert.equal(sha256(canonical('qa/presentation-layout-history-20261215/fixture.mjs')),r.fixtureModuleSha256);
 assert.equal(sha256(readFileSync(path.join(appRoot,r.fixturePath))),r.fixtureSha256);
 const raw=canonical('qa/presentation-layout-round-20261215/manifest.json');assert.equal(sha256(raw),r.manifestSha256);
 for(const e of JSON.parse(raw).inputs){const b=canonical(e.path);assert.equal(sha256(b),e.sha256);assert.equal(b.length,e.bytes);assertTextCheckout(readFileSync(path.join(qaRoot,e.path)),b);}
 return{...result,appSource:r.appSource,appTree:r.appTree,qaSource:r.qaSource,qaTree:r.qaTree,manifestSha256:r.manifestSha256,fullAppInputs:[...app].map(([file,object])=>({file,object}))};
}
