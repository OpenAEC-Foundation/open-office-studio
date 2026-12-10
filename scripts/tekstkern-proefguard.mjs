import assert from 'node:assert/strict';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import path from 'node:path';

export function kernelAllocation({now,source,actualSource,stop,event,attempt,actor,ref}) {
  assert(Number.isFinite(now));
  assert(/^[a-f0-9]{40}$/.test(source));assert.equal(actualSource,source);
  assert.equal(event,'workflow_dispatch');assert.equal(attempt,'1');assert.equal(actor,'jungle-diff');
  assert.equal(ref,'refs/heads/codex/writer-perf-kernel-20261210');
  assert.equal(stop,'2026-12-10T14:35:00Z');
  assert.equal(new Date(now).toISOString().slice(0,10),'2026-12-10');
  assert(now+55*60000<=Date.parse(stop),'Full 45-minute work and 10-minute cleanup reserve must fit after bounded checkout');
  return {source,checkedAtUTC:new Date(now).toISOString(),workEndUTC:new Date(now+45*60000).toISOString(),stopAtUTC:stop,
    checkoutCapMinutes:5,workMinutes:45,cleanupMinutes:10,publication:false,vendorReplacement:false};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
  const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
  assert.equal(git('status','--porcelain'),'');
  const p=kernelAllocation({now:Date.now(),source:process.env.KERNEL_EXPECTED_SOURCE,actualSource:git('rev-parse','HEAD'),
    stop:process.env.KERNEL_STOP_AT_UTC,event:process.env.GITHUB_EVENT_NAME,attempt:process.env.GITHUB_RUN_ATTEMPT,
    actor:process.env.GITHUB_ACTOR,ref:process.env.GITHUB_REF});
  assert.equal(process.env.GITHUB_ACTIONS,'true');assert(process.env.GITHUB_ENV);
  fs.mkdirSync('.local',{recursive:true});fs.writeFileSync('.local/tekstkern-proefguard.json',JSON.stringify(p,null,2)+'\n',{flag:'wx'});
  fs.appendFileSync(process.env.GITHUB_ENV,`KERNEL_WORK_END_UTC=${p.workEndUTC}\n`);
  console.log(JSON.stringify(p));
}
