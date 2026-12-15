import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {commandSpec} from './command.mjs';
import {APP_SOURCE} from './authority.mjs';
const require=createRequire(import.meta.url);
test('Separate shallow QA store receives the exact fixed APP with bounded BASE ancestry before tests',()=>{const spec=commandSpec('test-inputs','/a','/q');assert.equal(spec.command,'git');assert.deepEqual(spec.args,['fetch','--no-tags','--depth=16','origin',APP_SOURCE]);assert.equal(spec.cwd,'/q');assert.equal(spec.minimumMs,16*60000);});
test('CI preflight fixes the complete46-test command within original16min floor and QA cwd',()=>{
 const spec=commandSpec('parent-checks','/fixed-app','/fixed-qa');assert.equal(spec.command,process.execPath);assert.equal(spec.cwd,'/fixed-qa');assert.equal(spec.minimumMs,16*60000);
 assert.deepEqual(spec.args,['--test','--test-reporter=tap','qa/presentation-layout-round-20261215/contract.checks.mjs','qa/presentation-layout-round-20261215/entry.checks.mjs','qa/presentation-layout-history-20261215/contract.checks.mjs']);
 const source=fs.readFileSync(new URL('./command.mjs',import.meta.url),'utf8');assert(source.includes('deadlineEpochMs: plan.workEndMs'));assert(source.includes('`${kind}-supervisor.json`'));assert(source.includes('assert.equal(result.status, "PASS")'));
 assert.throws(()=>commandSpec('parent-checks --skip','/a','/q'));
});
test('Actual mandatory preflight precedes Chromium, both builds and input; upload retains all outputs',()=>{
 const r=createRequire(require.resolve('playwright')),core=path.dirname(r.resolve('playwright-core')),yaml=require(path.join(core,'lib/utilsBundle.js')).yaml;
 const workflow=yaml.parse(fs.readFileSync(new URL('../../.github/workflows/office-tab-focus.yml',import.meta.url),'utf8')),job=workflow.jobs['layout-private'],steps=job.steps;
 const index=kind=>steps.findIndex(s=>s.run?.includes('/command.mjs '+kind+' ')),pre=index('parent-checks');assert(pre>index('app-install'));assert(pre>index('qa-install'));
 assert(index('test-inputs')>index('qa-install'));assert(index('test-inputs')<pre);
 for(const kind of['browser-install','build-root','build-hosted'])assert(pre<index(kind));assert(pre<steps.findIndex(s=>s.run?.includes('round-entry.mjs --run')));
 assert.equal(steps[pre].if,undefined);assert.equal(steps[pre]['continue-on-error'],undefined);assert.equal(steps[pre].run,'node .local/control/qa/presentation-layout-round-20261215/command.mjs parent-checks .local/app');
 assert.deepEqual(job.strategy.matrix.os,['ubuntu-22.04','windows-latest','macos-latest']);
 const upload=steps.find(s=>s.uses==='actions/upload-artifact@v4');assert(upload.with.path.includes('.local/control/.local/presentation-layout-parent/'));
});
