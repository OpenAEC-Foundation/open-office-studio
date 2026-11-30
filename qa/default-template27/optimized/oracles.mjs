import assert from 'node:assert/strict';
import {posix} from 'node:path';
export function createOracles({unzipSync,strFromU8,DOMParser}){
  assert(typeof unzipSync==='function'&&typeof strFromU8==='function'&&typeof DOMParser==='function');
const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const X='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const P='http://schemas.openxmlformats.org/presentationml/2006/main';
const A='http://schemas.openxmlformats.org/drawingml/2006/main';
const R='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG='http://schemas.openxmlformats.org/package/2006/relationships';
const elements=node=>Array.from(node.childNodes??[]).filter(n=>n.nodeType===1);
const all=(node,ns,name)=>Array.from(node.getElementsByTagNameNS(ns,name));
function xml(parts,name){assert(parts[name],'Missing package part '+name);return new DOMParser({onError:()=>{throw Error('Invalid XML in '+name);}}).parseFromString(strFromU8(parts[name]),'application/xml');}
function target(part,path){const result=path.startsWith('/')?path.slice(1):posix.normalize(posix.join(posix.dirname(part),path));assert(result&&!result.startsWith('../')&&!result.includes('\\'),'Unsafe internal relationship');return result;}
function relationships(parts,part){const file=posix.join(posix.dirname(part),'_rels',posix.basename(part)+'.rels');return parts[file]?all(xml(parts,file),PKG,'Relationship'):[];}
function related(parts,part,id,type){const matches=relationships(parts,part).filter(r=>(id?r.getAttribute('Id')===id:true)&&(type?r.getAttribute('Type').endsWith('/'+type):true));assert.equal(matches.length,1,'Expected one internal relationship');assert.notEqual(matches[0].getAttribute('TargetMode'),'External');return target(part,matches[0].getAttribute('Target'));}
function textTokens(node,namespace){
  const tokens=[];
  const add=text=>{if(!text)return;const last=tokens.at(-1);if(last?.kind==='text')last.value+=text;else tokens.push({kind:'text',value:text});};
  function walk(n){
    if(n.nodeType!==1)return;
    if(n.namespaceURI===namespace){
      if(n.localName==='t'){add(n.textContent);return;}
      if(['pPr','rPr','endParaRPr'].includes(n.localName))return;
      if(['tab','br','cr'].includes(n.localName)){tokens.push({kind:n.localName});return;}
      if(['fldChar','instrText','drawing','object','footnoteReference','endnoteReference','fld'].includes(n.localName)){tokens.push({kind:n.localName,value:n.textContent??''});return;}
    }
    for(const child of elements(n))walk(child);
  }
  walk(node);return tokens;
}
function writerBody(bytes){
  const parts=unzipSync(bytes),doc=xml(parts,'word/document.xml'),body=all(doc,W,'body');assert.equal(body.length,1);
  return elements(body[0]).filter(n=>!(n.namespaceURI===W&&n.localName==='sectPr')).map(n=>n.namespaceURI===W&&n.localName==='p'?{kind:'paragraph',tokens:textTokens(n,W)}:{kind:'unexpected-body-element',name:n.nodeName});
}
function writerExpected(source,marker){
  const expected=structuredClone(source);if(!marker)return expected;
  let paragraph=expected.at(-1);if(paragraph?.kind!=='paragraph'){paragraph={kind:'paragraph',tokens:[]};expected.push(paragraph);}
  const last=paragraph.tokens.at(-1);if(last?.kind==='text')last.value+=marker;else paragraph.tokens.push({kind:'text',value:marker});return expected;
}
function spreadsheetString(node){
  if(!node)return '';
  return elements(node).filter(n=>n.namespaceURI===X).map(n=>n.localName==='t'?n.textContent:n.localName==='r'?elements(n).filter(c=>c.namespaceURI===X&&c.localName==='t').map(c=>c.textContent).join(''):'').join('');
}
function spreadsheetCells(bytes){
  const parts=unzipSync(bytes),book='xl/workbook.xml',doc=xml(parts,book);
  const sharedRel=relationships(parts,book).filter(r=>r.getAttribute('Type').endsWith('/sharedStrings'));
  assert(sharedRel.length<=1);const strings=sharedRel.length?all(xml(parts,target(book,sharedRel[0].getAttribute('Target'))),X,'si').map(spreadsheetString):[];
  return all(doc,X,'sheet').map(sheet=>{
    const file=related(parts,book,sheet.getAttributeNS(R,'id'),'worksheet'),values={},seen=new Set();
    for(const cell of all(xml(parts,file),X,'c')){
      const address=cell.getAttribute('r');assert(/^[A-Z]+[1-9][0-9]*$/.test(address));assert(!seen.has(address),'Duplicate cell');seen.add(address);
      const type=cell.getAttribute('t'),v=all(cell,X,'v')[0]?.textContent,formula=all(cell,X,'f')[0]?.textContent;
      let value;
      if(type==='s'){assert(/^\d+$/.test(v??''));const index=Number(v);assert(index<strings.length,'Bad shared-string reference');value={kind:'string',value:strings[index]};}
      else if(type==='inlineStr')value={kind:'string',value:spreadsheetString(all(cell,X,'is')[0])};
      else if(type==='str')value={kind:'string',value:v??''};
      else if(v!==undefined)value={kind:type==='b'?'boolean':type==='e'?'error':'number',value:type==='b'||type==='e'?v:Number(v)};
      else value={kind:'blank'};
      if(formula!==undefined)value.formula=formula;
      if(value.kind!=='blank'||formula!==undefined)values[address]=value;
    }
    return {name:sheet.getAttribute('name'),cells:values};
  });
}
function drawingText(node){return all(node,A,'p').map(p=>textTokens(p,A).map(token=>token.kind==='text'?token.value:token.kind==='br'?'\n':token.kind==='tab'?'\t':`[${token.kind}]`).join('')).join('\n');}
function presentationTargets(bytes){
  const parts=unzipSync(bytes),part='ppt/presentation.xml',doc=xml(parts,part),slides=all(doc,P,'sldId').map(id=>related(parts,part,id.getAttributeNS(R,'id'),'slide'));
  assert(slides.length>0);const sourceControls=slides.map(file=>all(xml(parts,file),P,'spTree').map(tree=>all(tree,P,'sp').map(shape=>drawingText(shape))));
  const notes=relationships(parts,slides[0]).filter(r=>r.getAttribute('Type').endsWith('/notesSlide'));assert(notes.length<=1);
  let body='';
  if(notes.length){assert.notEqual(notes[0].getAttribute('TargetMode'),'External');const file=target(slides[0],notes[0].getAttribute('Target')),note=xml(parts,file);const bodies=all(note,P,'sp').filter(shape=>all(shape,P,'ph').some(ph=>ph.getAttribute('type')==='body'));assert(bodies.length<=1,'Duplicate notes body placeholder');if(bodies[0])body=drawingText(bodies[0]);}
  return {sourceControls,notesBody:body};
}
/** Exact target values; unrelated XML, metadata and orphan strings never satisfy an edit. */
function assertTarget(module,bytes,sourceBytes,marker=''){
  if(module==='docx'){
    const expected=writerExpected(writerBody(sourceBytes),marker),actual=writerBody(bytes);assert.deepEqual(actual,expected,'Writer body and control tokens');return {module,body:actual};
  }
  if(module==='xlsx'){
    const expected=structuredClone(spreadsheetCells(sourceBytes)),actual=spreadsheetCells(bytes);assert(expected.length>0);if(marker)expected[0].cells.Z99={kind:'string',value:marker};assert.deepEqual(actual,expected,'Spreadsheet referenced cell values/types/formulas; target first-sheet Z99');return {module,target:actual[0].cells.Z99??{kind:'blank'},sourceControls:actual};
  }
  assert.equal(module,'pptx');const expected=presentationTargets(sourceBytes),actual=presentationTargets(bytes);assert.deepEqual(actual.sourceControls,expected.sourceControls,'Unedited Presentation slide text');assert.equal(actual.notesBody,expected.notesBody+marker,'First slide referenced notes body, all text runs');return {module,notesBody:actual.notesBody,sourceControls:actual.sourceControls};
}

return {writerBody,spreadsheetCells,presentationTargets,assertTarget};
}
