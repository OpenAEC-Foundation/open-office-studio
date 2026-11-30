import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {unzipSync,strFromU8} from 'fflate';
import {DOMParser} from '@xmldom/xmldom';
const ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
export function readBookmarkOracle(bytes) {
  const doc=new DOMParser().parseFromString(strFromU8(unzipSync(bytes)['word/document.xml']),'application/xml');
  const starts=new Map(),names=new Set(),ends=new Set(),controls=[];
  function paragraph(p,story,index) {
    let text='';const marks={};
    function visit(n) {
      if(n.nodeType!==1)return;
      const word=n.namespaceURI===ns;
      if(word&&['pPr','rPr'].includes(n.localName))return;
      if(word&&n.localName==='t'){text+=n.textContent;return;}
      if(word&&n.localName==='bookmarkStart'){
        const m={name:n.getAttributeNS(ns,'name'),id:n.getAttributeNS(ns,'id'),story,paragraph:index,start:text.length};
        assert(m.name&&/^\d+$/.test(m.id),'Named numeric bookmark identity required');
        assert(!starts.has(m.id)&&!names.has(m.name),'Duplicate bookmark id or name');
        starts.set(m.id,m);names.add(m.name);marks[m.name]=m;return;
      }
      if(word&&n.localName==='bookmarkEnd'){
        const id=n.getAttributeNS(ns,'id'),m=starts.get(id);
        assert(m&&!ends.has(id),'Every bookmark end must have exactly one preceding start');
        assert.equal(m.story,story);assert.equal(m.paragraph,index,'Fixture bookmark must end in its original paragraph');
        assert(text.length>=m.start);m.end=text.length;ends.add(id);return;
      }
      if(!word||!['p','r'].includes(n.localName)){
        controls.push({story,paragraph:index,offset:text.length,kind:n.localName,namespace:n.namespaceURI,
          attributes:Array.from(n.attributes??[]).map(a=>[a.namespaceURI,a.localName,a.value]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)))});
        if(word&&['tab','ptab'].includes(n.localName)){text+='\t';return;}
        if(word&&n.localName==='br'){text+='\v';return;}
        if(word&&n.localName==='cr'){text+='\r';return;}
      }
      for(const child of Array.from(n.childNodes??[]))visit(child);
    }
    visit(p);return {text,marks};
  }
  const body=doc.getElementsByTagNameNS(ns,'body')[0];
  assert(body);
  const ps=Array.from(body.childNodes).filter(n=>n.namespaceURI===ns&&n.localName==='p').map((p,i)=>paragraph(p,'body',i));
  const p=ps.find(p=>p.marks.BodyTarget);
  const cells=Array.from(body.getElementsByTagNameNS(ns,'tc')).map((c,i)=>{
    const ps=Array.from(c.getElementsByTagNameNS(ns,'p'));assert.equal(ps.length,1,'Original fixture has one paragraph per cell');
    return paragraph(ps[0],`cell:${i}`,0);
  });
  assert(p&&cells[0].marks.CellTarget);
  assert.equal(starts.size,doc.getElementsByTagNameNS(ns,'bookmarkStart').length,'No bookmark outside the parsed fixture stories');
  assert.equal(ends.size,doc.getElementsByTagNameNS(ns,'bookmarkEnd').length);
  for(const m of starts.values())assert(ends.has(m.id),'Every bookmark start must have exactly one end');
  const bodyMark=p.marks.BodyTarget,cellMark=cells[0].marks.CellTarget;
  return {sha256:createHash('sha256').update(bytes).digest('hex'),body:p.text,cells:cells.map(c=>c.text),bodyMark,cellMark,
    bookmarks:[...starts.values()].sort((a,b)=>Number(a.id)-Number(b.id)),controls};
}
/** Strict profile of the precommitted b738 fixture, independent of SDK metadata. */
export function assertBookmarkFixtureIntegrity(value) {
  assert.deepEqual(value.controls,[],'Original fixture has no tabs, breaks, fields or other inline controls');
  const identities=[
    {id:'1',name:'BodyTarget',story:'body',paragraph:0},
    {id:'2',name:'CellTarget',story:'cell:0',paragraph:0},
    {id:'101',name:'_TocHidden1',story:'body',paragraph:0},
    {id:'102',name:'_TocHidden2',story:'cell:0',paragraph:0},
    {id:'199',name:'_GoBack',story:'body',paragraph:0},
  ];
  assert.deepEqual(value.bookmarks.map(({id,name,story,paragraph})=>({id,name,story,paragraph})),identities,'All five bookmark identities and stories must be preserved');
  for(const mark of value.bookmarks.filter(m=>m.name.startsWith('_')))assert.deepEqual([mark.start,mark.end],[0,0],`${mark.name}: original collapsed anchor retained`);
}
export function assertBookmarkFixtureContent(value,body,cells) {
  assertBookmarkFixtureIntegrity(value);assert.equal(value.body,body);assert.deepEqual(value.cells,cells);
  for(const [mark,text] of [[value.bodyMark,body],[value.cellMark,cells[0]]]){
    // The only in-range edits in this fixed plan are X/R immediately before
    // target. P/Z are inserted strictly before the bookmark, after character1.
    const matches=[...text.matchAll(/[XR]*target/g)];assert.equal(matches.length,1);
    assert.deepEqual([mark.start,mark.end],[matches[0].index,matches[0].index+matches[0][0].length],`${mark.name}: exact expected range, not merely a paired/counting check`);
  }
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
