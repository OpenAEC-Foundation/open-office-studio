import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {zipSync,unzipSync,strFromU8,strToU8} from 'fflate';
import {hash,FIXTURE_SHA,validateRequest} from './contracts.mjs';
import {assertFootnote} from './oracle.mjs';
import {assertInputWitness} from './cases.mjs';
const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main',R='http://schemas.openxmlformats.org/package/2006/relationships';
const FOOTNOTE_TYPE='http://schemas.openxmlformats.org/officeDocument/2006/relationships/footnotes';
const fixture=readFileSync(new URL('../../public/templates/nieuw.docx',import.meta.url));
test('exact source template qualifies as empty without notes',()=>{assert.equal(hash(fixture),FIXTURE_SHA);assertFootnote(fixture,{body:'',note:false});});
function inserted(){
  const z=unzipSync(fixture);
  const ref='<w:r><w:rPr><w:rStyle w:val="FootnoteReference"/><w:vertAlign w:val="superscript"/></w:rPr><w:footnoteReference w:id="1"/></w:r>';
  z['word/document.xml']=strToU8(`<w:document xmlns:w="${W}"><w:body><w:p><w:r><w:t>FN_BODY_C2</w:t></w:r>${ref}</w:p></w:body></w:document>`);
  z['word/footnotes.xml']=strToU8(`<w:footnotes xmlns:w="${W}"><w:footnote w:id="-1"/><w:footnote w:id="0"/><w:footnote w:id="1"><w:p><w:pPr><w:pStyle w:val="FootnoteText"/></w:pPr>${ref.replace('footnoteReference w:id="1"','footnoteRef')}<w:r><w:t> FN_NOTE_C2</w:t></w:r></w:p></w:footnote></w:footnotes>`);
  z['word/styles.xml']=strToU8(`<w:styles xmlns:w="${W}"><w:style w:styleId="FootnoteText" w:type="paragraph"/><w:style w:styleId="FootnoteReference" w:type="character"/></w:styles>`);
  z['word/_rels/document.xml.rels']=strToU8(`<Relationships xmlns="${R}"><Relationship Id="rIdFN" Type="${FOOTNOTE_TYPE}" Target="footnotes.xml"/></Relationships>`);
  z['[Content_Types].xml']=strToU8('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/word/footnotes.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footnotes+xml"/></Types>');return z;
}
test('synthetic positive tests the oracle only, not product acceptance',()=>assert.equal(assertFootnote(zipSync(inserted()),{body:'FN_BODY_C2',note:true}).noteId,'1'));
for(const [name,part,from,to] of [
  ['mismatched note ID','word/footnotes.xml','w:id="1"','w:id="2"'],
  ['missing reference style','word/document.xml','FootnoteReference','Normal'],
  ['lost superscript','word/document.xml','superscript','baseline'],
  ['changed note text','word/footnotes.xml','FN_NOTE_C2','OTHER'],
  ['wrong relationship','word/_rels/document.xml.rels','Target="footnotes.xml"','Target="missing.xml"'],
  ['wrong package-namespace relationship Type','word/_rels/document.xml.rels',FOOTNOTE_TYPE,R+'/footnotes'],
  ['extra inline tab','word/document.xml','<w:t>FN_BODY_C2</w:t>','<w:t>FN_BODY_C2</w:t><w:tab/>'],
  ['duplicate note ID','word/footnotes.xml','w:id="0"','w:id="1"'],
  ['style leak on ordinary run','word/document.xml','<w:r><w:t>FN_BODY_C2','<w:r><w:rPr><w:rStyle w:val="FootnoteReference"/></w:rPr><w:t>FN_BODY_C2'],
])test(`reject ${name}`,()=>{const z=inserted(),xml=strFromU8(z[part]);assert(xml.includes(from));z[part]=strToU8(xml.replace(from,to));assert.throws(()=>assertFootnote(zipSync(z),{body:'FN_BODY_C2',note:true}));});
test('same text with reference before rather than after it is rejected',()=>{const z=inserted();const xml=strFromU8(z['word/document.xml']),normal='<w:r><w:t>FN_BODY_C2</w:t></w:r>';z['word/document.xml']=strToU8(xml.replace(normal,'').replace('</w:p>',normal+'</w:p>'));assert.throws(()=>assertFootnote(zipSync(z),{body:'FN_BODY_C2',note:true}),/exact end/);});
test('an extra field control in the note is rejected',()=>{const z=inserted();z['word/footnotes.xml']=strToU8(strFromU8(z['word/footnotes.xml']).replace('<w:t> FN_NOTE_C2</w:t>','<w:t> FN_NOTE_C2</w:t><w:fldChar w:fldCharType="begin"/>'));assert.throws(()=>assertFootnote(zipSync(z),{body:'FN_BODY_C2',note:true}),/inline control/);});
test('same body text merged into the styled reference run is rejected',()=>{const z=inserted();const p='word/document.xml';z[p]=strToU8(strFromU8(z[p]).replace('<w:r><w:t>FN_BODY_C2</w:t></w:r>','').replace('<w:footnoteReference w:id="1"/>','<w:t>FN_BODY_C2</w:t><w:footnoteReference w:id="1"/>'));assert.throws(()=>assertFootnote(zipSync(z),{body:'FN_BODY_C2',note:true}),/Marker run/);});
test('same note text merged into the styled internal marker run is rejected',()=>{const z=inserted();const p='word/footnotes.xml';z[p]=strToU8(strFromU8(z[p]).replace('<w:r><w:t> FN_NOTE_C2</w:t></w:r>','').replace('<w:footnoteRef/>','<w:t> FN_NOTE_C2</w:t><w:footnoteRef/>'));assert.throws(()=>assertFootnote(zipSync(z),{body:'FN_BODY_C2',note:true}),/Marker run/);});
test('disabled request cannot authorize any execution',()=>assert.throws(()=>validateRequest(JSON.parse(readFileSync(new URL('./request.pending.json',import.meta.url))))));
test('pending CLI exits before browser/server/output creation',()=>{const file=fileURLToPath(new URL('./request.pending.json',import.meta.url)),raw=readFileSync(file);const result=spawnSync(process.execPath,[fileURLToPath(new URL('./supervisor.mjs',import.meta.url)),file,hash(raw)],{encoding:'utf8'});assert.notEqual(result.status,0);assert.match(result.stderr,/Disabled: actual output/);});
const witness=()=>({tagName:'TEXTAREA',testId:'yrs-input',label:'Document input',story:'body',editorClass:true,readOnly:false,disabled:false,inDialog:false});
test('body input portal witness qualifies without assuming a tab-pane ancestor',()=>assertInputWitness(witness()));
for(const [name,change] of [['another story',w=>{w.story='fn:1';}],['read-only input',w=>{w.readOnly=true;}],['dialog input',w=>{w.inDialog=true;}],['non-editor textarea',w=>{w.editorClass=false;}]])test(`reject focus witness ${name}`,()=>{const w=witness();change(w);assert.throws(()=>assertInputWitness(w));});
