/** The same absolute own-child clock covers dependency install, contracts and native execution. */
import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import {superviseOwnCommand} from './own-command.mjs';
assert.equal(process.platform,'win32');assert.equal(process.env.GITHUB_ACTIONS,'true');assert.equal(process.env.RUNNER_ENVIRONMENT,'github-hosted');assert.equal(process.env.GITHUB_REPOSITORY,'OpenAEC-Foundation/open-office-studio');assert.equal(process.env.GITHUB_RUN_ATTEMPT,'1');assert.equal(process.env.CONFIRM435,'RUN435');
const end=Date.parse(process.env.DEADLINE_UTC);assert(end>Date.now()+5*60000&&end<=Date.parse('2026-12-11T14:05:00Z'));assert(end-Date.now()<=35*60000);
const out=path.resolve('.local/writer435-native-windows');assert(!fs.existsSync(out));fs.mkdirSync(out,{recursive:true});
const r=await superviseOwnCommand({command:'pwsh',args:['-NoProfile','-File',path.resolve('qa/writer435-native-windows/stages.ps1')],cwd:process.cwd(),env:process.env,deadlineEpochMs:end-5*60000,cleanupReserveMs:15000,receiptPath:path.join(out,'outer-supervisor.json'),metadata:{scope:'pnpm + public contracts + native in one absolute clock',qa:process.env.QA_COMMIT}});
assert.equal(r.status,'PASS');assert.equal(r.ownedRootExitObserved,true);assert.equal(r.cleanupUnconfirmed,undefined);
