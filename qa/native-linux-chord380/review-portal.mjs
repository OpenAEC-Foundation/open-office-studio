/** Integrated source-model and actual read-only probe controls; never native. */
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {qualifySourceTree} from './chain.mjs';
import {qualifyPointer} from './pointer.mjs';
import {sourceDom,observe,syntheticObservation} from './probe-model.mjs';
const model=JSON.parse(await readFile(new URL('./source-chain-model.json',import.meta.url)));qualifySourceTree(model);
const sourceMutants={
 sourceHash:m=>m.appPortal.sourceSha256='0'.repeat(64),wrongSource:m=>m.appPortal.sourcePath='other.tsx',target:m=>m.appPortal.target='other',
 tag:m=>m.appPortal.tag='canvas',aria:m=>m.appPortal.attrs['aria-hidden']='false',testid:m=>m.appPortal.attrs['data-testid']='other',
 pointerEvents:m=>m.appPortal.style.pointerEvents='auto',widthFormula:m=>m.appPortal.style.width='omvang.rechts * geometry.layout.zoom + 81',heightFormula:m=>m.appPortal.style.height='omvang.onder * geometry.layout.zoom + 33',
 condition:m=>m.appPortal.condition='scroll',nestedChild:m=>m.appPortal.childCount=1,extraAttr:m=>m.appPortal.attrs.role='img',
 noFixtureDrawing:m=>m.fixtureContract.hasDrawing=false,fixtureHash:m=>m.fixtureContract.sourceSha256='0'.repeat(64),drawingPart:m=>m.fixtureContract.drawingParts['xl/drawings/drawing1.xml']='0'.repeat(64),chord:m=>m.fixtureContract.chordCount=0,anchors:m=>m.fixtureContract.drawingAnchors=7,
};
for(const [name,mutate]of Object.entries(sourceMutants)){const m=structuredClone(model);mutate(m);assert.throws(()=>qualifySourceTree(m),undefined,name);}
const good=observe(sourceDom());assert.equal(good.gridChildCount,3);assert.equal(good.directChildren.length,3);assert.equal(good.directChildren[2].attrs['data-testid'],'xlsx-object-extent');assert.equal(good.directChildren[2].nearestOwnGrid,true);qualifyPointer(good,'A1');qualifyPointer(syntheticObservation('A1',{afterClick:true}),'A1',{afterClick:true});
const detach=d=>{d.g.children=d.g.children.filter(e=>e!==d.portal);d.portal.parentElement=null;};
const mutations={
 missingPortal:d=>detach(d),wrongTag:d=>d.portal.tagName='SPAN',wrongId:d=>d.portal.attributes['data-testid']='other-extent',wrongAria:d=>d.portal.attributes['aria-hidden']='false',missingAria:d=>delete d.portal.attributes['aria-hidden'],extraAttr:d=>d.portal.attributes.onclick='unexpected',
 fixed:d=>d.portal.style.position='fixed',left:d=>d.portal.style.left='1px',top:d=>d.portal.style.top='1px',pointerEvents:d=>d.portal.style.pointerEvents='auto',zeroWidth:d=>d.portal.style.width='0px',nonfiniteWidth:d=>d.portal.style.width='NaNpx',nonfiniteHeight:d=>d.portal.style.height='Infinitypx',nonfiniteBounds:d=>d.portal.box.width=Infinity,extraStyle:d=>d.portal.style.zIndex='1000',
 nestedCanvas:d=>d.portal.append(new d.Node('canvas')),duplicatePortal:d=>{const n=d.g.append(new d.Node('div',{}, {'data-testid':'xlsx-object-extent'}));n.box=d.portal.box;},extraSibling:d=>d.g.append(new d.Node('div')),
 wrongGrid:d=>{detach(d);d.body.append(new d.Node('div',{}, {'data-testid':'xlsx-scroll'})).append(d.portal);},wrongHost:d=>{detach(d);d.body.append(new d.Node('div',{}, {class:'office-rekenblad-host'})).append(d.portal);},replacedWithCanvas:d=>{detach(d);d.g.append(new d.Node('canvas'));},
 reordered:d=>{[d.g.children[0],d.g.children[2]]=[d.g.children[2],d.g.children[0]];},portalOcclusion:d=>d.document.elementFromPoint=()=>d.portal,overlayCanvas:d=>{const c=d.g.append(new d.Node('canvas'));d.document.elementFromPoint=()=>c;},
};
for(const [name,mutate]of Object.entries(mutations)){const d=sourceDom();mutate(d);const p=observe(d);assert.throws(()=>qualifyPointer(p,'A1'),undefined,name);}
const retained=JSON.parse(await readFile(new URL('./retained-allocation4-before.json',import.meta.url)));assert.equal(retained.run,47319795685);assert.equal(retained.archiveSha256,'934bdcd4ccb80d42a44e876666219633a5c0a9441ed5fcb35f441110186e73bc');assert.equal(retained.before.gridChildCount,3);assert(!('directChildren'in retained.before));assert.throws(()=>qualifyPointer(retained.before,'A1'),/NOT_OBSERVED|INSUFFICIENT/,'Old real count3 receipt cannot become a portal PASS');
console.log(JSON.stringify({status:'PASS_INTEGRATED_SOURCE_AND_ACTUAL_PROBE_PURE_MODEL',sourceNegatives:Object.keys(sourceMutants).length,actualProbePortalNegatives:Object.keys(mutations).length,exactVendor2PlusQualifiedPortal1:true,originalCount3ReceiptStillInsufficient:true,nativeExecuted:false}));
