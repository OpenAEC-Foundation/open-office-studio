import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {commandSpec} from './command.mjs';
const require=createRequire(import.meta.url);
test('CI preflight is the exact full29-test TAP command with original21min floor and QA cwd',()=>{
 const spec=commandSpec('parent-checks','/fixed-app','/fixed-qa');assert.equal(spec.command,process.execPath);assert.equal(spec.cwd,'/fixed-qa');assert.equal(spec.minimumMs,21*60000);
 assert.deepEqual(spec.args,['--test','--test-reporter=tap','qa/feature-round-20261218/contract.checks.mjs','qa/feature-round-20261218/build-options.checks.mjs','qa/feature-round-20261218/entry.checks.mjs','qa/feature-round-20261218/independence.checks.mjs']);
 const source=fs.readFileSync(new URL('./command.mjs',import.meta.url),'utf8');assert(source.includes('deadlineEpochMs: plan.workEndMs'));assert(source.includes('`${kind}-supervisor.json`'));assert(source.includes('assert.equal(result.status, "PASS")'));
 assert.throws(()=>commandSpec('parent-checks --skip','/a','/q'));
});
test('CI preflight is unconditional after both installs and before Chromium, both builds and input; artifact retains its proof map',()=>{
 const r=createRequire(require.resolve('playwright')),core=path.dirname(r.resolve('playwright-core')),yaml=require(path.join(core,'lib/utilsBundle.js')).yaml;
 const workflow=yaml.parse(fs.readFileSync(new URL('../../.github/workflows/office-tab-focus.yml',import.meta.url),'utf8')),job=workflow.jobs['feature-private'],steps=job.steps;
 const index=kind=>steps.findIndex(s=>s.run?.includes('/command.mjs '+kind+' ')),pre=index('parent-checks');assert(pre>index('app-install'));assert(pre>index('qa-install'));
 for(const kind of['browser-install','build-root','build-hosted'])assert(pre<index(kind));assert(pre<steps.findIndex(s=>s.run?.includes('round-entry.mjs --run')));
 assert.equal(steps[pre].if,undefined);assert.equal(steps[pre]['continue-on-error'],undefined);assert.equal(steps[pre].run,'node .local/control/qa/feature-round-20261218/command.mjs parent-checks .local/app');
 assert.deepEqual(job.strategy.matrix.os,['macos-latest']);assert.deepEqual(job.strategy.matrix.caseKind,['spreadsheet448']);
 const upload=steps.find(s=>s.uses==='actions/upload-artifact@v4');assert(upload.with.path.includes('.local/control/.local/feature-round-parent/'));
});
