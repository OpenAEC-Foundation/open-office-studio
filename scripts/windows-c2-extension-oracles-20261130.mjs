import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {unzipSync,strFromU8} from 'fflate';
import {DOMParser} from '@xmldom/xmldom';
const X='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
export const hash=b=>createHash('sha256').update(b).digest('hex');
export function spreadsheetSnapshot(bytes){
 const zip=unzipSync(bytes),parse=p=>new DOMParser().parseFromString(strFromU8(zip[p]),'application/xml');
 const workbook=parse('xl/workbook.xml'),names=[...workbook.getElementsByTagNameNS(X,'sheet')].map(s=>s.getAttribute('name'));
 const strings=zip['xl/sharedStrings.xml']?[...parse('xl/sharedStrings.xml').getElementsByTagNameNS(X,'si')].map(s=>[...s.getElementsByTagNameNS(X,'t')].map(t=>t.textContent).join('')):[];
 const sheet=parse('xl/worksheets/sheet1.xml'),cells={};
 for(const c of sheet.getElementsByTagNameNS(X,'c')){const address=c.getAttribute('r');assert(address&&!cells[address],'Unique addressed cells required');const f=c.getElementsByTagNameNS(X,'f'),v=c.getElementsByTagNameNS(X,'v'),t=c.getAttribute('t');cells[address]={type:t||'n',formula:f.length?f[0].textContent:null,value:t==='inlineStr'?[...c.getElementsByTagNameNS(X,'t')].map(t=>t.textContent).join(''):t==='s'?strings[Number(v[0]?.textContent)]:v[0]?.textContent??''};}
 return{sha256:hash(bytes),names,cells,objectParts:Object.fromEntries(Object.entries(zip).filter(([n])=>/^(xl\/(drawings|ctrlProps|media)\/|xl\/comments)/.test(n)).map(([n,b])=>[n,hash(b)]))};
}
export function assertTemplateSnapshot(snapshot,expected,kind){
 if(kind==='xlsx'){assert.deepEqual(snapshot.names,['Blad 1']);const contents=Object.fromEntries(Object.entries(snapshot.cells).filter(([,v])=>v.value!==''||v.formula!==null));assert.deepEqual(contents,{B2:{type:snapshot.cells.B2?.type,formula:null,value:expected}});assert(['s','inlineStr','str'].includes(snapshot.cells.B2.type));}
 else {assert.equal(snapshot.text,expected,'Exact identified body/title marker required');if(kind==='docx')assert.deepEqual(snapshot.paragraphs,[expected],'Exact single body paragraph map required');}
}
export function assertChordWorkbook(snapshot,baseline,edited){
 assert.deepEqual(snapshot.names,baseline.names);assert.deepEqual(snapshot.objectParts,baseline.objectParts,'All drawing/control/media/comment parts unchanged');
 for(const[address,original]of Object.entries(baseline.cells)){if(['H1','I1'].includes(address))continue;const current=snapshot.cells[address];if(original.value!==''||original.formula!==null){assert(current,'Unedited source cell missing: '+address);assert.equal(current.value,original.value,address+' retained value');assert.equal(current.formula,original.formula,address+' retained formula');}}assert.equal(snapshot.cells.C13?.value,'Note attached');
 if(edited){assert.equal(snapshot.cells.H1?.value,'QA_CHORD_380');assert.equal(snapshot.cells.H1.formula,null);assert.equal(snapshot.cells.I1?.formula?.replace(/^=/,''),'40+2');assert.equal(Number(snapshot.cells.I1.value),42);}
}
export function validateInitialSaveMode(mode,{isNew,sourcePath,targetPath,targetExists}){
 assert.equal(mode,'NEW_UNSAVED_INITIAL_SAVEAS');assert.equal(isNew,true);assert.notEqual(sourcePath,targetPath);assert.equal(targetExists,false);
}
