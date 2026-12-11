import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {authorize,sha256,PRIVATE_REF} from './authority.mjs';
import {observeExistingPasteReads} from '../writer-435-range/observe.mjs';
const root=path.resolve(fileURLToPath(new URL('../..',import.meta.url)));
const proof=JSON.parse(fs.readFileSync(new URL('./diagnostic-source.json',import.meta.url)));
const raw=(rev,p)=>execFileSync('git',['show',rev+':'+p],{cwd:root,maxBuffer:16000000});
test('only three existing-read log calls distinguish actual instrumented source from frozen production',()=>{
  const p=proof.changedProductFiles[0].path,original=raw(proof.basis,p).toString(),actual=raw(proof.appSource,p).toString();
  assert.equal(actual,observeExistingPasteReads(original));
  assert.equal(actual.replace(/\n\(globalThis as any\)\.__writer435Stage\?\.\([^\n]*\);/g,''),original);
  assert.equal((actual.match(/\bawait\b/g)||[]).length,(original.match(/\bawait\b/g)||[]).length);
  assert.equal(sha256(Buffer.from(actual)),proof.changedProductFiles[0].instrumentedSHA256);
  assert.deepEqual(execFileSync('git',['diff','--name-only',proof.basis,proof.appSource],{cwd:root,encoding:'utf8'}).trim().split('\n'),[p]);
});
test('actual builder, config, lock and fixture are unchanged; consumer bytes remain original 88aa',()=>{
  for(const p of ['scripts/writer-proefbuild.mjs','vite.config.ts','pnpm-lock.yaml','public/templates/nieuw.docx'])assert(raw(proof.basis,p).equals(raw(proof.appSource,p)));
  for(const p of ['case.mjs','observe.mjs','completion.mjs'])assert(raw('88aa98cb8f118a5786a148093aa59114daa11e49','qa/writer-435-range/'+p).equals(fs.readFileSync(path.join(root,'qa/writer-435-range',p))));
});
test('source-instrumented authority rejects acceptance, wrong app and ordinary parent ref before checkout',()=>{
  const h='a'.repeat(40),request={...JSON.parse(fs.readFileSync(new URL('./baseline435.pending.json',import.meta.url))),executionApproved:true,qaSource:h,qaTree:h,nonce:'b'.repeat(32),manifestSha256:'c'.repeat(64),fixtureSha256:'d'.repeat(64),issuedAtUTC:'2026-12-11T09:00:00Z',startNotAfterUTC:'2026-12-11T09:05:00Z',stopAtUTC:'2026-12-11T10:00:00Z',inputStopAtUTC:'2026-12-11T09:50:00Z'};
  const env={CI:'true',GITHUB_ACTIONS:'true',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'writer-private',GITHUB_RUN_ID:'123',GITHUB_ACTOR:'jungle-diff',GITHUB_TRIGGERING_ACTOR:'jungle-diff',GITHUB_REPOSITORY:'OpenAEC-Foundation/open-office-studio',RUNNER_OS:'Linux',GITHUB_REF:PRIVATE_REF,GITHUB_SHA:h,GITHUB_WORKFLOW_SHA:h,GITHUB_WORKFLOW_REF:`OpenAEC-Foundation/open-office-studio/.github/workflows/office-tab-focus.yml@${PRIVATE_REF}`,WRITER_PURPOSE:'baseline435'};
  const call=(r=request,e=env)=>{const b=Buffer.from(JSON.stringify(r));return authorize({raw:b,expectedHash:sha256(b),env:e,now:Date.parse('2026-12-11T09:01:00Z')});};
  assert.equal(call().request.appSource,proof.appSource);
  assert.throws(()=>call({...request,purpose:'acceptance'},{...env,WRITER_PURPOSE:'acceptance'}),/no acceptance authority/);
  assert.throws(()=>call({...request,appSource:proof.basis}));assert.throws(()=>call(request,{...env,GITHUB_REF:'refs/heads/codex/writer-paste-ci-20261211'}));
});
test('new private branch has static Linux-only matrix and diagnostic collection, never automatic default',()=>{
  const y=fs.readFileSync(path.join(root,'.github/workflows/office-tab-focus.yml'),'utf8'),s=fs.readFileSync(new URL('./run.mjs',import.meta.url),'utf8');
  assert(y.includes('options: [baseline435]'));assert(y.includes('os: [ubuntu-22.04]'));assert(y.includes('default: false'));
  assert(s.includes('caseId: "baseline435-existing-reads-instrumented", diagnostic: true'));
  assert(y.includes('if: github.event_name != \'workflow_dispatch\' || !inputs.writer_private_qa'));
});
