/** Pure fixtures/actual dispatch function only, never runtime acceptance. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {zipSync,unzipSync,strFromU8,strToU8} from 'fflate';
import {TEXT,HTML,qualifyFixture,inspectDocx,assertPlain,assertRich} from './oracle.mjs';
import {runWriterPasteOptions} from './consumer.mjs';
const template=fs.readFileSync('public/templates/nieuw.docx'),destination=qualifyFixture(template);
function run(text,{bold=false,italic=false,font='Cambria',size=22}={}){return `<w:r><w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}"/><w:sz w:val="${size}"/><w:b w:val="${bold?'1':'0'}"/><w:i w:val="${italic?'1':'0'}"/></w:rPr><w:t xml:space="preserve">${text}</w:t></w:r>`;}
function doc(body){const z=unzipSync(template);z['word/document.xml']=strToU8(strFromU8(z['word/document.xml']).replace(/<w:body>[\s\S]*?<w:sectPr/,'<w:body>'+body+'<w:sectPr'));return zipSync(z);}
const plain=()=>doc('<w:p>'+run(TEXT)+'</w:p>');
const rich=()=>doc('<w:p>'+run('BOLD',{bold:true,font:'Courier New',size:40})+run(' ',{font:'Courier New',size:40})+run('ITALIC',{italic:true,font:'Courier New',size:40})+run(' tail',{font:'Courier New',size:40})+'</w:p>');
test('real C2 empty fixture resolves Normal Cambria11 independently',()=>assert.deepEqual(destination,{bold:false,italic:false,fontAscii:'Cambria',fontHAnsi:'Cambria',halfPoints:22}));
test('exact destination-normal synthetic result is accepted',()=>assertPlain(inspectDocx(plain()),destination));
test('independent source-rich synthetic control is accepted',()=>assertRich(inspectDocx(rich())));
test('retained bold is rejected',()=>assert.throws(()=>assertPlain(inspectDocx(doc('<w:p>'+run(TEXT,{bold:true})+'</w:p>')),destination)));
test('retained italic is rejected',()=>assert.throws(()=>assertPlain(inspectDocx(doc('<w:p>'+run(TEXT,{italic:true})+'</w:p>')),destination)));
test('source-font leak without bold/italic is rejected',()=>assert.throws(()=>assertPlain(inspectDocx(doc('<w:p>'+run(TEXT,{font:'Courier New'})+'</w:p>')),destination)));
test('source-size leak without bold/italic is rejected',()=>assert.throws(()=>assertPlain(inspectDocx(doc('<w:p>'+run(TEXT,{size:40})+'</w:p>')),destination)));
test('plain control cannot masquerade as default rich preservation',()=>assert.throws(()=>assertRich(inspectDocx(plain()))));
test('prefix, missing content and duplicate paste are rejected',()=>{for(const t of ['PREFIX: '+TEXT,'BOLD',TEXT+TEXT])assert.throws(()=>assertPlain(inspectDocx(doc('<w:p>'+run(t)+'</w:p>')),destination));});
test('second paragraph is rejected',()=>assert.throws(()=>assertPlain(inspectDocx(doc('<w:p>'+run(TEXT)+'</w:p><w:p/>')),destination)));
test('hidden inline tab and break are rejected',()=>{for(const control of ['tab','br'])assert.throws(()=>inspectDocx(doc('<w:p>'+run(TEXT).replace('</w:r>',`<w:${control}/></w:r>`)+'</w:p>')));});
test('inherited Normal bold is not ignored',()=>{const z=unzipSync(doc('<w:p><w:r><w:t>'+TEXT+'</w:t></w:r></w:p>'));z['word/styles.xml']=strToU8(strFromU8(z['word/styles.xml']).replace('<w:name w:val="Normal"/>','<w:name w:val="Normal"/><w:rPr><w:b/></w:rPr>'));assert.throws(()=>assertPlain(inspectDocx(zipSync(z)),destination));});
test('missing theme or duplicate Normal definition cannot qualify a fixture',()=>{const z=unzipSync(template);delete z['word/theme/theme1.xml'];assert.throws(()=>qualifyFixture(zipSync(z)));const other=unzipSync(template);other['word/styles.xml']=strToU8(strFromU8(other['word/styles.xml']).replace('</w:styles>','<w:style w:styleId="Normal"/></w:styles>'));assert.throws(()=>qualifyFixture(zipSync(other)));});
test('pending allocation rejects before browser/output side effects',async()=>{let touched=false;await assert.rejects(()=>runWriterPasteOptions({allocation:{executionApproved:false},browser:{newContext(){touched=true;}}}),/Disabled/);assert.equal(touched,false);});

function actualChoice(session){
  const file='src/tekst/bewerken/TekstBewerken.tsx',text=fs.readFileSync(file,'utf8'),ast=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let fn;
  const visit=n=>{if(ts.isFunctionDeclaration(n)&&n.name?.text==='kiesPlakoptie')fn=n;ts.forEachChild(n,visit);};visit(ast);assert(fn);
  const calls=[],states=[];let focused=0;const api={focus(){focused++;}},exports=vm.runInNewContext(ts.transpileModule('('+fn.getText(ast)+')',{compilerOptions:{target:ts.ScriptTarget.ESNext}}).outputText,{recent:{current:{plak:session}},api:()=>api,pasPlakkeuzeToe:(...args)=>{calls.push(args);return true;},setPlak:s=>states.push(s),melding:e=>{throw e;}});
  return {choose:exports,calls,states,focused:()=>focused,api};
}
test('actual C2 choice function dispatches tekst and retains the actual session/basis',()=>{const session={keuze:'behouden',basis:{delta:{bold:false,italic:false}}},a=actualChoice(session);a.choose('tekst');assert.equal(a.calls.length,1);assert.equal(a.calls[0][0],a.api);assert.equal(a.calls[0][1],session);assert.equal(a.calls[0][2],'tekst');assert.equal(a.states[0].keuze,'tekst');assert.equal(a.focused(),1);});
test('actual choice without paste session does not invent an action',()=>{const a=actualChoice(null);a.choose('tekst');assert.equal(a.calls.length,0);assert.equal(a.states.length,0);assert.equal(a.focused(),0);});
test('UI names and mode mapping are qualified from actual C2 source',()=>{
  const lang=JSON.parse(fs.readFileSync('src/i18n/locales/en/writer.json'));assert.equal(lang.editing.paste.button,'Paste Options');assert.equal(lang.editing.paste.textOnly,'Keep Text Only');
  const options=fs.readFileSync('src/tekst/menu/Plakopties.tsx','utf8'),choices=fs.readFileSync('src/tekst/bewerken/plakopties.ts','utf8');assert(options.includes('role="menuitemradio"')&&options.includes('kies(keuze)')&&options.includes('className="tekst-plakopties-knop"'));assert(choices.includes('{ keuze: "tekst", sleutel: "textOnly" }'));assert(HTML.includes('Courier New'));
});
