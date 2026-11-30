/** Order/coverage regressions only; no native driver, app, host or product acceptance. */
import assert from 'node:assert/strict';
import {nativePhases,validatePhases} from './phases.mjs';
const matrix=['writer','presentation'].flatMap(kind=>['word','punctuation','emoji','preflight'].map(name=>({kind,name}))).concat({kind:'writer',name:'table'});
const phases=nativePhases(matrix);assert.deepEqual(phases.map(p=>[p.kind,p.cases.map(c=>c.name)]),[['writer',['word','punctuation','emoji']],['presentation',['word','punctuation','emoji']],['writer',['table']]]);
assert.equal(phases.filter(p=>p.preflight).length,2);assert.equal(phases[2].preflight,null);
const copy=()=>phases.map(p=>({...p,cases:[...p.cases]}));
const tableTooSoon=copy();tableTooSoon[0].cases.push(tableTooSoon[2].cases.pop());assert.throws(()=>validatePhases(tableTooSoon,matrix));
const earlyTable=copy();[earlyTable[0],earlyTable[2]]=[earlyTable[2],earlyTable[0]];assert.throws(()=>validatePhases(earlyTable,matrix));
const duplicatePreflight=copy();duplicatePreflight[2].preflight=phases[0].preflight;assert.throws(()=>validatePhases(duplicatePreflight,matrix));
const missingPresentation=copy();missingPresentation[1].cases.pop();assert.throws(()=>validatePhases(missingPresentation,matrix));
const duplicateCase=copy();duplicateCase[1].cases[1]=duplicateCase[1].cases[0];assert.throws(()=>validatePhases(duplicateCase,matrix));
const substituted=copy();substituted[0].cases[0]={...substituted[0].cases[0]};assert.throws(()=>validatePhases(substituted,matrix));
const afterTable=copy();afterTable[2].cases.push(matrix[0]);assert.throws(()=>validatePhases(afterTable,matrix));
console.log(JSON.stringify({status:'PASS pure phase ordering only',writerBodyThenPresentationBodyThenFreshWriterTable:true,eachCaseExactlyOnce:true,exactlyTwoPreflights:true,rejected:['earlyTable','tableBeforePresentation','duplicatePreflight','missingPresentation','duplicateCase','substitutedSource','caseAfterTable'],nativeExecuted:false}));
