/** Explicit independent bodies first; unknown table UI route last, with no duplicate preflight. */
import assert from 'node:assert/strict';
export function validatePhases(phases,matrix){
 assert.deepEqual(phases.map(p=>[p.kind,!!p.preflight]),[['writer',true],['presentation',true],['writer',false]]);
 for(const phase of phases.slice(0,2)){
  assert(phase.preflight.kind===phase.kind&&phase.preflight.name==='preflight');
  assert(phase.cases.every(c=>c.kind===phase.kind&&c.name!=='preflight'&&c.name!=='table'));
 }
 assert.equal(phases[2].cases.length,1);assert(phases[2].cases[0].kind==='writer'&&phases[2].cases[0].name==='table');
 const all=phases.flatMap(p=>[...(p.preflight?[p.preflight]:[]),...p.cases]);
 assert.equal(all.length,matrix.length);assert.equal(new Set(all).size,matrix.length);
 assert(all.every(c=>matrix.includes(c)),'Every unchanged source case scheduled exactly once');
 return phases;
}
export function nativePhases(matrix){
 return validatePhases([
  {kind:'writer',preflight:matrix.find(c=>c.kind==='writer'&&c.name==='preflight'),cases:matrix.filter(c=>c.kind==='writer'&&c.name!=='preflight'&&c.name!=='table')},
  {kind:'presentation',preflight:matrix.find(c=>c.kind==='presentation'&&c.name==='preflight'),cases:matrix.filter(c=>c.kind==='presentation'&&c.name!=='preflight')},
  {kind:'writer',preflight:null,cases:matrix.filter(c=>c.kind==='writer'&&c.name==='table')}
 ],matrix);
}
