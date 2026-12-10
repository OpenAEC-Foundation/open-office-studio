/** Offline audit only: existing proof files, independent XML reader, no app/browser imports. */
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import vm from 'node:vm';
import ts from 'typescript';
import {DOMParser} from '@xmldom/xmldom';
import {unzipSync,strFromU8} from 'fflate';
const [base,destination]=process.argv.slice(2);assert(base&&destination,'Pass existing unpacked fix-round-browser directory and output JSON');
const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main',pin='d4ae9aeb17d2790354eb8b9be82d47a86e98cd5c',sha=b=>createHash('sha256').update(b).digest('hex');
const all=(n,name)=>Array.from(n.getElementsByTagNameNS(W,name));
const element=(n,name)=>Array.from(n.childNodes).find(c=>c.nodeType===1&&c.namespaceURI===W&&c.localName===name);
const enabled=(n,name)=>{const p=element(n,'rPr'),x=p&&element(p,name);return Boolean(x&&!['0','false','off'].includes(x.getAttributeNS(W,'val')));};
const shape=paragraphs=>paragraphs.map(p=>({text:p.text,bold:p.bold,italic:p.italic}));
function parse(bytes){
  const zip=unzipSync(bytes),xml=strFromU8(zip['word/document.xml']),doc=new DOMParser().parseFromString(xml,'application/xml'),body=all(doc,'body')[0];assert(body);
  const paragraphs=all(body,'p').map(p=>{let text='',bold=[],italic=[];for(const r of all(p,'r')){const t=all(r,'t').map(n=>n.textContent).join('');for(let i=0;i<t.length;i++){if(enabled(r,'b'))bold.push(text.length+i);if(enabled(r,'i'))italic.push(text.length+i);}text+=t;}return {text,length:text.length,bold,italic};});
  const styles=new DOMParser().parseFromString(strFromU8(zip['word/styles.xml']),'application/xml');
  const defaultRun=all(styles,'rPrDefault')[0],normal=all(styles,'style').find(s=>s.getAttributeNS(W,'styleId')==='Normal');
  const rStyles=all(body,'rStyle').map(s=>s.getAttributeNS(W,'val')),pStyles=all(body,'pStyle').map(s=>s.getAttributeNS(W,'val'));
  assert.deepEqual(rStyles,[]);assert(pStyles.every(s=>s==='Normal'));assert.equal(all(defaultRun,'b').length+all(defaultRun,'i').length+all(normal,'b').length+all(normal,'i').length,0);
  const controls=Object.fromEntries(['tbl','tab','br','cr','fldChar','instrText','drawing','del','ins'].map(name=>[name,all(body,name).length]));assert(Object.values(controls).every(n=>n===0));
  return {paragraphs,controls,styleInheritance:'No run-style references; paragraph styles absent/Normal; docDefaults/Normal have no bold/italic',documentXmlSha256:sha(Buffer.from(xml))};
}
const control={text:'CONTROL: BOLD ITALIC tail',bold:[9,10,11,12],italic:[14,15,16,17,18,19]},prefix={text:'CONTROL: ',bold:[],italic:[]},fastPrefix={text:'FAST: ',bold:[],italic:[]};
const fastGood={text:'FAST: BOLD ITALIC tailBOLD ITALIC tail',bold:[22,23,24,25],italic:[27,28,29,30,31,32]};
const fastMisplaced={text:fastGood.text,bold:[6,7,8,9,10],italic:[11,12,13,14,15,16,17]};
const summary={applicationPin:pin,applicationTree:'90c6b16b8f63476bc761d431478e44e867229948',qaWrapperPin:'41522529',caseSha256:'a9e79c045625db0c8d2eace73710d6979e82977a777d9d18c7e8001eacbe322a',producer:{run:48527828777,attempt:1,linuxJob:149087128331,artifact:16395513048,bytes:1416920,sha256:'96aec02e7c820cf4285c436477fa64286affa68e8c15493b00c566e744eafff2',wholeArchiveVerification:'Root full-download/CRC/SHA reused; auditor reads existing extracted files only'},routes:{},originalEvidenceUnmodified:true};
for(const route of ['root','hosted']){
  const dir=path.join(base,route+'-writer433'),reportRaw=fs.readFileSync(path.join(dir,'case/report.json')),r=JSON.parse(reportRaw),outerRaw=fs.readFileSync(path.join(dir,'report.json')),outer=JSON.parse(outerRaw);
  assert.equal(outer.source,pin);assert.equal(r.allocation.source,pin);assert.equal(r.allocation.tree,summary.applicationTree);assert.equal(r.allocation.reference,`48527828777/1/${route}`);
  const files={},proofHashes={'case/report.json':sha(reportRaw),'report.json':sha(outerRaw)};
  const actualNames=fs.readdirSync(path.join(dir,'case')).filter(n=>n.endsWith('.docx')).sort();assert.deepEqual(actualNames,r.files.map(f=>f.name).sort());
  for(const entry of r.files){const raw=fs.readFileSync(path.join(dir,'case',entry.name));assert.equal(sha(raw),entry.sha256);proofHashes['case/'+entry.name]=sha(raw);files[entry.name]={bytes:raw.length,sha256:sha(raw),...parse(raw)};}
  const doc=name=>shape(files[name].paragraphs);
  assert.deepEqual(doc('control-prefix.docx'),[prefix]);assert.deepEqual(doc('control.docx'),[control]);assert.deepEqual(doc('fast-prefix.docx'),[control,fastPrefix]);
  const events=r.inputEvents,keys=events.filter(e=>e.kind==='keydown'&&e.code==='KeyV'&&(e.ctrl||e.meta)),pastes=events.filter(e=>e.kind==='paste');assert.equal(keys.length,3);assert.equal(pastes.length,3);assert.deepEqual(keys.map(e=>e.plain),[false,true,false]);assert(pastes.every(e=>e.trusted&&e.focus.editor&&e.focus.story==='body'&&e.target.editor));assert(keys.every(e=>e.trusted&&e.ctrl&&!e.meta));
  assert.deepEqual(pastes.map(e=>e.types),[['text/plain','text/html'],['text/plain'],['text/plain','text/html']]);assert(pastes.every(e=>e.plainText==='BOLD ITALIC tail'));assert.equal(pastes[1].html,'');assert(pastes[0].html.includes('<b>BOLD</b> <i>ITALIC</i>')&&pastes[2].html.includes('<b>BOLD</b> <i>ITALIC</i>'));
  const gap=keys[2].at-keys[1].at;assert.equal(gap,r.chordGapMs);assert(gap>0&&gap<1500);assert(r.focusWitnesses.every(e=>e.tag==='TEXTAREA'&&e.editor&&e.story==='body'&&e.readOnly===false));
  const stages=r.stages,stage=n=>{const s=stages.find(s=>s.name===n);assert(s,n);return s.wallMs;};assert(stage('save:control-prefix:retained')<=stage('control:prefixVerified'));assert(stage('save:fast-prefix:retained')<=stage('fast:prefixVerified'));assert(stage('fast:prefixVerified')<keys[1].wallMs);assert(pastes[2].wallMs<=stage('save:fast:retained'));
  for(const name of fs.readdirSync(path.join(dir,'case')).filter(n=>n.endsWith('.png'))){const raw=fs.readFileSync(path.join(dir,'case',name));assert.equal(raw.subarray(1,4).toString(),'PNG');proofHashes['case/'+name]=sha(raw);}
  assert.deepEqual(r.cleanup.errors,[]);assert.equal(r.cleanup.contextsClosed,true);assert.equal(outer.cleanup.browser,true);assert.equal(outer.cleanup.server,true);assert.deepEqual(r.networkAttempts,[]);assert.deepEqual(r.pageErrors,[]);assert.deepEqual(outer.denied,[]);
  if(route==='root'){
    assert.equal(r.status,'passed');assert.equal(outer.passed,true);assert.equal(actualNames.length,7);assert.deepEqual(doc('fast.docx'),[control,fastGood]);assert.deepEqual(doc('undo.docx'),[control,fastPrefix]);assert.deepEqual(doc('redo.docx'),doc('fast.docx'));assert.deepEqual(doc('reopened.docx'),doc('fast.docx'));assert.equal(files['undo.docx'].sha256,files['fast-prefix.docx'].sha256);assert.equal(files['redo.docx'].sha256,files['fast.docx'].sha256);
  }else{
    assert.equal(r.status,'failed');assert.equal(outer.passed,false);assert.equal(actualNames.length,4);assert.deepEqual(doc('fast.docx'),[control,fastMisplaced]);assert(stage('save:fast:retained')<stage('failure'));assert(r.error.includes('Prefix/plain contribution must stay plain'));
  }
  summary.routes[route]={status:r.status,files,proofHashes,chordGapMs:gap,clipboardReadback:r.clipboardReadback,keyAndPasteEvents:events.filter(e=>pastes.includes(e)||keys.includes(e)),stages:r.stages,allFocusWitnessesEditableBody:true,elapsedMs:r.finishedAtMs-r.startedAtMs,cleanup:{contexts:true,browser:true,server:true,noPageErrors:true,noDeniedNetwork:true},historyAndFreshContext:route==='root'?'PASS: undo returns exact fast-prefix bytes, redo restores exact fast bytes, reopened has identical text/style projection':'NOT_RUN: stopped on retained fast DOCX mismatch',receiptSha256:r.allocation.receiptSha256};
}
// Compare the actual locked application's pure mapper to the observed wrong range.
const source=execFileSync('git',['show',pin+':src/tekst/bewerken/plakopties.ts'],{encoding:'utf8'}),exports={};vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ESNext}}).outputText,{exports,require:()=>({})});
const lastPaste=summary.routes.hosted.keyAndPasteEvents.filter(e=>e.kind==='paste').at(-1),mapped=exports.koppelOpmaak('BOLD ITALIC tailBOLD ITALIC tail',exports.leesHtml(lastPaste.html));
const model=JSON.parse(JSON.stringify({text:fastGood.text,bold:mapped.flatMap((s,i)=>s?.bold===true?[6+i]:[]),italic:mapped.flatMap((s,i)=>s?.italic===true?[6+i]:[])}));assert.deepEqual(model,fastMisplaced);
summary.sourceComparison={mapperCanonicalSha256:sha(Buffer.from(source)),hypothesis:'ordinary rich mapping starts at second-paragraph offset6 (before both contributions), not correct offset22',allHostedCharacterStylesMatchHypothesis:true,internalFlagOrSelectionObserved:false,conclusion:'Hosted failure is compatible with misplaced formatting range (#435 family); distinct from old #433 both-plain result. No definitive causal equivalence/flag diagnosis from these DOM-only receipts.'};
summary.visualAudit={root:['after-fast-redo.png and reopened.png: first contribution visibly plain, second bold/italic; control retained'],hosted:['failure.png: first contribution visibly bold/italic, second plain; control retained']};
summary.limitations=['Linux root route only is bounded browser PASS, not Windows/macOS/native acceptance','Hosted Undo/Redo/fresh-context remain NOT_RUN','No product or test-driver change; no browser, clipboard, host, GET or retry','Independent XML reader checks the known fixture direct formatting and controls, not arbitrary DOCX fidelity','Earlier audit prose said24 characters; CONTROL paragraph is25 (9prefix+16clipboard). Actual saved arrays were compared in full.'];
fs.writeFileSync(destination,JSON.stringify(summary,null,2)+'\n');console.log(JSON.stringify({root:'PASS',hosted:'FAIL: first contribution rich, second plain',rootFiles:7,hostedFiles:4,rootGap:summary.routes.root.chordGapMs,hostedGap:summary.routes.hosted.chordGapMs,wholeArchiveVerification:summary.producer.wholeArchiveVerification,outputSha256:sha(fs.readFileSync(destination))}));
