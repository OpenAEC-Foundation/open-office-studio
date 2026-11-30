/** Independent in-memory engine reproduction; this does not drive native UI. */
import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {createYrsSession,saveYrsDocx} from '@betteroffice/docx/yrs';
import {unzipSync,zipSync,strFromU8,strToU8} from 'fflate';
import {readBookmarkOracle,markerInsertion} from './windows-bookmarks-oracle-20261130.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
export async function diagnoseBookmarkCoordinates(output) {
  const fixture=await readFile('docs/tests/windows-bookmarks-diagnosis-20261130/source.docx');
  assert.equal(sha(fixture),'b738970e9a07f801dfac273640a01e6d01840f8a69f65dfdf5a64baec226272d');
  const kernels={};
  for(const [module,method,file] of [['wasm-edit.mjs','preloadEditWasm','docx_edit_bg.wasm'],['wasm-layout.mjs','preloadLayoutWasm','docx_layout_bg.wasm']]){
    const raw=await readFile('vendor/tekstengine/'+file);kernels[file]=sha(raw);
    const m=await import(pathToFileURL(resolve('node_modules/@betteroffice/docx/dist/'+module)).href);await m[method](raw);
  }
  const beforeParts=unzipSync(fixture),beforeTable={...beforeParts};
  const xml=strFromU8(beforeParts['word/document.xml']);
  const pattern=/(<w:body>)(<w:tbl>[\s\S]*?<\/w:tbl>)(<w:p>[\s\S]*?<\/w:p>)/;
  assert(pattern.test(xml));
  beforeTable['word/document.xml']=strToU8(xml.replace(pattern,'$1$3$2'));
  const reordered=zipSync(beforeTable);
  for(const name of Object.keys(beforeParts))if(name!=='word/document.xml')assert.equal(sha(beforeTable[name]),sha(beforeParts[name]));
  const results=[];
  if(output)await mkdir(output,{recursive:false});
  for(const [name,bytes,story,adjustment] of [
    ['body-after-table-raw5',fixture,'body',0],
    ['body-after-table-raw6',fixture,'body',1],
    ['table-cell-raw5',fixture,'body:t0:r0c0',0],
    ['body-before-table-raw5',reordered,'body',0],
  ]){
    const s=await createYrsSession();
    try{
      s.openDocx(bytes,true);const before=readBookmarkOracle(bytes),p=s.paragraphs(story)[0];
      const mark=p.properties.bookmarks.find(m=>m.kind==='start'&&m.name===(story==='body'?'BodyTarget':'CellTarget'));
      assert.equal(mark.offset,5);
      const nativeOffset=mark.offset+adjustment;
      const segments=s.storySegments(story).map(x=>({kind:x.kind,embedKind:x.embedKind,text:x.text,paraId:x.paraId}));
      const span=s.paragraphSpans(story).find(x=>x.paraId===p.paraId);
      const at={story,paraId:p.paraId,offset:nativeOffset};
      s.setSelection(at);
      const selection=s.selection();
      // Engine operation only: same raw coordinate supplied by the app's adapter.
      s.insertText(at,'BODY_');
      const saved=(await saveYrsDocx(s)).bytes,after=readBookmarkOracle(saved);
      const insertion=markerInsertion(before,after,story==='body'?'body':'cell','BODY_');
      const r={name,inputSha256:sha(bytes),story,metadataOffset:mark.offset,rawOffset:nativeOffset,paragraphSpan:span,visibleTextLength:p.text.length,segments,selection,insertion,actualBody:after.body,actualFirstCell:after.cells[0],savedSha256:sha(saved)};
      results.push(r);if(output)await writeFile(join(output,name+'.docx'),saved,{flag:'wx'});
    }finally{s.destroy();}
  }
  assert.equal(results[0].actualBody,'BODYBODY_ target tail');
  assert.deepEqual(results.map(r=>r.insertion.actualOffset),[4,5,5,5]);
  assert.equal(results[1].actualBody,'BODY BODY_target tail');
  assert.equal(results[2].actualFirstCell,'CELL BODY_target tail');
  assert.equal(results[3].actualBody,'BODY BODY_target tail');
  const audit={kind:'Independent Node engine/API reproduction, not native input',fixtureSha256:sha(fixture),sdk:'@betteroffice/docx 0.5.1',kernels,results,scope:'No adapter/product patch; raw6 is a diagnostic counterexample only, not a proposed general offset+1 fix'};
  if(output)await writeFile(join(output,'audit.json'),JSON.stringify(audit,null,2)+'\n',{flag:'wx'});
  return audit;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const r=await diagnoseBookmarkCoordinates(process.argv[2]);
  console.log(JSON.stringify(r));
}
