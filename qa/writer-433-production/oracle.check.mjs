import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {strFromU8,strToU8,unzipSync,zipSync} from 'fflate';
import {TEXT,readDocument,assertControl,assertFast,runWriter433} from './case.mjs';
const run=(text,bold=false,italic=false)=>`<w:r><w:rPr><w:b w:val="${bold?'1':'0'}"/><w:i w:val="${italic?'1':'0'}"/></w:rPr><w:t xml:space="preserve">${text}</w:t></w:r>`;
const rich=()=>run('BOLD',true)+run(' ')+run('ITALIC',false,true)+run(' tail');
function doc(fast){const parts=unzipSync(readFileSync('public/templates/nieuw.docx'));parts['word/document.xml']=strToU8(strFromU8(parts['word/document.xml']).replace(/<w:body>[\s\S]*?<w:sectPr/,'<w:body><w:p>'+run('CONTROL: ')+rich()+'</w:p>'+(fast===undefined?'':'<w:p>'+run('FAST: ')+fast+'</w:p>')+'<w:sectPr'));return zipSync(parts);}
test('fixture-specific direct-format control is recognized',()=>assertControl(readDocument(doc())));
test('fast plain-then-rich fixture is recognized',()=>assertFast(readDocument(doc(run(TEXT)+rich()))));
test('actual bug shape with both fast contributions plain is rejected',()=>assert.throws(()=>assertFast(readDocument(doc(run(TEXT)+run(TEXT))))));
test('accidental rich formatting on the first plain contribution is rejected',()=>assert.throws(()=>assertFast(readDocument(doc(rich()+rich())))));
test('changed text is rejected even when formatting still looks rich',()=>assert.throws(()=>assertFast(readDocument(doc(run(TEXT)+rich()+run('extra'))))));
test('missing ordinary second paste is rejected',()=>assert.throws(()=>assertFast(readDocument(doc(run(TEXT))))));
test('hidden inline tab is rejected',()=>{const parts=unzipSync(doc(run(TEXT)+rich()));parts['word/document.xml']=strToU8(strFromU8(parts['word/document.xml']).replace('<w:t xml:space="preserve">CONTROL: </w:t>','<w:t xml:space="preserve">CONTROL: </w:t><w:tab/>'));assert.throws(()=>readDocument(zipSync(parts)));});
test('pending allocation rejects before any browser or output side effect',async()=>{let touched=false;await assert.rejects(()=>runWriter433({allocation:{executionApproved:false},browser:{newContext(){touched=true;throw Error('must not launch');}}}),/Disabled/);assert.equal(touched,false);});
