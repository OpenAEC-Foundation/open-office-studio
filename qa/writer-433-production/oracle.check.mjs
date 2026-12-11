import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import ts from 'typescript';
import {strFromU8,strToU8,unzipSync,zipSync} from 'fflate';
import {TEXT,readDocument,assertControl,assertFast,qualifyDelivery,pasteShortcuts,documentBoundaryShortcuts,runWriter433} from './case.mjs';
import {macPlainPacket,MAC_PLAIN_COMMAND} from './mac-input.mjs';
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

// Synthetic classifier controls only; these objects are never dispatched to a page.
function delivered(platform='win32'){
  const owner={tag:'TEXTAREA',editor:true,story:'body'},log=[];
  for(let i=0;i<3;i++){
    log.push({kind:'keydown',code:'KeyV',at:10+i*50,plain:i===1,ctrl:platform!=='darwin',meta:platform==='darwin',alt:platform==='darwin'&&i===1,trusted:true,target:owner,focus:owner});
    log.push({kind:'paste',at:11+i*50,types:i===1?['text/plain']:['text/plain','text/html'],plainText:TEXT,html:i===1?'':'<p><b>BOLD</b> <i>ITALIC</i> tail</p>',trusted:true,target:owner,focus:owner});
  }return structuredClone(log);
}
test('Windows/Linux require three actual delivery records in command order',()=>{for(const os of ['win32','linux'])assert.deepEqual(qualifyDelivery(delivered(os),os),{pasteCount:3,qualified:true,chordGapMs:50,writerIntentCoverage:true});});
test('original actual Mac Q3 three-key/two-paste log is not accepted as two delivered pastes',()=>{const r=JSON.parse(readFileSync(new URL('./mac-q3-observed.json',import.meta.url)));assert(r.originalEventLogLength<r.eventCapacity);assert.throws(()=>qualifyDelivery(r.events,'darwin'),e=>e.code==='DELIVERY_NOT_QUALIFIED');});
test('untrusted synthetic runtime paste records would be rejected',()=>{const log=delivered();log[3].trusted=false;assert.throws(()=>qualifyDelivery(log,'win32'));});
test('plain command delivering HTML is not accepted as plain',()=>{const log=delivered();log[3].types.push('text/html');log[3].html='<b>BOLD</b>';assert.throws(()=>qualifyDelivery(log,'win32'));});
test('wrong body ownership is not delivery qualification',()=>{const log=delivered();log[3].focus.story='header';assert.throws(()=>qualifyDelivery(log,'win32'));});
test('wrong ordinary rich MIME contents are rejected',()=>{const log=delivered();log[5].html='';assert.throws(()=>qualifyDelivery(log,'win32'));});
test('missing ordinary second paste remains unqualified',()=>{const log=delivered().slice(0,-1);assert.throws(()=>qualifyDelivery(log,'win32'));});
test('1500ms gap does not satisfy the fast-pair contract',()=>{const log=delivered();log[4].at=log[2].at+1500;assert.throws(()=>qualifyDelivery(log,'win32'));});
test('Mac native-chord classifier distinguishes semantics from Writer intent coverage',()=>{assert.equal(pasteShortcuts('darwin').plain,'Meta+Alt+Shift+v');assert.deepEqual(qualifyDelivery(delivered('darwin'),'darwin'),{pasteCount:3,qualified:true,chordGapMs:50,writerIntentCoverage:false});});
test('Mac ordinary unqualified ShiftMetaV is not silently relabelled as native plain delivery',()=>{const log=delivered('darwin');log[2].alt=false;assert.throws(()=>qualifyDelivery(log,'darwin'));});
test('observer truncation cannot qualify successful delivery',()=>{const log=delivered();while(log.length<200)log.push({kind:'other'});assert.throws(()=>qualifyDelivery(log,'win32'));});
test('out-of-order event receipts do not qualify delivery',()=>{const log=delivered();log[3].at=0;assert.throws(()=>qualifyDelivery(log,'win32'));});
test('locked Playwright Mac key-command table cannot silently supply an absent plain shortcut',()=>{
  const witness=JSON.parse(readFileSync(new URL('./mac-source.json',import.meta.url))),raw=readFileSync(witness.file);assert.equal(createHash('sha256').update(raw).digest('hex'),witness.sha256);
  const s=raw.toString(),start=s.indexOf('macEditingCommands = {'),end=s.indexOf('\n    };',start);assert(start>=0&&end>start);
  const literal=s.slice(start+'macEditingCommands = '.length,end+6),commands=vm.runInNewContext('('+literal+')');
  assert.equal(commands['Meta+KeyV'],'paste:');assert.equal(commands['Shift+Meta+KeyV'],undefined);assert.equal(commands['Shift+Alt+Meta+KeyV'],undefined);
});
test('functional Mac packet has one public edit command and no Alt modifier',()=>{assert.equal(MAC_PLAIN_COMMAND,'PasteAndMatchStyle');assert.deepEqual(macPlainPacket('rawKeyDown'),{type:'rawKeyDown',modifiers:12,code:'KeyV',key:'V',windowsVirtualKeyCode:86,commands:['PasteAndMatchStyle']});assert.equal(macPlainPacket('keyUp').commands,undefined);assert.throws(()=>macPlainPacket('keyDown'));});
test('functional Mac delivery is separately classified and covers the real intent modifiers',()=>{const log=delivered('darwin');log[2].alt=false;assert.deepEqual(qualifyDelivery(log,'darwin','pair','cdp-edit-command'),{pasteCount:3,qualified:true,chordGapMs:50,writerIntentCoverage:true});assert.equal(pasteShortcuts('darwin','cdp-edit-command').physicalShortcutClaim,false);});
test('functional mode cannot accept native Option modifiers as intent coverage',()=>assert.throws(()=>qualifyDelivery(delivered('darwin'),'darwin','pair','cdp-edit-command')));
test('an unknown Mac mode is not a fallback',()=>assert.throws(()=>pasteShortcuts('darwin','unknown')));
