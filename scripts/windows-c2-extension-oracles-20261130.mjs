import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {unzipSync,strFromU8} from 'fflate';
import {DOMParser} from '@xmldom/xmldom';
import {posix} from 'node:path';
const X='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
export const hash=b=>createHash('sha256').update(b).digest('hex');
export function parseStrictXml(xml,label='XML'){
 assert.equal(typeof xml,'string');assert(!/<!DOCTYPE|<!ENTITY/i.test(xml),label+': unexpected DTD/entity');
 const doc=new DOMParser({onError:(level,message)=>{throw new Error(label+': '+level+': '+message);}}).parseFromString(xml,'application/xml');
 assert(doc.documentElement&&!doc.getElementsByTagName('parsererror').length,label+': invalid XML');return doc;
}
/** Text may change; every non-format inline element remains part of the oracle. */
export function inlineControls(paragraphs,namespace,{containers,formatting,text}){
 const controls=[];for(const[paragraph,p]of paragraphs.entries()){let offset=0;function visit(n){if(n.nodeType!==1)return;const own=n.namespaceURI===namespace;if(own&&formatting.includes(n.localName))return;if(own&&n.localName===text){offset+=n.textContent.length;return;}if(!own||!containers.includes(n.localName))controls.push({paragraph,offset,namespace:n.namespaceURI,kind:n.localName,attributes:Array.from(n.attributes).map(a=>[a.namespaceURI,a.localName,a.value]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)))});for(const child of Array.from(n.childNodes))visit(child);}visit(p);}return controls;
}
export function spreadsheetSnapshot(bytes){
 const zip=unzipSync(bytes),parse=p=>{assert(zip[p],'Required XML part missing: '+p);return parseStrictXml(strFromU8(zip[p]),p);};
 const workbook=parse('xl/workbook.xml'),names=[...workbook.getElementsByTagNameNS(X,'sheet')].map(s=>s.getAttribute('name'));
 assert.equal(workbook.documentElement.namespaceURI,X);assert.equal(workbook.documentElement.localName,'workbook');
 const strings=zip['xl/sharedStrings.xml']?[...parse('xl/sharedStrings.xml').getElementsByTagNameNS(X,'si')].map(s=>[...s.getElementsByTagNameNS(X,'t')].map(t=>t.textContent).join('')):[];
 const rels=parse('xl/_rels/workbook.xml.rels'),R='http://schemas.openxmlformats.org/package/2006/relationships',officeR='http://schemas.openxmlformats.org/officeDocument/2006/relationships';assert.equal(rels.documentElement.namespaceURI,R);const relations=new Map();for(const r of rels.getElementsByTagNameNS(R,'Relationship')){assert(!relations.has(r.getAttribute('Id')));relations.set(r.getAttribute('Id'),r);}
 const mapped=[],sheetMaps=[...workbook.getElementsByTagNameNS(X,'sheet')].map(n=>{const rel=relations.get(n.getAttributeNS(officeR,'id'));assert(rel&&rel.getAttribute('Type').endsWith('/worksheet')&&!rel.getAttribute('TargetMode'));const target=rel.getAttribute('Target'),part=posix.normalize(target.startsWith('/')?target.slice(1):posix.join('xl',target));assert(part.startsWith('xl/worksheets/')&&!part.includes('..'));assert(!mapped.includes(part));mapped.push(part);const sheet=parse(part),cells={};assert.equal(sheet.documentElement.namespaceURI,X);assert.equal(sheet.documentElement.localName,'worksheet');
 for(const c of sheet.getElementsByTagNameNS(X,'c')){const address=c.getAttribute('r');assert(address&&!Object.hasOwn(cells,address),'Unique addressed cells required');const f=c.getElementsByTagNameNS(X,'f'),v=c.getElementsByTagNameNS(X,'v'),t=c.getAttribute('t');assert(f.length<=1&&v.length<=1);cells[address]={type:t||'n',formula:f.length?f[0].textContent:null,value:t==='inlineStr'?[...c.getElementsByTagNameNS(X,'t')].map(t=>t.textContent).join(''):t==='s'?strings[Number(v[0]?.textContent)]:v[0]?.textContent??''};}return{name:n.getAttribute('name'),cells};});
 assert.deepEqual([...mapped].sort(),Object.keys(zip).filter(n=>/^xl\/worksheets\/[^/]+\.xml$/.test(n)).sort(),'No unreferenced or missing worksheet parts');assert(sheetMaps.length);
 return{sha256:hash(bytes),names,cells:sheetMaps[0].cells,sheetMaps,objectParts:Object.fromEntries(Object.entries(zip).filter(([n])=>/^(xl\/(drawings|ctrlProps|media)\/|xl\/comments)/.test(n)).map(([n,b])=>[n,hash(b)]))};
}
export function assertTemplateSnapshot(snapshot,expected,kind,expectedControls=[]){
 if(kind==='xlsx'){assert.deepEqual(snapshot.names,['Blad 1']);const contents=Object.fromEntries(Object.entries(snapshot.cells).filter(([,v])=>v.value!==''||v.formula!==null));assert.deepEqual(contents,{B2:{type:snapshot.cells.B2?.type,formula:null,value:expected}});assert(['s','inlineStr','str'].includes(snapshot.cells.B2.type));}
 else {assert.equal(snapshot.text,expected,'Exact identified body/title marker required');assert.deepEqual(kind==='docx'?snapshot.controls:snapshot.titleControls,expectedControls,'Exact A-fixture target inline controls retained');if(kind==='docx')assert.deepEqual(snapshot.paragraphs,[expected],'Exact single body paragraph map required');}
}
export function assertChordWorkbook(snapshot,baseline,edited){
 assert.deepEqual(snapshot.names,baseline.names);assert.deepEqual(snapshot.objectParts,baseline.objectParts,'All drawing/control/media/comment parts unchanged');
 const nonempty=s=>{assert.deepEqual(s.cells,s.sheetMaps[0].cells);return s.sheetMaps.map((sheet,index)=>({name:sheet.name,cells:Object.fromEntries(Object.entries(sheet.cells).filter(([address,v])=>(!edited||index!==0||!['H1','I1'].includes(address))&&(v.value!==''||v.formula!==null)).map(([address,v])=>[address,{type:['s','inlineStr','str'].includes(v.type)?'string':v.type,value:v.value,formula:v.formula}]))}));};
 assert.deepEqual(nonempty(snapshot),nonempty(baseline),'Exact non-empty source cell map; only H1/I1 may change');assert.equal(snapshot.cells.C13?.value,'Note attached');
 if(edited){assert.equal(snapshot.cells.H1?.value,'QA_CHORD_380');assert(['s','inlineStr','str'].includes(snapshot.cells.H1.type));assert.equal(snapshot.cells.H1.formula,null);assert.equal(snapshot.cells.I1?.formula?.replace(/^=/,''),'40+2');assert.equal(snapshot.cells.I1.type,'n');assert.equal(Number(snapshot.cells.I1.value),42);}
}
export function validateInitialSaveMode(mode,{isNew,sourcePath,targetPath,targetExists}){
 assert.equal(mode,'NEW_UNSAVED_INITIAL_SAVEAS');assert.equal(isNew,true);assert.notEqual(sourcePath,targetPath);assert.equal(targetExists,false);
}
