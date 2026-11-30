import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DOMParser,XMLSerializer} from '@xmldom/xmldom';
import {unzipSync,zipSync,strFromU8,strToU8} from 'fflate';
import {readBookmarkOracle,assertBookmarkFixtureContent} from './windows-bookmarks-oracle-20261130.mjs';
const source=readFileSync('docs/tests/bookmarks-401-20261130/source.docx');
const initial=readBookmarkOracle(source),ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
function mutate(change){const parts=unzipSync(source);parts['word/document.xml']=strToU8(change(strFromU8(parts['word/document.xml'])));return zipSync(parts);}
function check(bytes){assertBookmarkFixtureContent(readBookmarkOracle(bytes),initial.body,initial.cells);}
test('original exact fixture and all five ranges pass',()=>check(source));
test('review counterexample: tab after bold is rejected despite unchanged main targets/counts',()=>{
  const bad=mutate(xml=>xml.replace('<w:t>bold</w:t>','<w:t>bold</w:t><w:tab/>'));
  assert.equal(readBookmarkOracle(bad).cells[1],'bold\t');assert.throws(()=>check(bad),/controls/);
});
test('review counterexample: internal end101 replaced by duplicate end199 is rejected',()=>assert.throws(()=>check(mutate(xml=>xml.replace('<w:bookmarkEnd w:id="101"/>','<w:bookmarkEnd w:id="199"/>'))),/exactly one/));
for(const kind of ['br','cr','fldChar','sym'])test(`unexpected ${kind} control is rejected`,()=>assert.throws(()=>check(mutate(xml=>xml.replace('<w:t>bold</w:t>',`<w:t>bold</w:t><w:${kind}/>`))),/controls/));
test('valid but moved internal start/end range is rejected',()=>{
  const bad=mutate(xml=>{
    const d=new DOMParser().parseFromString(xml,'application/xml');
    const start=Array.from(d.getElementsByTagNameNS(ns,'bookmarkStart')).find(n=>n.getAttributeNS(ns,'id')==='101');
    const end=Array.from(d.getElementsByTagNameNS(ns,'bookmarkEnd')).find(n=>n.getAttributeNS(ns,'id')==='101');
    const target=Array.from(d.getElementsByTagNameNS(ns,'bookmarkStart')).find(n=>n.getAttributeNS(ns,'id')==='1');
    target.parentNode.insertBefore(start,target);target.parentNode.insertBefore(end,target);
    return new XMLSerializer().serializeToString(d);
  });assert.throws(()=>check(bad),/collapsed anchor/);
});
test('valid but moved user target start is rejected',()=>{
  const bad=mutate(xml=>{
    const d=new DOMParser().parseFromString(xml,'application/xml');
    const start=Array.from(d.getElementsByTagNameNS(ns,'bookmarkStart')).find(n=>n.getAttributeNS(ns,'id')==='1');
    start.parentNode.insertBefore(start,start.parentNode.firstChild);return new XMLSerializer().serializeToString(d);
  });assert.throws(()=>check(bad),/exact expected range/);
});
test('missing internal end is rejected',()=>assert.throws(()=>check(mutate(xml=>xml.replace('<w:bookmarkEnd w:id="102"/>',''))),/exactly one end/));
test('duplicate user bookmark name is rejected',()=>assert.throws(()=>check(mutate(xml=>xml.replace('w:name="_TocHidden1"','w:name="BodyTarget"'))),/Duplicate bookmark/));
test('prior actual browser saved/reopened outputs satisfy the stronger exact range oracle',()=>{
  for(const label of ['single-BodyTarget','double-BodyTarget','number-BodyTarget','double-CellTarget'])for(const suffix of ['saved','reopened']){
    const value=readBookmarkOracle(readFileSync(`docs/tests/bookmarks-401-20261130/browser/${label}-${suffix}.docx`));
    const marker=suffix==='saved'?'X':'RX',body=label.endsWith('BodyTarget')?`BODY ${marker}target tail`:initial.body;
    const cells=label.endsWith('CellTarget')?[`CELL ${marker}target tail`,...initial.cells.slice(1)]:initial.cells;
    assertBookmarkFixtureContent(value,body,cells);
  }
});
