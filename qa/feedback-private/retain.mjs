import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { gzipSync,gunzipSync } from 'node:zlib';
const base='55f303a170221ff518917cf0129149d9de842b42', app='fadfdf93365ac490720bf4ab3729fb30ae7e8f12', source='4e08f4d9e69e82a3439fab2c794b9d4200ef47ed';
const out='docs/tests/feedback397-private-20261130';await fs.mkdir(`${out}/retained`,{recursive:true});
const git=(...args)=>execFileSync('git',args),sha=b=>createHash('sha256').update(b).digest('hex');
assert.equal(git('diff','--name-only',app,source).toString().trim(),'src/feedback/service.test.ts');
const files=git('diff','--name-only',base,source,'--','src/feedback','src/Titelbalk.tsx','src/i18n/locales/*/feedback.json','src-tauri/tauri.conf.json','apps/database-studio/src/main.tsx','apps/database-studio/src-tauri/tauri.conf.json').toString().trim().split('\n');
assert.equal(files.length,17);
const bindings=[];for(const path of files){const b=git('show',`${source}:${path}`),local=await fs.readFile(path);const equalAfterCRLFNormalization=b.toString('utf8').replace(/\r\n/g,'\n')===local.toString('utf8').replace(/\r\n/g,'\n');assert(equalAfterCRLFNormalization,path);bindings.push({path,gitSha256:sha(b),localSha256:sha(local),byteEqual:b.equals(local),equalAfterCRLFNormalization});}
for(const path of ['src-tauri/tauri.conf.json','apps/database-studio/src-tauri/tauri.conf.json','scripts/studio-config.mjs'])assert.equal(sha(git('show',`2d191934:${path}`)),sha(git('show',`${source}:${path}`)));
const retained=[];
async function keep(from,name,zip=false){const raw=await fs.readFile(from),b=zip?gzipSync(raw):raw;await fs.writeFile(`${out}/retained/${name}`,b);const actual=await fs.readFile(`${out}/retained/${name}`);assert(actual.equals(b));if(zip)assert(gunzipSync(actual).equals(raw));retained.push({name,bytes:b.length,sha256:sha(b),...(zip?{originalBytes:raw.length,originalSha256:sha(raw)}:{})});}
let passed=0,mockRequests=0;const runs=[];
for(const key of ['office','writer','spreadsheet','presentation','email','notition','database'])for(const lang of key==='office'?['en','nl']:['en']){
 const from=`.local/feedback-private-${key}-${lang}`,r=JSON.parse(await fs.readFile(`${from}/report.json`));
 assert.equal(r.source,source);assert.equal(r.passed,true);assert.equal(r.cleanup,true);assert.equal(r.errors.length,0);assert.equal(r.unexpectedExternal.length,0);
 assert.equal(r.harnessSha256,sha(await fs.readFile('qa/feedback-private/browser.mjs')));
 for(const request of r.requests){assert.equal(request.url,'https://open-feedback-studio.pages.dev/api/private-feedback');assert.equal(request.method,'POST');assert.deepEqual(Object.keys(request.body).sort(),['app','appVersion','category','message','website']);}
 passed+=r.cases.length;mockRequests+=r.requests.length;runs.push({key,language:lang,passed:true,cases:r.cases.length,interceptedRequests:r.requests.length,preflight:r.preflight});
 await keep(`${from}/report.json`,`${key}-${lang}.json.gz`,true);
}
assert.equal(passed,23);
const initial=JSON.parse(await fs.readFile('.local/feedback-private-initial-failure.json'));
assert.equal(initial.source,app);assert.equal(initial.passed,false);assert.equal(initial.cases.length,0);assert.equal(initial.requests.length,0);assert.equal(initial.harnessSha256,sha(await fs.readFile('.local/feedback-private-initial-browser.mjs')));
await keep('.local/feedback-private-initial-failure.json','initial-load-fail.json.gz',true);await keep('.local/feedback-private-initial-browser.mjs','initial-executed-browser.mjs');
for(const name of ['private-light.png','private-forge.png','private-received.png'])await keep(`.local/feedback-private-office-en/${name}`,name);
await keep('.local/feedback-private-database-en/private-database.png','private-database.png');await keep('.local/feedback-private-office-nl/private-dutch-800x600.png','private-dutch-800x600.png');
const unit=JSON.parse(await fs.readFile('.local/feedback-private-unit-canonical.json'));assert.equal(unit.numPassedTests,24);assert.equal(unit.numFailedTests,0);assert.equal(unit.success,true);
await keep('.local/feedback-private-unit-canonical.json','canonical-unit.json.gz',true);await keep('.local/feedback-private-unit-canonical.log','canonical-unit.log');await keep('.local/feedback-private-i18n.log','i18n.log');
const helpers={};for(const path of ['qa/feedback-private/browser.mjs','qa/feedback-private/run-shells.mjs','src/feedback/service.test.ts'])helpers[path]=sha(await fs.readFile(path));
const upstream=[];for(const [path,blob] of [['functions/api/private-feedback.ts','721f31aef425edfded0a4c79a46b6c4582f69baf'],['functions/api/feedback.ts','473f4dc6d5c7dd84931d0f14d11a28d8eaaa17e1'],['src/api.ts','9cb90e1d05a64a4e43a7620ee9db8816050b06f4'],['src/components/FeedbackRow.tsx','de89a312597fe121dc98e708dc40355d08f92d37'],['src/types.ts','764b77ee35fe2d16ec946ec2c9685f1335d47620']])upstream.push({path,blob,sha256:sha(await fs.readFile(`.local/feedback-studio/${path}`))});
const proof={issue:397,status:'PRIVATE_CLIENT_IMPLEMENTED_FOCUSED_CHECKS_PASS_NATIVE_AND_LIVE_DELIVERY_OPEN',base,applicationCommit:app,canonicalSourceAndTestsCommit:source,tree:git('rev-parse',`${source}^{tree}`).toString().trim(),canonicalApplicationBytesIdenticalAcrossTestFollowup:true,executionBinding:'Executed Windows source files compared with canonical Git below. Only explicitly recorded CRLF-to-LF normalization is permitted; raw local and Git hashes retained. No packaged/native byte-identity claim.',bindings,helpers,
 unit:{passed:24,failed:0,canonicalTestSha256:helpers['src/feedback/service.test.ts']},typecheck:{source,command:'node node_modules/typescript/bin/tsc --noEmit',exitCode:0,result:'PASS; compiler completed after canonical source/test commit'},translations:{locales:9,keys:23,result:'PASS; raw log and canonical locale byte equality retained',preexistingWarnings:23},
 browser:{passedSubcases:passed,interceptedPrivateMockRequests:mockRequests,liveFeedbackRequests:0,runs,initialFailurePreserved:true,privatePersistenceClaimed:false},
 contract:{repository:'OpenAEC-Foundation/open-feedback-studio',commit:'d1f7b889cc2ad14f6912f0908ac58cadad2621e6',files:upstream,privateRoute:'handlePost(request,env,true); image rejection; no automatic GitHub creation',dashboard:'Authenticated status/new-issue action only; no verified append/link-existing API. Manual triage workflow documented, no backend edits or writes'},
 inheritedConfigChecks:{reusedFrom:'2d191934 product/0f55684b proof',configsAndGeneratorByteEqual:true,sourceOnly:true,nativeAcceptance:false},retained,
 limits:['No real feedback POST or dashboard/admin action','Native Windows/Linux/macOS and actual hosted /office/ sandbox NOT RUN','No build/packaged identity or release acceptance','Live deployment anti-bot policy and private storage NOT RUN','Only English/Dutch actual browser UI; nine locale structures checked','409 proves deduplication/receipt only, not fresh private persistence','Old public prototype remains historical and is not private-route acceptance'],
 cleanup:'All own headless browser/context/Vite close promises completed, own Node sessions exited; no native app/host/CI/CUA/recording started and no shared process touched'};
await fs.writeFile(`${out}/proof.json`,JSON.stringify(proof,null,2)+'\n');console.log(JSON.stringify({source,passed,unit:24,retained:retained.length,proofSha256:sha(await fs.readFile(`${out}/proof.json`))}));
