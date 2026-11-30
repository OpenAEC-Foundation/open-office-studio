import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {unzipSync,strFromU8} from 'fflate';
import {DOMParser} from '@xmldom/xmldom';
const ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
export function readBookmarkOracle(bytes) {
  const doc=new DOMParser().parseFromString(strFromU8(unzipSync(bytes)['word/document.xml']),'application/xml');
  function paragraph(p) {
    let text='';const starts=new Map(),marks={};
    function visit(n) {
      if(n.localName==='t'){text+=n.textContent;return;}
      if(n.localName==='bookmarkStart'){
        const m={name:n.getAttributeNS(ns,'name'),id:n.getAttributeNS(ns,'id'),start:text.length};
        assert(!starts.has(m.id)&&!Object.hasOwn(marks,m.name),'Duplicate bookmark in paragraph');starts.set(m.id,m);marks[m.name]=m;
      }
      if(n.localName==='bookmarkEnd'){const m=starts.get(n.getAttributeNS(ns,'id'));assert(m);m.end=text.length;}
      for(const child of Array.from(n.childNodes??[]))visit(child);
    }
    visit(p);return {text,marks};
  }
  const body=doc.getElementsByTagNameNS(ns,'body')[0];
  const p=Array.from(body.childNodes).filter(n=>n.localName==='p').map(paragraph).find(p=>p.marks.BodyTarget);
  const cells=Array.from(body.getElementsByTagNameNS(ns,'tc')).map(c=>paragraph(c.getElementsByTagNameNS(ns,'p')[0]));
  assert(p&&cells[0].marks.CellTarget);
  const bodyMark=p.marks.BodyTarget,cellMark=cells[0].marks.CellTarget;
  for(const m of [bodyMark,cellMark])assert(Number.isInteger(m.end)&&m.end>=m.start);
  return {sha256:createHash('sha256').update(bytes).digest('hex'),body:p.text,cells:cells.map(c=>c.text),bodyMark,cellMark};
}
export function markerInsertion(before,after,story,marker) {
  assert(['body','cell'].includes(story));
  const old=story==='body'?before.body:before.cells[0],now=story==='body'?after.body:after.cells[0];
  const at=now.indexOf(marker);assert(at>=0&&at===now.lastIndexOf(marker),'Exactly one marker');
  assert.equal(now.slice(0,at)+now.slice(at+marker.length),old,'Only a safe insertion, no deletion');
  if(story==='body')assert.deepEqual(after.cells,before.cells,'No cross-story mutation');
  else {assert.equal(after.body,before.body);assert.deepEqual(after.cells.slice(1),before.cells.slice(1));}
  const expected=(story==='body'?before.bodyMark:before.cellMark).start;
  return {actualOffset:at,expectedOffset:expected,passed:at===expected};
}
