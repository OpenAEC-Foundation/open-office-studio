/** Source-treemodel controls only. All runtime observations below are synthetic. */
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {qualifySourceTree,qualifyChainObservation,chainProbe} from './chain.mjs';
const model=JSON.parse(await readFile(new URL('./source-chain-model.json',import.meta.url)));
const expected=qualifySourceTree(model),primary=m=>m.grids.find(g=>g.role==='grid'),wrapper=m=>primary(m).children[1];
const sourceMutants={
 vendorMismatch:m=>m.vendor.sha256='0'.repeat(64),transformMismatch:m=>m.finalTransformSha256='0'.repeat(64),
 missingGridRole:m=>primary(m).role=null,duplicateGrid:m=>m.grids.push(structuredClone(primary(m))),workerRoute:m=>primary(m).owner='Qi',
 wrongHandler:m=>primary(m).handlers.onMouseDown='other',
 directCanvasOldAssumption:m=>{primary(m).children[1]=wrapper(m).children[0];},
 missingSticky:m=>wrapper(m).style.position='relative',extraWrapper:m=>{const w=wrapper(m);primary(m).children[1]={tag:'div',children:[w],style:{position:'relative'}};},
 nestedCanvasInOverlay:m=>{const w=wrapper(m),c=w.children.shift();w.children.find(x=>x.testid==='xlsx-overlay-host').children.push(c);},
 duplicateCanvas:m=>wrapper(m).children.push(structuredClone(wrapper(m).children[0])),canvasNotFirst:m=>wrapper(m).children.reverse(),
 missingMirror:m=>wrapper(m).children=wrapper(m).children.filter(c=>c.role!=='rowgroup'),mirrorElsewhere:m=>{const w=wrapper(m),i=w.children.findIndex(c=>c.role==='rowgroup');primary(m).children.push(w.children.splice(i,1)[0]);},
 opaqueMirrorPointer:m=>wrapper(m).children.find(c=>c.role==='rowgroup').style.pointerEvents='auto',
};
for(const [name,mutate]of Object.entries(sourceMutants)){const m=structuredClone(model);mutate(m);assert.throws(()=>qualifySourceTree(m),undefined,name);}
const sig=(tag,style,extra={})=>({tag,style,connected:true,...extra});
const grid=sig('DIV',{position:'relative'},{role:'grid',testid:'xlsx-scroll',bounds:{x:38,y:244,width:1402,height:652}}),sticky=sig('DIV',{position:'sticky',top:'0px',left:'0px',width:'0px',height:'0px'}),canvas=sig('CANVAS',{position:'absolute',display:'block',top:'0px',left:'0px'},{bounds:grid.bounds});
const p={observedChain:true,address:'A1',nameBox:'A1',documentHasFocus:true,visibleGridCount:1,visibleHostCount:1,grid,gridChildCount:2,wrapper:sticky,wrapperCount:1,canvas,canvasCount:1,mirrorCount:1,mirror:{id:'grid-b0-r0-k0',connected:true,selected:'true',style:{opacity:'0',pointerEvents:'none'},bounds:{x:38,y:244,width:64,height:17.0625}},mirrorGroup:{role:'rowgroup',style:{position:'absolute',pointerEvents:'none'}},point:{x:70,y:252},viewport:{width:1440,height:950},relations:Object.fromEntries(['wrapperDirectGrid','canvasDirectWrapper','canvasFirstChild','canvasNearestGrid','mirrorNearestGrid','mirrorGroupSameWrapper','oneOwnHost'].map(k=>[k,true])),hit:{tag:'CANVAS',isExactPrimaryCanvas:true,visible:true},actualChain:[canvas,sticky,grid],focus:{gridOrIntendedCell:true},events:['mousedown','mouseup','click'].map(type=>({type,trusted:true,button:0,target:'CANVAS',inGrid:true,x:70,y:252}))};
assert.deepEqual(qualifyChainObservation(p,'A1'),p.point);assert.deepEqual(qualifyChainObservation(p,'A1',{afterClick:true}),p.point);
const runtimeMutants={
 noActualTrace:p=>delete p.observedChain,secondVisibleGrid:p=>p.visibleGridCount=2,anotherHost:p=>p.visibleHostCount=2,
 extraActualWrapper:p=>p.actualChain.splice(1,0,sig('DIV',{position:'relative'})),wrongNearestGrid:p=>p.relations.canvasNearestGrid=false,
 wrongMirrorGrid:p=>p.relations.mirrorNearestGrid=false,mirrorDifferentWrapper:p=>p.relations.mirrorGroupSameWrapper=false,
 genericContainsOnly:p=>p.relations={contains:true},chartCanvas:p=>{p.hit.isExactPrimaryCanvas=false;p.relations.canvasDirectWrapper=false;},
 overlayIntercept:p=>p.hit.tag='DIV',hiddenTarget:p=>p.hit.visible=false,otherCanvas:p=>p.canvasCount=2,
 changedSticky:p=>p.wrapper.style.position='relative',wrongSelectedCell:p=>p.mirror.selected='false',
 staleNamebox:p=>p.nameBox='H1',wrongBounds:p=>p.canvas.bounds={x:1000,y:500,width:20,height:20},
 wrongFocus:p=>p.focus.gridOrIntendedCell=false,noTrustedClick:p=>p.events[0].trusted=false,noDelivery:p=>p.events=[],wrongTarget:p=>p.events[0].target='DIV',wrongCoordinates:p=>p.events[1].x=100,
};
for(const [name,mutate]of Object.entries(runtimeMutants)){const v=structuredClone(p);mutate(v);assert.throws(()=>qualifyChainObservation(v,'A1',{afterClick:true}),undefined,name);}
const old={observedChain:false,actualChain:[],hit:{tag:'CANVAS',visible:true}};assert.throws(()=>qualifyChainObservation(old,'A1'),/NOT_OBSERVED/,'Original failure cannot become a pass without ancestry');
new Function(chainProbe);assert(!chainProbe.includes('.focus(')&&!chainProbe.includes('.click(')&&!chainProbe.includes('invoke('));
console.log(JSON.stringify({status:'PASS_SOURCE_MODEL_AND_SYNTHETIC_PROPOSAL_CONTROLS',expectedChain:expected.chain,sourceMutants:Object.keys(sourceMutants).length,syntheticRuntimeMutants:Object.keys(runtimeMutants).length,oldFailureStillNotObserved:true,chainWiredButDormant:true,nativeExecuted:false}));
