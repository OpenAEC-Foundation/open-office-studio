import assert from "node:assert/strict";
import { loadPlan } from "./plan.mjs";
import { checkClock } from "./authority.mjs";
const [phase, minimum] = process.argv.slice(2);
assert.equal(process.argv.length, 4);
const p = loadPlan(process.env, Date.now(), phase);
checkClock(p, { phase, minimumMs: Number(minimum) });
console.log(JSON.stringify({ phase, checkedAtUTC: new Date().toISOString(), firstStepAtMs: p.firstStepAtMs, workEndMs: p.workEndMs, cleanupEndMs: p.cleanupEndMs, uploadEndMs: p.uploadEndMs }));
