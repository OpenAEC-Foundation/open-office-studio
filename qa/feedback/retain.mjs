// Retain original local evidence, verify bytes and the minimal CSP/config change.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { gzipSync, gunzipSync } from 'node:zlib';
import { studioConfig } from '../../scripts/studio-config.mjs';
const base = '55f303a170221ff518917cf0129149d9de842b42';
const source = '2d191934376b9a61500e4895dcf377a97b5529ce';
const git = (...args) => execFileSync('git', args);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const out = 'docs/tests/feedback397-20261130'; await fs.mkdir(`${out}/retained`, { recursive: true });
for (const path of ['src-tauri/tauri.conf.json', 'apps/database-studio/src-tauri/tauri.conf.json']) {
  const old = JSON.parse(git('show', `${base}:${path}`)); const now = JSON.parse(git('show', `${source}:${path}`));
  assert.equal(now.app.security.csp, old.app.security.csp.replace('http://ipc.localhost;', 'http://ipc.localhost https://open-feedback-studio.pages.dev;'));
  now.app.security.csp = old.app.security.csp; assert.deepEqual(now, old);
}
let inheritedConfigs = 0;
for (const key of ['writer', 'spreadsheet', 'presentation', 'email', 'notition']) for (const platform of ['win32', 'linux', 'darwin']) {
  const config = await studioConfig(key, platform); assert.equal(config.app.security, undefined); inheritedConfigs++;
}
const retained = [];
async function keep(from, name, compress = false) {
  const original = await fs.readFile(from); const stored = compress ? gzipSync(original) : original;
  await fs.writeFile(`${out}/retained/${name}`, stored);
  const reread = await fs.readFile(`${out}/retained/${name}`); assert.equal(sha(stored), sha(reread));
  if (compress) assert.equal(sha(gunzipSync(reread)), sha(original));
  retained.push({ name, bytes: stored.length, sha256: sha(stored), ...(compress ? { originalBytes: original.length, originalSha256: sha(original) } : {}) });
}
const rawRuns = [
  ['feedback-browser', 'office-and-initial-writer-load-fail'],
  ['feedback-browser-writer', 'writer-pass'],
  ['feedback-browser-remaining', 'spreadsheet-and-presentation-load-fail'],
  ['feedback-browser-presentation', 'presentation-pass'], ['feedback-browser-email', 'email-pass'],
  ['feedback-browser-notition', 'notition-pass'], ['feedback-browser-database', 'database-pass'],
  ['feedback-edges', 'dutch-form-edges-pass'],
];
let passedSubcases = 0;
const results = [];
for (const [folder, name] of rawRuns) {
  const report = JSON.parse(await fs.readFile(`.local/${folder}/report.json`, 'utf8'));
  assert.equal(report.source, source); assert.equal(report.errors.length, 0); assert.equal(report.cleanup, true);
  if (report.harnessSha256) assert.equal(report.harnessSha256, sha(await fs.readFile('qa/feedback/browser.mjs')));
  passedSubcases += report.cases.length;
  results.push({ name, passed: report.passed, cases: report.cases.length, failure: report.failure ?? null });
  await keep(`.local/${folder}/report.json`, `${name}.json.gz`, true);
}
await keep('.local/feedback-browser/browser-executed.mjs', 'initial-executed-browser.mjs');
for (const name of ['office-light.png', 'office-dark.png', 'office-received.png']) await keep(`.local/feedback-browser/${name}`, name);
await keep('.local/feedback-browser-database/database-light.png', 'database-light.png');
await keep('.local/feedback-edges/dutch-800x600.png', 'dutch-800x600.png');
const unit = JSON.parse(await fs.readFile('.local/feedback-unit-final.json', 'utf8'));
assert.equal(unit.numPassedTests, 18); assert.equal(unit.numFailedTests, 0); assert.equal(unit.success, true);
await keep('.local/feedback-unit-final.json', 'unit.json.gz', true);
await keep('.local/feedback-unit-final.log', 'unit.log');
await keep('.local/feedback-i18n.log', 'i18n.log');
const helpers = {};
for (const path of ['qa/feedback/browser.mjs', 'qa/feedback/form-edge-browser.mjs', 'qa/feedback/vitest.config.ts', 'src/feedback/service.test.ts']) helpers[path] = sha(await fs.readFile(path));
const proof = {
  issue: 397, base, source, tree: git('rev-parse', `${source}^{tree}`).toString().trim(), version: '2026.48.2',
  status: 'IMPLEMENTED_AND_FOCUSED_BROWSER_TESTED_PENDING_REVIEW_AND_INTEGRATION',
  serviceTests: { passed: 18, interceptedOnly: true }, browser: { passedSubcases, results, liveFeedbackSent: false, imagesVisuallyViewed: 5 },
  typecheck: { command: 'node node_modules/typescript/bin/tsc --noEmit', result: 'PASS', source, exitCode: 0, observation: 'Completed with no stdout/stderr; no app build' },
  translations: { command: 'node scripts/controleer-i18n.mjs --ns feedback', result: 'PASS', locales: 9, keys: 29, preexistingPreparedLocaleWarnings: 23 },
  csp: { minimalExactOriginDeltaOnly: true, standalonePlatformConfigsInheritBase: inheritedConfigs, nativeRuntimeChecked: false },
  mapping: { app: 'open-office-studio', repository: 'OpenAEC-Foundation/open-office-studio', installerCatalogBlob: '4b58be99590eda6867cddcb7d14d42dcf2c36cc8', liveAdminAppReposRow: 'NOT VERIFIED; admin-only; no credentials or test POST used' },
  helpers, retained,
  limitations: ['Windows-hosted headless Chromium actual Vite shells only; no release build/native Windows/Linux/macOS test', 'Actual hosted /office/ distribution and native external-link opening not exercised', 'Server deployment app_repos row, anti-bot policy and actual delivery were not tested; no live feedback submitted', 'Browser exercises English/Dutch; all nine locale files structurally checked, other locale runtimes not exercised', 'Two original multi-Vite-process load failures remain failures; passed subcases retained. Subsequent targeted shell probes used isolated Node/Vite processes; no underlying Vite timeout cause claimed'],
  cleanup: 'All browser/context/Vite close promises completed and own Node test processes exited. No CI, native host, Computer Use or recording session started; dependency junction retained, shared processes untouched',
};
await fs.writeFile(`${out}/proof.json`, JSON.stringify(proof, null, 2) + '\n');
console.log(JSON.stringify({ source, passedSubcases, retained: retained.length, inheritedConfigs, proofSha256: sha(await fs.readFile(`${out}/proof.json`)) }));
