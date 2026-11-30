import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixBlob, reviewedFiles, validateBookmarkManifest } from './windows-bookmarks-401-contract.mjs';
const valid = () => ({ executeNative:true,focusedCase:'bookmarks401-20261130',applicationCommit:'a'.repeat(40),applicationTree:'b'.repeat(40),bookmarkFixBlob:fixBlob,version:'2026.48.2',developmentBuild:true,requireSigned:false,expectedSignatureStatus:'NotSigned',archiveSha256:'c'.repeat(64),packageSha256:'d'.repeat(64),reportArchiveSha256:'e'.repeat(64),reportSha256:'f'.repeat(64),runId:1,producerRunAttempt:1,producerJobId:2,archiveBytes:3,artifactId:4,packageBytes:5,reportArtifactId:6,reportArchiveBytes:7,packageMember:'nsis/Open Office Studio_2026.48.2_x64-setup.exe',authorization:{maxInteractionMs:600000,cleanupBudgetMs:60000,jobMaxMinutes:25,automaticRetry:false,saveAsAutofill:false,requestId:'windows-bookmarks401-test'},qaWitness:{approvedCodeCommit:'1'.repeat(40),independentReviewReceiptSha256:'2'.repeat(64),sourceGitBlobSha256:Object.fromEntries(reviewedFiles.map(p=>[p,'3'.repeat(64)]))} });
test('complete approved contract is accepted',()=>assert.equal(validateBookmarkManifest(valid()).focusedCase,'bookmarks401-20261130'));
for (const [name, mutate] of [
  ['disabled execution', m=>{m.executeNative=false;}],
  ['old unfixed C1', m=>{m.applicationCommit='7d34e682694dd5c9f4afaf525abd1627863e9883';}],
  ['wrong fix source blob', m=>{m.bookmarkFixBlob='0'.repeat(40);}],
  ['missing full archive binding', m=>{m.archiveSha256=null;}],
  ['another archive member', m=>{m.packageMember='../old.exe';}],
  ['expanded interaction budget', m=>{m.authorization.maxInteractionMs=600001;}],
  ['automatic Save As fallback', m=>{m.authorization.saveAsAutofill=true;}],
  ['unreviewed code', m=>{m.qaWitness.independentReviewReceiptSha256=null;}],
  ['unbound XML oracle', m=>{delete m.qaWitness.sourceGitBlobSha256['scripts/windows-bookmarks-oracle-20261130.mjs'];}],
]) test(`reject ${name}`,()=>{const m=valid();mutate(m);assert.throws(()=>validateBookmarkManifest(m));});
