/** Pure actual-source SVG oracle checks, no product import or native renderer. */
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {qualifyGeometry} from './geometry.mjs';
const historical=JSON.parse(execFileSync('git',['show','444ff032:docs/tests/windows-c2-combination-20261130/attempt-46426951641/outcome.json'],{encoding:'utf8'})).chordScope.result;
function value(g){return {...g,stroke:'#000000',objectId:'3',className:'rekenblad-tekenobject',visible:true,bounds:{x:120,y:220,width:80,height:78},pathBounds:{x:120,y:220,width:79,height:77}};}
assert(qualifyGeometry(value(historical.beforeGeometry)));assert(qualifyGeometry(value(historical.reopenedGeometry)));
for(const change of [{objectId:'other'},{className:'is-onbekend'},{visible:false},{fill:'#000000'},{d:'M 0 0 L 10 0 L 10 10 Z'},{d:historical.beforeGeometry.d.replace('0 1 1','0 0 1')},{viewBox:'0 0 1 1'},{length:0},{bounds:{width:0,height:0}},{pathBounds:{width:0,height:0}}])assert.throws(()=>qualifyGeometry({...value(historical.beforeGeometry),...change}));
console.log(JSON.stringify({status:'PASS pure geometry oracle',twoActualHistoricalPaths:true,rejectHiddenPlaceholderRectangleWrongArcColorAndDimensions:true,nativeLinuxExecuted:false}));
