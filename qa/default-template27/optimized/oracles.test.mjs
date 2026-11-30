import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {applicationLibraries} from './dependencies.mjs';
import {createOracles} from './oracles.mjs';
assert(process.env.DEFAULT27_TEST_APP_ROOT,'Explicit application dependency root required for pure oracle tests');
const libraries=await applicationLibraries(process.env.DEFAULT27_TEST_APP_ROOT,['fflate','@xmldom/xmldom']);
const {unzipSync,zipSync,strFromU8,strToU8}=libraries.modules.fflate;
const {DOMParser,XMLSerializer}=libraries.modules['@xmldom/xmldom'];
const {assertTarget}=createOracles({unzipSync,strFromU8,DOMParser});
const base='docs/tests/default-template27-20261130/retained/browser-7/';
const fixture=(module,phase='source')=>readFileSync(base+(phase==='source'?'source':phase+'-'+module)+'.'+module);
const marker='TEMPLATE27_EDIT';
const mutate=(bytes,part,change)=>{const parts=unzipSync(bytes);assert(parts[part]);parts[part]=strToU8(change(strFromU8(parts[part])));return zipSync(parts);};
for(const module of ['docx','xlsx','pptx']){
  for(const [phase,expected]of [['new',''],['edited',marker],['undo',''],['redo',marker],['reopened',marker],['second-new','']])test(module+' retained positive '+phase,()=>assertTarget(module,fixture(module,phase),fixture(module),expected));
  test(module+' marker only in metadata cannot prove target edit',()=>{
    const parts=unzipSync(fixture(module));parts['docProps/oracle-negative.xml']=strToU8('<review>'+marker+'</review>');
    assert.throws(()=>assertTarget(module,zipSync(parts),fixture(module),marker));
  });
}
test('Writer extra target text run fails',()=>{
  const bytes=mutate(fixture('docx','edited'),'word/document.xml',xml=>xml.replace('</w:p>','<w:r><w:t>EXTRA</w:t></w:r></w:p>'));
  assert.throws(()=>assertTarget('docx',bytes,fixture('docx'),marker));
});
test('Writer unexpected body tab fails',()=>{
  const bytes=mutate(fixture('docx','edited'),'word/document.xml',xml=>xml.replace('</w:p>','<w:r><w:tab/></w:r></w:p>'));
  assert.throws(()=>assertTarget('docx',bytes,fixture('docx'),marker));
});
test('Writer original source text remains a required control',()=>{
  const bytes=mutate(fixture('docx','edited'),'word/document.xml',xml=>xml.replace('TEMPLATE27_SOURCE','CHANGED'));
  assert.throws(()=>assertTarget('docx',bytes,fixture('docx'),marker));
});
test('Spreadsheet orphan shared string does not satisfy Z99',()=>{
  const baseline=sharedStringRun(fixture('xlsx','new'));
  assertTarget('xlsx',baseline,fixture('xlsx'));
  const bytes=mutate(baseline,'xl/sharedStrings.xml',xml=>xml.replace('</sst>','<si><t>'+marker+'</t></si></sst>'));
  assert.throws(()=>assertTarget('xlsx',bytes,fixture('xlsx'),marker));
});
function sharedStringRun(bytes,extra=false){
  const parts=unzipSync(bytes),ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main',serializer=new XMLSerializer();
  const sheet=new DOMParser().parseFromString(strFromU8(parts['xl/worksheets/sheet1.xml']),'application/xml'),strings=[];
  for(const cell of [...sheet.getElementsByTagNameNS(ns,'c')]){
    if(cell.getAttribute('t')!=='inlineStr')continue;
    const value=[...cell.getElementsByTagNameNS(ns,'t')].map(node=>node.textContent).join('');
    cell.setAttribute('t','s');while(cell.firstChild)cell.removeChild(cell.firstChild);
    const v=sheet.createElementNS(ns,'v');v.appendChild(sheet.createTextNode(String(strings.length)));cell.appendChild(v);strings.push(value);
  }
  assert(strings.length>0,'Positive retained fixture must contain inline strings');
  const sst=new DOMParser().parseFromString(`<sst xmlns="${ns}"/>`,'application/xml');
  for(const value of strings){const si=sst.createElementNS(ns,'si');sst.documentElement.appendChild(si);for(const text of value===marker?[marker.slice(0,9),marker.slice(9),...(extra?['EXTRA']:[])]:[value]){
    const r=sst.createElementNS(ns,'r'),t=sst.createElementNS(ns,'t');t.appendChild(sst.createTextNode(text));r.appendChild(t);si.appendChild(r);
  }}
  const rels=new DOMParser().parseFromString(strFromU8(parts['xl/_rels/workbook.xml.rels']),'application/xml'),pkg='http://schemas.openxmlformats.org/package/2006/relationships';
  const rel=rels.createElementNS(pkg,'Relationship');rel.setAttribute('Id','reviewSST');rel.setAttribute('Type','http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings');rel.setAttribute('Target','sharedStrings.xml');rels.documentElement.appendChild(rel);
  parts['xl/worksheets/sheet1.xml']=strToU8(serializer.serializeToString(sheet));parts['xl/sharedStrings.xml']=strToU8(serializer.serializeToString(sst));parts['xl/_rels/workbook.xml.rels']=strToU8(serializer.serializeToString(rels));
  parts['[Content_Types].xml']=strToU8(strFromU8(parts['[Content_Types].xml']).replace('</Types>','<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/></Types>'));
  return zipSync(parts);
}
test('Spreadsheet resolves all referenced shared-string runs',()=>assertTarget('xlsx',sharedStringRun(fixture('xlsx','edited')),fixture('xlsx'),marker));
test('Spreadsheet extra referenced target run fails',()=>{const bytes=sharedStringRun(fixture('xlsx','edited'),true);assert.throws(()=>assertTarget('xlsx',bytes,fixture('xlsx'),marker));});
test('Spreadsheet original A1 remains a required control',()=>{
  const bytes=mutate(fixture('xlsx','edited'),'xl/worksheets/sheet1.xml',xml=>xml.replace('TEMPLATE27_SOURCE','CHANGED'));
  assert.throws(()=>assertTarget('xlsx',bytes,fixture('xlsx'),marker));
});
test('Spreadsheet matching formula cache is not typed literal Z99',()=>{
  const bytes=mutate(fixture('xlsx','edited'),'xl/worksheets/sheet1.xml',xml=>xml.replace(/<c\b[^>]*\br="Z99"[\s\S]*?<\/c>/,'<c r="Z99" t="str"><f>"'+marker+'"</f><v>'+marker+'</v></c>'));
  assert.throws(()=>assertTarget('xlsx',bytes,fixture('xlsx'),marker));
});
test('Presentation unlinked orphan notes do not satisfy first-slide notes body',()=>{
  const parts=unzipSync(fixture('pptx')),edited=unzipSync(fixture('pptx','edited'));
  parts['ppt/notesSlides/orphan.xml']=edited['ppt/notesSlides/oosNotes1.xml'];assert(parts['ppt/notesSlides/orphan.xml']);
  assert.throws(()=>assertTarget('pptx',zipSync(parts),fixture('pptx'),marker));
});
test('Presentation extra notes target run fails',()=>{
  const bytes=mutate(fixture('pptx','edited'),'ppt/notesSlides/oosNotes1.xml',xml=>xml.replace('</a:p>','<a:r><a:t>EXTRA</a:t></a:r></a:p>'));
  assert.throws(()=>assertTarget('pptx',bytes,fixture('pptx'),marker));
});
test('Presentation original slide title remains a required control',()=>{
  const bytes=mutate(fixture('pptx','edited'),'ppt/slides/slide1.xml',xml=>xml.replace('TEMPLATE27_SOURCE','CHANGED'));
  assert.throws(()=>assertTarget('pptx',bytes,fixture('pptx'),marker));
});
