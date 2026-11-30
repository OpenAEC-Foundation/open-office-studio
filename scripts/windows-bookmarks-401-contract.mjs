import assert from 'node:assert/strict';
export const fixBlob = '8b1f64d2ae3c6f0ec6577b0c8f8c04ac2547af85';
export const reviewedFiles = ['scripts/windows-bookmarks-401-native.mjs', 'scripts/windows-bookmarks-401-case.mjs', 'scripts/windows-bookmarks-401-contract.mjs', 'scripts/windows-bookmarks-oracle-20261130.mjs', 'scripts/windows-saveas-budget-20261130.mjs', 'scripts/windows-388-zip-member-20261130.py', 'scripts/runtime-webview2-388-20261130.ps1', '.github/workflows/windows-bookmarks-401-native.yml'];
export function validateBookmarkManifest(m) {
  assert.equal(m.executeNative, true, 'No native execution before explicit package allocation');
  assert.equal(m.focusedCase, 'bookmarks401-20261130');
  for (const key of ['applicationCommit', 'applicationTree']) assert.match(m[key] ?? '', /^[a-f0-9]{40}$/);
  assert(!['55f303a170221ff518917cf0129149d9de842b42', '7d34e682694dd5c9f4afaf525abd1627863e9883', 'b696ab86bd1c128729a079b68c0082e6df3d36a5'].includes(m.applicationCommit), 'Unfixed old package cannot accept #401');
  assert.equal(m.bookmarkFixBlob, fixBlob);
  assert.match(m.version ?? '', /^2026\.\d{2}\.\d+$/);
  assert.equal(m.developmentBuild, true); assert.equal(m.requireSigned, false); assert.equal(m.expectedSignatureStatus, 'NotSigned');
  for (const key of ['archiveSha256', 'packageSha256', 'reportArchiveSha256', 'reportSha256']) assert.match(m[key] ?? '', /^[a-f0-9]{64}$/);
  for (const key of ['runId', 'producerRunAttempt', 'producerJobId', 'archiveBytes', 'artifactId', 'packageBytes', 'reportArtifactId', 'reportArchiveBytes']) assert(Number.isSafeInteger(m[key]) && m[key] > 0, key);
  assert(m.archiveBytes < 500 * 1024 * 1024 && m.reportArchiveBytes < 1024 * 1024);
  assert.equal(m.packageMember, `nsis/Open Office Studio_${m.version}_x64-setup.exe`);
  assert.equal(m.authorization?.maxInteractionMs, 600000);
  assert.equal(m.authorization?.cleanupBudgetMs, 60000);
  assert.equal(m.authorization?.jobMaxMinutes, 25);
  assert.equal(m.authorization?.automaticRetry, false);
  assert.equal(m.authorization?.saveAsAutofill, false);
  assert.match(m.authorization?.requestId ?? '', /^windows-bookmarks401-[a-z0-9-]+$/);
  assert.match(m.qaWitness?.approvedCodeCommit ?? '', /^[a-f0-9]{40}$/);
  assert.match(m.qaWitness?.independentReviewReceiptSha256 ?? '', /^[a-f0-9]{64}$/);
  for (const path of reviewedFiles) assert.match(m.qaWitness.sourceGitBlobSha256?.[path] ?? '', /^[a-f0-9]{64}$/, path);
  return m;
}
