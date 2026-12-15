import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
const source='63c48e01f81bc0dcebe4f7487f26d8eb5fee57f0';
const file='vendor/rekenbladengine/xlsx_wasm_bg.wasm';
let failure;
try { execFileSync('git',['show',`${source}:${file}`],{timeout:5000}); } catch(e) { failure={code:e.code,errno:e.errno,status:e.status,signal:e.signal}; }
assert.equal(failure.code,'ENOBUFS');
const bytes=execFileSync('git',['show',`${source}:${file}`],{timeout:5000,maxBuffer:16*1024*1024});
const digest=createHash('sha256').update(bytes).digest('hex');
const pins=JSON.parse(readFileSync('qa/spreadsheet448-20261215/source-pins.json'));
assert.equal(digest,pins.product[file]); assert.equal(bytes.length,7797977);
console.log(JSON.stringify({source,file,defaultCallActualFailure:failure,boundedPositiveBytes:bytes.length,boundedPositiveSHA256:digest,defaultBufferBytes:1024*1024,positiveMaxBufferBytes:16*1024*1024,OfficeWasmOrBrowserExecuted:false},null,2));
