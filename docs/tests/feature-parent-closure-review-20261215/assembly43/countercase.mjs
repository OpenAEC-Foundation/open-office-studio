import { strict as assert } from 'node:assert';
import fsp from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';
import path from 'node:path';
import { fileURLToPath,pathToFileURL } from 'node:url';
import ts from 'typescript';
import { authorize,checkClock,APP_SOURCE,APP_TREE,PRIVATE_REF } from './authority.mjs';

const root=process.cwd(),parent='43a20428c72f5e7a4450425c77be63f014306f12';
const sha=b=>createHash('sha256').update(b).digest('hex');
const template=JSON.parse(readFileSync(new URL('./request.disabled.json',import.meta.url)));
const now=Date.parse('2026-12-15T10:00:00Z');
const request={...template,executionApproved:true,qaSource:parent,qaTree:execFileSync('git',['rev-parse',parent+'^{tree}'],{encoding:'utf8'}).trim(),nonce:'c'.repeat(32),manifestSha256:sha(execFileSync('git',['show',parent+':qa/feature-round-20261215/manifest.json'])),consumer447ReviewSha256:'926905f2c66e9ec43342629abe444653fdbf7094e13cdab3c8726b5385c5b21c',consumer448ReviewSha256:'c73dbdb519fdd808e95c5791e3074e88d599bd0943bb3e37434767ccc9547352',issuedAtUTC:'2026-12-15T09:59:59Z',startNotAfterUTC:'2026-12-15T10:04:59Z',stopAtUTC:'2026-12-15T11:00:00Z',inputStopAtUTC:'2026-12-15T10:50:00Z'};
const env={CI:'true',GITHUB_ACTIONS:'true',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'feature-private',GITHUB_RUN_ID:'123',GITHUB_ACTOR:'jungle-diff',GITHUB_TRIGGERING_ACTOR:'jungle-diff',GITHUB_REPOSITORY:'OpenAEC-Foundation/open-office-studio',RUNNER_OS:'Linux',GITHUB_REF:PRIVATE_REF,GITHUB_SHA:parent,GITHUB_WORKFLOW_SHA:parent,GITHUB_WORKFLOW_REF:`OpenAEC-Foundation/open-office-studio/.github/workflows/office-tab-focus.yml@${PRIVATE_REF}`,FEATURE_PURPOSE:'feature447448'};
const auth=r=>{const raw=Buffer.from(JSON.stringify(r));return authorize({raw,expectedHash:sha(raw),env,now});};
assert.equal(auth(request).request.consumer448ReviewSha256,request.consumer448ReviewSha256);


const actual=execFileSync('git',['show',parent+':qa/navigator447-20261215/consumer.mjs']);const actualSha=sha(actual);
assert.equal(actualSha,'307e51608670650fa4aae35882441aaeb1ceca9140303bb7c9221891ae33e262');
assert.equal(request.consumer447Sha256,'7a00ae5b4934807ba72251a264ffcb3b51c7f730ffc2af5f9c29f1169a6b20d3');
assert.throws(()=>auth({...request,consumer447Sha256:actualSha}));
assert.notEqual(actualSha,auth(request).request.consumer447Sha256);
console.log(JSON.stringify({status:'REPRODUCED_INCONSISTENT_CONSUMER447_MODULE_AUTHORITY',source:parent,approvedOldSha:request.consumer447Sha256,actualNewSha:actualSha,actualNewShaRejectedByAuthorize:true,oldShaAdmittedButDifferentFromCanonicalNewConsumer:true,hostOrBrowserStarted:0},null,2));
