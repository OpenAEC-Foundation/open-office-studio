import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {routePlan,buildReceiptOptions} from './run.mjs';
import {verifyBuildReceipt} from '../../scripts/writer-proefbuild.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex');
test('actual production verifier receives outDir for both parent routes and child; stale assets still reject',async()=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'writer-parent-receipt-'));
  const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim();
  try{
    git('init','--quiet','--initial-branch=receipt-fixture');
    await fs.writeFile(path.join(root,'.gitignore'),'.local/\n');
    await fs.writeFile(path.join(root,'pnpm-lock.yaml'),'fixture lock\n');
    git('add','.');git('-c','user.name=Receipt fixture','-c','user.email=fixture@example.invalid','commit','--quiet','-m','Fixture');
    const builder=await fs.readFile(new URL('../../scripts/writer-proefbuild.mjs',import.meta.url));
    for(const route of ['/','/office/']){
      const rp=routePlan(route,root);await fs.mkdir(rp.dist,{recursive:true});
      await fs.writeFile(path.join(rp.dist,'index.html'),'<main>bound fixture</main>');
      const receipt={schemaVersion:1,source:git('rev-parse','HEAD'),tree:git('rev-parse','HEAD^{tree}'),route,outDir:path.relative(root,rp.dist).split(path.sep).join('/'),files:{'index.html':hash('<main>bound fixture</main>')},lockSha256:hash('fixture lock\n'),builder:hash(builder)};
      await fs.writeFile(rp.receiptPath,JSON.stringify(receipt));
      await assert.rejects(verifyBuildReceipt({cwd:root,...rp}),/paths\[1\]/,'historical parent call actually reproduces');
      assert.deepEqual(await verifyBuildReceipt(buildReceiptOptions(root,rp)),receipt);
      assert.deepEqual(await verifyBuildReceipt(buildReceiptOptions(root,{...rp,inputEndMs:1})),receipt);
      await fs.writeFile(path.join(rp.dist,'index.html'),'stale');
      await assert.rejects(verifyBuildReceipt(buildReceiptOptions(root,rp)),/Built files changed/);
    }
  }finally{
    assert.equal(path.dirname(root),path.resolve(os.tmpdir()));assert(path.basename(root).startsWith('writer-parent-receipt-'));
    await fs.rm(root,{recursive:true,force:true});
  }
});
test('all actual parent and child verification calls use the reviewed adapter',async()=>{
  const source=await fs.readFile(new URL('./run.mjs',import.meta.url),'utf8');
  assert.equal((source.match(/verifyBuildReceipt\(buildReceiptOptions\(appRoot, rp\)\)/g)||[]).length,2);
  assert(source.includes('const options = buildReceiptOptions(appRoot, r);'));
  assert(!source.includes('verifyBuildReceipt({ cwd: appRoot, ...rp })'));
});
