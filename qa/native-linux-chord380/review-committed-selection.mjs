/** Actual historical false-pass and independent committed UI-selection controls. */
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {UI_SOURCE,readinessProbe} from './readiness.mjs';
import {fixture} from './review-fields.mjs';
const meta=JSON.parse(readFileSync(new URL('./committed-selection-source.json',import.meta.url)));
assert.equal(meta.commit,UI_SOURCE.commit);
for(const pin of meta.inputs){const b=execFileSync('git',['show',meta.commit+':'+pin.path]);assert.equal(b.length,pin.bytes);assert.equal(createHash('sha256').update(b).digest('hex'),pin.sha256);}
const get=(commit,path)=>execFileSync('git',['show',commit+':qa/native-linux-chord380/'+path],{encoding:'utf8'});
const old=get('77e70b4b0e57c65584f5f1ea478ddd55fd92b3aa','fields.mjs').replace("from './readiness.mjs'","from '"+new URL('./readiness.mjs',import.meta.url).href+"'");
const historical=await import('data:text/javascript;base64,'+Buffer.from(old).toString('base64'));
let body=get('77e70b4b0e57c65584f5f1ea478ddd55fd92b3aa','review-fields.mjs');body=body.slice(body.indexOf('const expected='),body.indexOf('\nconst nav=fixture()'));
body=body.replace("new URL('./review-readiness.mjs',import.meta.url)",JSON.stringify(fileURLToPath(new URL('./review-readiness.mjs',import.meta.url))));
body=body.replace("if(d.document.activeElement===d.name){selected=d.name.value.toUpperCase();d.name.value=selected;d.formula.value=store.get(selected)??'';}","if(d.document.activeElement===d.name){if(!options.deferNameEnter){selected=d.name.value.toUpperCase();d.name.value=selected;d.formula.value=store.get(selected)??'';}}");
body=body.replace('d.document.activeElement=span;',"if(!(options.deferNameEnter&&d.document.activeElement===d.name))d.document.activeElement=span;");
body=body.replace('get probes(){return probes;}','get actualSelected(){return selected;},get probes(){return probes;}');
const context=vm.createContext({vm,assert,readFileSync,UI_SOURCE,readinessProbe,...historical,structuredClone,AbortController,JSON});
const prior=vm.runInContext(body+';fixture({deferNameEnter:true})',context);await prior.fields.navigate('H1');assert.equal(prior.actualSelected,'A1');assert.equal(prior.d.name.value,'H1');assert.equal(prior.events.length,4);assert.equal(prior.report.steps.findLast(v=>v.fieldReadback).fieldReadback.status,'read-only-verified');
// Current actual operator must not proceed to formula input on a pending draft.
const pending=fixture({deferNameEnter:true});await assert.rejects(pending.fields.edit('H1','QA380_PREFLIGHT'),/deadline/);assert.equal(pending.actualSelected,'A1');assert.equal(pending.d.name.value,'H1');assert.equal(pending.events.length,4);assert.equal(pending.clocks.length,1);const proof=pending.report.steps.findLast(v=>v.fieldReadback).fieldReadback;assert.equal(proof.status,'failed');assert.equal(proof.last.snapshot.nameboxDraft,'H1');assert.notEqual(proof.last.snapshot.committedSelection.address,'H1');
const late=fixture({deferNameEnter:true,commitAfterPolls:5});await late.fields.navigate('H1');assert.equal(late.actualSelected,'H1');assert.equal(late.events.length,4);assert.equal(late.clocks.length,1);const read=late.report.steps.findLast(v=>v.fieldReadback).fieldReadback;assert.equal(read.last.snapshot.committedSelection.address,'H1');assert(read.last.snapshot.committedSelection.focused);assert(late.clock<late.clocks[0].deadline);
const mutations={
 wrongSheet:d=>d.sheet.attrs['data-oos-blad']='1',multipleSheets:(d,N)=>d.host.append(new N('button',{'data-oos-blad':'0','aria-selected':'true'})),missingSheet:d=>delete d.sheet.attrs['aria-selected'],
 wrongGrid:d=>d.grid.attrs.role='other',duplicateGrid:(d,N)=>d.host.append(new N('div',{'data-testid':'xlsx-scroll',role:'grid'})),wrongPane:d=>d.grid.attrs.class='office-tabpaneel',
 wrongCellTag:d=>d.span.tagName='DIV',wrongCellRole:d=>d.span.attrs.role='other',wrongSelected:d=>d.span.attrs['aria-selected']='false',duplicateCell:(d,N)=>d.row.append(new N('span',{'data-oos-rastercel':'true','aria-selected':'true'})),
 wrongId:d=>d.group.attrs.id='other-rijen',wrongGroupRole:d=>d.group.attrs.role='other',wrongRowRole:d=>d.row.attrs.role='other',wrongColIndex:d=>d.span.attrs['aria-colindex']='999',wrongRowIndex:d=>d.row.attrs['aria-rowindex']='999',wrongSticky:d=>d.wrapper.style.position='relative',zeroMirror:d=>d.span.box.width=0,notFocusableMirror:d=>d.span.tabIndex=0,
};
for(const [name,mutate]of Object.entries(mutations)){const f=fixture({beforeProbe:({d,Node})=>mutate(d,Node)});await assert.rejects(f.fields.navigate('H1'),undefined,name);assert.equal(f.events.length,4,name+' must not reissue navigation');}
console.log(JSON.stringify({status:'PASS_ACTUAL_COMMITTED_SELECTION_OFFLINE',historical77DraftFalsePassReproduced:true,currentDraftDoesNotPermitFormulaInput:true,lateCommitWithoutNewInput:true,sourcePins:meta.inputs.length,selectionSourceNegatives:Object.keys(mutations).length,existingClockUnchanged:true,nativeExecuted:false}));
