/** Passive mirror geometry is only a coordinate source; input hits the visible canvas. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {qualifySourceTree,chainProbe,qualifyChainObservation} from './chain.mjs';
export const recordPointer=`if(!window.__chord380PointerTrace){window.__chord380PointerTrace=[];for(const type of ['mousedown','mouseup','click'])window.addEventListener(type,e=>window.__chord380PointerTrace.push({type:e.type,trusted:e.isTrusted,button:e.button,x:e.clientX,y:e.clientY,target:e.target?.tagName,inGrid:!!e.target?.closest?.('[data-testid="xlsx-scroll"]')}),true)}`;
const modelBytes=readFileSync(new URL('./source-chain-model.json',import.meta.url));
assert.equal(createHash('sha256').update(modelBytes).digest('hex'),'a09566fa6a1beb6ea1756324e2c5a300963d063075d78d0346a9a6a39de06749','Exact root-reviewed source topology model');
export const sourceChain=qualifySourceTree(JSON.parse(modelBytes));
export const pointerProbe=chainProbe;
export function qualifyPointer(p,address,options={}){
 assert.equal(sourceChain.status,'SOURCE_CHAIN_ONLY');
 return qualifyChainObservation(p,address,options);
}
export function pointerActions({x,y}){
 assert(Number.isSafeInteger(x)&&Number.isSafeInteger(y)&&x>=0&&y>=0);
 return {actions:[{type:'pointer',id:'native-grid-pointer',parameters:{pointerType:'mouse'},actions:[{type:'pointerMove',duration:0,origin:'viewport',x,y},{type:'pointerDown',button:0},{type:'pointerUp',button:0}]}]};
}
