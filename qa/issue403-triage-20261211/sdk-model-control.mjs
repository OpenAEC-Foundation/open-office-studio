/** Read-only source/fixture intake. Explicit SDK model controls; no browser/native acceptance. */
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {join,resolve} from 'node:path';
const sdk=resolve(process.argv[2]??'');assert(process.argv[2],'Explicit already-present SDK directory required; no install/download');
const dep=createRequire(join(sdk,'package.json'));
const {unzipSync}=dep('fflate');
const {DOMParser}=dep('@xmldom/xmldom');
const sha=b=>createHash('sha256').update(b).digest('hex');
const hashes={'dist/chunk-DDNX2Z7E.js':'bc579100b9fc5daa7e05ad348c29ef83026f80bc1caef0400088f400a4902b37','dist/generated/pptx_wasm_bg.wasm':'3a4be9329de1bca77437137ce6417c7910e35c1c7c0e78571bb81f9fe16e5563'};
for(const[p,h]of Object.entries(hashes))assert.equal(sha(readFileSync(join(sdk,p))),h);
assert.equal(JSON.parse(readFileSync(join(sdk,'package.json'))).version,'0.5.1');
const sourcePath='tests/fixtures/presentatie-403.pptx',source=readFileSync(sourcePath);assert.equal(sha(source),'d3177101ccf40e13a9a6ecbd8a3bf1a1b9e059b9fd4481d444e748933f435723');
const nsP='http://schemas.openxmlformats.org/presentationml/2006/main',nsA='http://schemas.openxmlformats.org/drawingml/2006/main';
function title(b){const parts=unzipSync(b);const doc=new DOMParser({onError:level=>{throw Error('XML '+level)}}).parseFromString(Buffer.from(parts['ppt/slides/slide1.xml']).toString(),'application/xml');const shapes=[...doc.getElementsByTagNameNS(nsP,'sp')];assert.equal(shapes.length,2);const target=shapes.filter(s=>{const n=s.getElementsByTagNameNS(nsP,'cNvPr')[0];return n?.getAttribute('id')==='2'&&n.getAttribute('name')==='Title 1'});assert.equal(target.length,1);return [...target[0].getElementsByTagNameNS(nsA,'t')].map(n=>n.textContent).join('');}
const pptx=await import(pathToFileURL(join(sdk,'dist/index.js')).href);await pptx.initWasm(readFileSync(join(sdk,'dist/generated/pptx_wasm_bg.wasm')));
const results=[];const out=resolve('.local/issue403-triage/sdk-model');mkdirSync(out,{recursive:true});
for(const history of [false,true]){const arm=history?'history':'ordinary',d=pptx.openPresentation(source);const row={arm,checkpoints:[],native:false,GUI:false,modelMutationExplicit:true};let saved;
 try{const snap=d.snapshot();assert.equal(snap.slides.length,1);const shape=snap.slides[0].shapes.find(s=>s.sourceId===2&&s.name==='Title 1');assert(shape);const story=shape.textStories[0];assert.equal(story.paragraphs.flatMap(p=>p.runs).map(r=>r.text).join(''),'Een mooi woord');
  const checkpoint=(label,text)=>{const b=d.save();assert.equal(title(b),text);writeFileSync(join(out,arm+'-'+label+'.pptx'),b);row.checkpoints.push({label,bytes:b.byteLength,sha256:sha(b),title:text});saved=b;return b};
  const before=checkpoint('before','Een mooi woord');d.deleteText(story.id,9,14);const deleted=checkpoint('deleted','Een mooi ');const a=unzipSync(before),b=unzipSync(deleted);assert.deepEqual(Object.keys(a).sort(),Object.keys(b).sort());assert.deepEqual(Object.keys(a).filter(n=>!Buffer.from(a[n]).equals(Buffer.from(b[n]))),['ppt/slides/slide1.xml']);
  if(history){d.undo();const undo=checkpoint('undo','Een mooi woord');assert(Buffer.from(undo).equals(Buffer.from(before)));d.redo();const redo=checkpoint('redo','Een mooi ');assert(Buffer.from(redo).equals(Buffer.from(deleted)));}
  const fresh=pptx.openPresentation(saved);try{const s=fresh.snapshot().slides[0].shapes.find(s=>s.sourceId===2);assert.equal(s.textStories[0].paragraphs.flatMap(p=>p.runs).map(r=>r.text).join(''),'Een mooi ');}finally{fresh.dispose();}row.freshHandleReopen=true;row.freshProcessReopen=false;
 }finally{d.dispose();}results.push(row);
}
assert(readFileSync(sourcePath).equals(source));
const result={status:'PASS_BOUNDED_SDK_MODEL_CONTROL_NOT_NATIVE_REPRODUCTION',sdkVersion:'0.5.1',wasmVersionReported:pptx.wasmVersion(),sdkDirectory:sdk,sdkHashes:hashes,sourceSha256:sha(source),results,limits:['Public SDK model mutation on a fixture is an offline control, not real keyboard input, renderer/font/browser/IPC/native or fresh-process acceptance.','No full-package tarball/installed-app identity asserted; explicit existing core and WASM bytes are pinned.','No intermittent trap reproduced or cause/fix established. No retries/host/download/build.']};writeFileSync(join(out,'result.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
