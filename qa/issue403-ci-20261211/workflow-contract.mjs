/** Existing parser only; no Playwright/browser initialization. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
const {yaml}=createRequire(import.meta.url)(process.env.ISSUE403_YAML_BUNDLE);
const raw=readFileSync(new URL('../../.github/workflows/desktop.yml',import.meta.url),'utf8').replace(/\r\n/g,'\n');
const old=execFileSync('git',['show','60eb71bdd9fb5b21feefe0c6658a01ac06021fe4:.github/workflows/desktop.yml'],{encoding:'utf8'});
const a=yaml.parse(raw),b=yaml.parse(old),normal={...a.jobs.desktop,if:b.jobs.desktop.if};assert.deepEqual(normal,b.jobs.desktop);assert.deepEqual(a.permissions,b.permissions);assert.deepEqual(a.concurrency,b.concurrency);
const oldBlock=old.slice(old.indexOf('\n  desktop:\n')+1),newBlock=raw.slice(raw.indexOf('\n  desktop:\n')+1,raw.indexOf('\n  private403:\n')+1).replace(a.jobs.desktop.if,b.jobs.desktop.if);assert.equal(newBlock,oldBlock);
const p=a.jobs.private403;assert.equal(a.on.workflow_dispatch.inputs.private403.default,false);assert.equal(p['runs-on'],'ubuntu-22.04');assert.equal(p['timeout-minutes'],70);assert.equal(p.strategy,undefined);
assert(p.steps[0].name.includes('BEFORE checkout'));assert.equal(p.steps[1].with.ref,'${{ github.sha }}');assert.equal(p.steps[1].with['fetch-depth'],0);assert.equal(p.steps[1].with['persist-credentials'],false);
const authority=readFileSync(new URL('authority.py',import.meta.url),'utf8');const embedded=raw.split("          python3 - <<'ISSUE403_AUTHORITY'\n")[1].split('          ISSUE403_AUTHORITY\n')[0].split('\n').slice(0,-1).map(s=>s.slice(10)).join('\n')+'\n';assert.equal(embedded,authority);
assert.equal(p.steps.filter(s=>s.run?.includes('controller.py build')).length,1);assert.equal(p.steps.filter(s=>s.run?.includes('controller.py native')).length,1);
assert(p.steps.at(-1).with.path.includes('.local/issue403-ci/'));assert(!p.steps.at(-1).with.path.includes('native-odf-proof'));assert.equal(p.steps.at(-1)['timeout-minutes'],4);assert(p.steps.at(-2).run.includes("'upload',240000"));
console.log(JSON.stringify({status:'PASS_SOURCE_YAML_ONLY',normalProducerByteEqual:true,normalThreeOS:true,privateLinuxOnly:true,defaultOff:true,firstClockBeforeCheckout:true,fullHistory:true,allPrivateEvidenceUploaded:true}));
