import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';

const repo = 'OpenAEC-Foundation/open-office-studio';
const ref = 'refs/heads/codex/qa-perf74-20261218';
export function authorize(e, now = Date.now()) {
  const raw = Buffer.from(e.PERF_REQUEST, 'base64');
  assert(raw.length <= 4096 && raw.toString('base64') === e.PERF_REQUEST);
  assert.equal(createHash('sha256').update(raw).digest('hex'), e.PERF_HASH);
  const r = JSON.parse(raw);
  assert.equal(r.schema, 'perf74-20261218-v1');
  assert.equal(r.purpose, 'perf74');
  assert.equal(r.executionApproved, true);
  for (const key of ['main', 'native', 'publication']) assert.equal(r[key], false);
  assert.equal(r.appSource, '5ceb85f2fd47604a039a185e25b055bbbde6c130');
  assert.equal(r.appTree, '16fcefa341cc114e857bb61e312410190cf200dc');
  assert.equal(r.qaRef, ref);
  for (const [field, n] of [['qaSource',40],['qaTree',40],['reviewSha256',64],['nonce',32]]) {
    const s = r[field];
    assert(typeof s === 'string' && s.length === n && /^[a-f0-9]+$/.test(s) && !/^0+$/.test(s));
  }
  for (const [key, value] of Object.entries({
    CI: 'true', GITHUB_ACTIONS: 'true', GITHUB_RUN_ATTEMPT: '1', GITHUB_EVENT_NAME: 'workflow_dispatch',
    GITHUB_JOB: 'perf74', GITHUB_REPOSITORY: repo, RUNNER_OS: 'Linux', PERF_PURPOSE: 'perf74',
    GITHUB_REF: ref, GITHUB_SHA: r.qaSource, GITHUB_WORKFLOW_SHA: r.qaSource,
    GITHUB_WORKFLOW_REF: repo + '/.github/workflows/rekenbladmatrix.yml@' + ref,
    GITHUB_ACTOR: 'jungle-diff', GITHUB_TRIGGERING_ACTOR: 'jungle-diff',
  })) assert.equal(e[key], value, key);
  assert(/^[1-9][0-9]*$/.test(e.GITHUB_RUN_ID));
  const issued = Date.parse(r.issuedAtUTC);
  for (const [key, minutes] of [['issuedAtUTC',0], ['startNotAfterUTC',5], ['inputStopAtUTC',29], ['stopAtUTC',35]]) {
    assert.equal(r[key], new Date(issued + minutes * 60000).toISOString().replace('.000Z','Z'));
    assert(/^2026-12-18T\d\d:\d\d:\d\dZ$/.test(r[key]));
  }
  assert(issued <= now && now <= Date.parse(r.startNotAfterUTC));
  const workEnd = Date.parse(r.inputStopAtUTC);
  assert(workEnd <= Date.parse('2026-12-18T14:10:00Z'));
  return {request:r, sha256:e.PERF_HASH, run:e.GITHUB_RUN_ID, firstStep:now,
    workEnd, cleanupEnd:workEnd + 180000, stop:Date.parse(r.stopAtUTC)};
}

if (process.env.PERF_FIRST === '1') {
  writeFileSync('evidence/clock.json', JSON.stringify(authorize(process.env), null, 2), {flag:'wx'});
}
