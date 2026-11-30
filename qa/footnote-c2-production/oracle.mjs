import assert from 'node:assert/strict';
import path from 'node:path';
import {DOMParser} from '@xmldom/xmldom';
import {unzipSync,strFromU8} from 'fflate';
const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main',R='http://schemas.openxmlformats.org/package/2006/relationships',FOOTNOTE_TYPE='http://schemas.openxmlformats.org/officeDocument/2006/relationships/footnotes',C='http://schemas.openxmlformats.org/package/2006/content-types';
const nodes=(el,name,ns=W)=>Array.from(el.getElementsByTagNameNS(ns,name));
const value=(el,name)=>el.getAttributeNS(W,name);
const text=el=>nodes(el,'t').map(t=>t.textContent).join('');
export function assertFootnote(bytes,{body,note=false}){
  const zip=unzipSync(bytes),parse=p=>{assert(zip[p],`Required XML part ${p}`);return new DOMParser({onError:level=>{throw Error('Invalid XML: '+level);}}).parseFromString(strFromU8(zip[p]),'application/xml');};
  const doc=parse('word/document.xml'),b=nodes(doc,'body')[0];assert(b);
  assert.equal(nodes(b,'p').length,1);assert.equal(nodes(b,'tbl').length,0);assert.equal(text(b),body);
  const refs=nodes(b,'footnoteReference');assert.equal(nodes(b,'endnoteReference').length,0);assert.equal(nodes(b,'tab').length,0);assert.equal(nodes(b,'br').length,0);
  function runControls(parent,reference){for(const run of nodes(parent,'r'))for(const child of Array.from(run.childNodes).filter(n=>n.nodeType===1))assert(child.namespaceURI===W&&['rPr','t',reference].includes(child.localName),'Unexpected inline control');}
  runControls(b,'footnoteReference');
  const ordinary=nodes(b,'r').filter(r=>!nodes(r,'footnoteReference').length);
  for(const r of ordinary){assert(!nodes(r,'rStyle').some(n=>/^(Footnote|Endnote)Reference$/.test(value(n,'val'))));assert(!nodes(r,'vertAlign').some(n=>value(n,'val')==='superscript'));}
  const relationships=nodes(parse('word/_rels/document.xml.rels'),'Relationship',R),relIds=relationships.map(r=>r.getAttribute('Id'));assert.equal(new Set(relIds).size,relIds.length);
  const footRels=relationships.filter(r=>r.getAttribute('Type')===FOOTNOTE_TYPE);
  if(!note){assert.equal(refs.length,0);assert.equal(footRels.length,0);assert(!zip['word/footnotes.xml']);return {body,notes:0};}
  assert.equal(refs.length,1);assert.equal(value(refs[0],'id'),'1');assert.equal(footRels.length,1);assert.notEqual(footRels[0].getAttribute('TargetMode'),'External');
  const target=footRels[0].getAttribute('Target');assert(target&&!target.includes('\\')&&!target.includes(':')&&!target.startsWith('/'));
  const part=path.posix.normalize(path.posix.join('word',target));assert.equal(part,'word/footnotes.xml');
  const overrides=nodes(parse('[Content_Types].xml'),'Override',C).filter(n=>n.getAttribute('PartName')==='/'+part);
  assert.equal(overrides.length,1);assert.equal(overrides[0].getAttribute('ContentType'),'application/vnd.openxmlformats-officedocument.wordprocessingml.footnotes+xml');
  const foot=parse(part),notes=nodes(foot,'footnote'),ids=notes.map(n=>value(n,'id'));
  assert.equal(new Set(ids).size,ids.length);assert.deepEqual([...ids].sort(),['-1','0','1']);
  const n=notes.find(n=>value(n,'id')==='1');assert.equal(text(n),' FN_NOTE_C2');assert.equal(nodes(n,'p').length,1);
  runControls(n,'footnoteRef');
  assert.equal(value(nodes(n,'pStyle')[0],'val'),'FootnoteText');assert.equal(nodes(n,'footnoteRef').length,1);
  function referenceStyle(run){assert(run);assert.equal(nodes(run,'t').length,0,'Marker run must not contain ordinary text');assert.equal(value(nodes(run,'rStyle')[0],'val'),'FootnoteReference');assert.equal(value(nodes(run,'vertAlign')[0],'val'),'superscript');}
  referenceStyle(refs[0].parentNode);referenceStyle(nodes(n,'footnoteRef')[0].parentNode);
  let offset=0,refOffset;for(const node of nodes(b,'p')[0].childNodes){if(node.nodeType!==1)continue;for(const child of node.childNodes){if(child.nodeType!==1)continue;if(child.localName==='t'&&child.namespaceURI===W)offset+=child.textContent.length;if(child.localName==='footnoteReference'&&child.namespaceURI===W)refOffset=offset;}}
  assert.equal(refOffset,body.length,'Footnote at exact end of body text');
  const styles=nodes(parse('word/styles.xml'),'style');for(const [id,type] of [['FootnoteText','paragraph'],['FootnoteReference','character']]){const found=styles.filter(s=>value(s,'styleId')===id);assert.equal(found.length,1);assert.equal(value(found[0],'type'),type);}
  assert.equal(nodes(n,'endnoteReference').length,0);assert.equal(nodes(n,'tab').length,0);assert.equal(nodes(n,'br').length,0);
  return {body,notes:1,noteId:'1',referenceOffset:refOffset,noteText:text(n),relationshipTarget:part,referenceStylesExact:true};
}
