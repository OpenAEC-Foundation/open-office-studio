import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {validateRequest as baseRequest,RUNTIME_FILES as SHARED,hash} from '../bookmarks401-production/contracts.mjs';
export {hash,verifyBundle,verifyOrigin,regularPath,validateSeparateLane,qualifySeparateReview} from '../bookmarks401-production/contracts.mjs';
export const FIXTURE_SHA='d9086d4aa437d814620135a6dffb06ff940a9dbf5c34a6589d537d9112c41f74';
export const RUNTIME_FILES=[...SHARED,...['contracts.mjs','runner.mjs','supervisor.mjs','cases.mjs','oracle.mjs'].map(n=>'qa/footnote-c2-production/'+n)];
export function validateRequest(r,now=Date.now()){
  assert.equal(r.schema,'footnote-c2-production-v1');assert.equal(r.scope,'writer-footnote-insert-only');assert.equal(r.fixtureSha256,FIXTURE_SHA);
  baseRequest({...r,schema:'bookmarks401-c2-production-v1'},now);
  assert(r.separatelyQualifiedBuild,'Only the already-qualified C2 output lane');
  for(const file of RUNTIME_FILES)assert.match(r.qaFileSha256?.[file]??'',/^[a-f0-9]{64}$/);
  return r;
}
export async function verifyQa(r){
  const root=new URL('../../',import.meta.url);
  for(const file of RUNTIME_FILES)assert.equal(hash(await fs.readFile(new URL(file,root))),r.qaFileSha256[file],`Exact reviewed consumer bytes: ${file}`);
}
