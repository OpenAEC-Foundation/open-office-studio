import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SOURCE,TREE,OUT,QA_ROOT,SOURCE_INPUTS,validateReceipt,qualifyRootHtml } from './db-contract.mjs';
// Synthetic receipt guards only: no app, frontend producer or browser is run.
const expected={allocationStartEpochMs:1000,deadlineEpochMs:901000,qaCommit:'a'.repeat(40),qaFileSha256:{[QA_ROOT+'producer.mjs']:'b'.repeat(64),[QA_ROOT+'db-contract.mjs']:'c'.repeat(64)},sourceInputSha256:Object.fromEntries(SOURCE_INPUTS.map(p=>[p,'d'.repeat(64)]))};
const good={allocationStartEpochMs:1000,deadlineEpochMs:901000,schemaVersion:2,kind:'DATABASE_ROOT_PRODUCTION_FRONTEND',source:SOURCE,tree:TREE,version:'2026.48.2',route:'/',base:'/',outDir:OUT,entryConfig:'apps/database-studio/vite.config.ts',producer:{qaCommit:expected.qaCommit,entryPath:QA_ROOT+'producer.mjs',executedEntrySha256:expected.qaFileSha256[QA_ROOT+'producer.mjs'],executedModuleSha256:expected.qaFileSha256[QA_ROOT+'db-contract.mjs']},sourceInputs:Object.fromEntries(SOURCE_INPUTS.map(p=>[p,{canonicalSha256:expected.sourceInputSha256[p]}])),lockSha256:expected.sourceInputSha256['pnpm-lock.yaml'],steps:['database-license-prestep','typescript-noemit','database-vite-default-root','unmodified-database-checker'].map(name=>({name,status:0})),passed:true,sourceUnchangedAtFinish:true,files:{'index.html':'e'.repeat(64),'assets/app.js':'f'.repeat(64)}};
test('accepts isolated Database root receipt and bound root absolute assets',()=>{validateReceipt(good,expected);qualifyRootHtml('<title>Open Database Studio</title><script src="/assets/app.js"></script>',good.files);});
for(const route of ['/office/','/database/'])test('rejects borrowed or invented prefix '+route,()=>assert.throws(()=>validateReceipt({...good,route},expected)));
test('rejects stale application point',()=>assert.throws(()=>validateReceipt({...good,source:'0'.repeat(40)},expected)));
test('rejects unexecuted borrowed C writer builder hash',()=>assert.throws(()=>validateReceipt({...good,producer:{...good.producer,executedEntrySha256:'0'.repeat(64)}},expected)));
test('rejects wrong entry and absent C checker success',()=>{assert.throws(()=>validateReceipt({...good,entryConfig:'vite.config.ts'},expected));assert.throws(()=>validateReceipt({...good,steps:good.steps.slice(0,3)},expected));});
test('rejects changed source/checker/lock binding',()=>assert.throws(()=>validateReceipt({...good,sourceInputs:{...good.sourceInputs,'scripts/controleer-database-bundel.mjs':{canonicalSha256:'0'.repeat(64)}}},expected)));
test('rejects unknown or external HTML assets',()=>{assert.throws(()=>qualifyRootHtml('<title>Open Database Studio</title><script src="/assets/missing.js"></script>',good.files));assert.throws(()=>qualifyRootHtml('<title>Open Database Studio</title><script src="https://example.org/app.js"></script>',good.files));});
test('rejects dev HTML and unchanged-source failure',()=>{assert.throws(()=>qualifyRootHtml('<title>Open Database Studio</title><script src="/src/main.tsx"></script>',good.files));assert.throws(()=>validateReceipt({...good,sourceUnchangedAtFinish:false},expected));});

test('rejects per-phase deadline drift in actual producer receipt',()=>assert.throws(()=>validateReceipt({...good,deadlineEpochMs:901001},expected)));
test('corrected actual feedback context expression uses product middle dot',async()=>{
  const fs=await import('node:fs/promises');const source=await fs.readFile(new URL('./run-database.mjs',import.meta.url),'utf8');
  assert(!/[\u00c2\u00c3\u201a]/u.test(source),'No inherited UTF-8/cp1252 mojibake');
  assert.equal((source.match(/\\u00b7/g)??[]).length,4);
  const expression=source.match(/assert.equal\(contextText,([^;]+)\);/);
  assert(expression,'Exercise actual UI-context expectation expression');
  const actual=new Function('products','pkg','request','os','return '+expression[1])({database:'Open Database Studio'},{key:'database'},{version:'2026.48.2'},'Windows');
  assert.equal(actual,'Open Database Studio \u00b7 2026.48.2 \u00b7 Windows \u00b7 browser');
});
