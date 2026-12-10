import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import ts from 'typescript';
import {strFromU8,strToU8,unzipSync,zipSync} from 'fflate';
import {TEXT,readDocument,assertControl,assertFast,assertPrefix,documentBoundaryShortcuts,runWriter433} from './case.mjs';
const run=(text,bold=false,italic=false)=>`<w:r><w:rPr><w:b w:val="${bold?'1':'0'}"/><w:i w:val="${italic?'1':'0'}"/></w:rPr><w:t xml:space="preserve">${text}</w:t></w:r>`;
const rich=()=>run('BOLD',true)+run(' ')+run('ITALIC',false,true)+run(' tail');
function contents(body){const parts=unzipSync(readFileSync('public/templates/nieuw.docx'));parts['word/document.xml']=strToU8(strFromU8(parts['word/document.xml']).replace(/<w:body>[\s\S]*?<w:sectPr/,'<w:body>'+body+'<w:sectPr'));return zipSync(parts);}
function doc(fast){return contents('<w:p>'+run('CONTROL: ')+rich()+'</w:p>'+(fast===undefined?'':'<w:p>'+run('FAST: ')+fast+'</w:p>'));}
test('fixture-specific direct-format control is recognized',()=>assertControl(readDocument(doc())));
test('fast plain-then-rich fixture is recognized',()=>assertFast(readDocument(doc(run(TEXT)+rich()))));
test('actual bug shape with both fast contributions plain is rejected',()=>assert.throws(()=>assertFast(readDocument(doc(run(TEXT)+run(TEXT))))));
test('accidental rich formatting on the first plain contribution is rejected',()=>assert.throws(()=>assertFast(readDocument(doc(rich()+rich())))));
test('changed text is rejected even when formatting still looks rich',()=>assert.throws(()=>assertFast(readDocument(doc(run(TEXT)+rich()+run('extra'))))));
test('missing ordinary second paste is rejected',()=>assert.throws(()=>assertFast(readDocument(doc(run(TEXT))))));
test('hidden inline tab is rejected',()=>{const parts=unzipSync(doc(run(TEXT)+rich()));parts['word/document.xml']=strToU8(strFromU8(parts['word/document.xml']).replace('<w:t xml:space="preserve">CONTROL: </w:t>','<w:t xml:space="preserve">CONTROL: </w:t><w:tab/>'));assert.throws(()=>readDocument(zipSync(parts)));});
test('pending allocation rejects before any browser or output side effect',async()=>{let touched=false;await assert.rejects(()=>runWriter433({allocation:{executionApproved:false},browser:{newContext(){touched=true;throw Error('must not launch');}}}),/Disabled/);assert.equal(touched,false);});
test('control prefix must be exactly persisted and plain',()=>assertPrefix(readDocument(contents('<w:p>'+run('CONTROL: ')+'</w:p>')),'control'));
test('fast prefix retains the exact rich control and plain second prefix',()=>assertPrefix(readDocument(contents('<w:p>'+run('CONTROL: ')+rich()+'</w:p><w:p>'+run('FAST: ')+'</w:p>')),'fast'));
test('prefix checkpoint rejects premature paste content',()=>assert.throws(()=>assertPrefix(readDocument(doc()),'control')));
test('prefix checkpoint rejects leaked style on the prefix',()=>assert.throws(()=>assertPrefix(readDocument(contents('<w:p>'+run('CONTROL: ',true)+'</w:p>')),'control')));
test('fast checkpoint rejects a shortened prefix or changed control',()=>{assert.throws(()=>assertPrefix(readDocument(contents('<w:p>'+run('CONTROL: ')+rich()+'</w:p><w:p>'+run('FAST:')+'</w:p>')),'fast'));assert.throws(()=>assertPrefix(readDocument(contents('<w:p>'+run('CONTROL: '+TEXT)+'</w:p><w:p>'+run('FAST: ')+'</w:p>')),'fast'));});
test('control rejects the original misplaced prefix style even if pasted text is rich',()=>assert.throws(()=>assertControl(readDocument(contents('<w:p>'+run('CONTROL: ',false,true)+rich()+'</w:p>')))));
test('original start0 mapping failure is rejected without changing its acceptance criteria',()=>assert.throws(()=>assertControl(readDocument(contents('<w:p>'+run('C',false,true)+run('ONTROL:')+run(' ',false,true)+run('BOLD')+run(' ',false,true)+run('ITALIC')+run(' ',false,true)+run('tail')+'</w:p>')))));

test('Mac document-boundary chords match the actual locked input adapter',()=>{
  const witness=JSON.parse(readFileSync(new URL('./navigation-source.json',import.meta.url))),raw=readFileSync(witness.file);
  assert.equal(createHash('sha256').update(raw).digest('hex'),witness.sha256);
  const source=raw.toString(),ast=ts.createSourceFile('adapter.mjs',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
  const decoder=ast.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text==='pr');let selectAll;
  for(const statement of ast.statements)if(ts.isVariableStatement(statement))for(const d of statement.declarationList.declarations)if(d.name.getText(ast)==='zr')selectAll=d.initializer.getText(ast);
  assert(decoder&&selectAll);const decode=vm.runInNewContext('const zr='+selectAll+';'+decoder.getText(ast)+';pr');
  const keys=documentBoundaryShortcuts('darwin');assert.deepEqual(keys,{start:'Meta+ArrowUp',end:'Meta+ArrowDown'});
  for(const [key,direction] of [['ArrowUp','backward'],['ArrowDown','forward']]){
    const result=decode({source:'keydown',eventId:1,key,meta:true,ctrl:false,shift:false,alt:false},{composing:false,lastHandledEventId:null,trailingCompositionText:null});
    assert.deepEqual(JSON.parse(JSON.stringify(result.intents)),[{kind:'navigate',payload:{unit:'document-boundary',direction,extend:false}}]);assert.equal(result.preventDefault,true);
  }
});
test('Windows/Linux keep their established document-boundary chords',()=>{for(const platform of ['win32','linux'])assert.deepEqual(documentBoundaryShortcuts(platform),{start:'Control+Home',end:'Control+End'});});
