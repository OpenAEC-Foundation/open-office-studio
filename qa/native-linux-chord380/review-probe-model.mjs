/** Execute the actual read-only probe on the exact source topology, never native. */
import assert from 'node:assert/strict';
import {sourceDom,observe} from './probe-model.mjs';
import {qualifyPointer} from './pointer.mjs';
const valid=observe(sourceDom());assert.deepEqual(qualifyPointer(valid,'A1'),{x:70,y:252});
assert.equal(valid.actualChain[1].style.position,'sticky');assert.equal(valid.relations.mirrorGroupSameWrapper,true);
const mutations={
 extraWrapper:d=>{const c=d.canvas;d.w.children=d.w.children.filter(x=>x!==c);d.w.append(new d.Node('div')).append(c);},
 directCanvasOldLayout:d=>{d.w.children=d.w.children.filter(x=>x!==d.canvas);d.g.append(d.canvas);},
 hiddenCanvas:d=>d.canvas.style.opacity='0',hiddenAncestor:d=>d.host.style.visibility='hidden',
 overlayIntercept:d=>d.document.elementFromPoint=()=>d.group,
 foreignCanvas:d=>{const c=d.body.append(new d.Node('canvas'));d.document.elementFromPoint=()=>c;},
 chartCanvasSameGrid:d=>{const c=d.w.children.find(x=>x.getAttribute('data-testid')==='xlsx-overlay-host').append(new d.Node('canvas'));d.document.elementFromPoint=()=>c;},
 duplicatePrimary:d=>d.w.append(new d.Node('canvas')),duplicateVisibleGrid:d=>{const n=d.host.append(new d.Node('div',{}, {'data-testid':'xlsx-scroll',role:'grid'}));n.box=d.g.box;},
 extraGridChild:d=>d.g.append(new d.Node('div')),wrongSticky:d=>d.w.style.position='relative',
 mirrorOutsideWrapper:d=>{d.w.children=d.w.children.filter(x=>x!==d.group);d.g.append(d.group);},
 wrongSelectedCell:d=>d.mirror.attributes['aria-selected']='false',wrongGridRole:d=>d.g.attributes.role='group',
 canvasOutsideCell:d=>d.canvas.box={x:1000,y:500,width:20,height:20},
 noActualFocus:d=>d.document.hasFocus=()=>false,
};
for(const [name,mutate]of Object.entries(mutations)){const dom=sourceDom();mutate(dom);const actual=observe(dom);assert.throws(()=>qualifyPointer(actual,'A1'),undefined,name);}
assert.throws(()=>qualifyPointer({hit:{tag:'CANVAS',visible:true},point:{x:70,y:252}},'A1'),/NOT_OBSERVED/);
console.log(JSON.stringify({status:'PASS_ACTUAL_PROBE_PURE_SOURCE_DOM_MODEL',controls:Object.keys(mutations).length,observedNative:false,oldPartialReceiptRejected:true}));
