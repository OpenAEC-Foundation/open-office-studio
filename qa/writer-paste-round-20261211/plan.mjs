import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { verifyPersistedPlan } from "./authority.mjs";
export function loadPlan(env = process.env, now = Date.now(), phase = "work") {
  assert(env.WRITER_ALLOCATION_FILE);
  const p = JSON.parse(readFileSync(env.WRITER_ALLOCATION_FILE));
  return verifyPersistedPlan(p, { raw: Buffer.from(env.WRITER_REQUEST_BASE64 ?? "", "base64"),
    expectedHash: env.WRITER_REQUEST_SHA256, env, now, phase });
}
