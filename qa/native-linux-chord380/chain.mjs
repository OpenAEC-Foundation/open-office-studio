/** Source-qualified read-only chain gate; no input, model setter or activation. */
import assert from 'node:assert/strict';
export function qualifySourceTree(model){
 assert.equal(model.vendor.sha256,'4084beb8e5db4ba05e8b023c4ddbcb2a3cf7713bfbbe2864356aff1c32c4eaae');
 assert.equal(model.finalTransformSha256,'767d8a1180398f531cf6ec98147cd9de32fb1e99aa4c4628679929658302df98');
 const grids=model.grids.filter(g=>g.testid==='xlsx-scroll'&&g.role==='grid');assert.equal(grids.length,1);
 const g=grids[0];assert.equal(g.owner,'Rs');assert.equal(g.tag,'div');assert.equal(g.style.position,'relative');assert.equal(g.children.length,2);
 assert.deepEqual(g.handlers,{onKeyDown:'i$1',onMouseDown:'a',onClick:'P$1',onDoubleClick:'B'});
 assert.equal(g.children[0].tag,'div');assert.equal(g.children[0].style.position,'absolute');
 const w=g.children[1];assert.equal(w.tag,'div');assert.deepEqual(w.style,{position:'sticky',top:0,left:0,width:0,height:0});
 const canvases=w.children.filter(c=>c.tag==='canvas');assert.equal(canvases.length,1);assert.equal(w.children[0],canvases[0]);
 assert.deepEqual(canvases[0].style,{display:'block',position:'absolute',top:0,left:0});
 const mirrors=w.children.filter(c=>c.role==='rowgroup');assert.equal(mirrors.length,1);assert.equal(mirrors[0].tag,'div');assert.equal(mirrors[0].style.pointerEvents,'none');assert.equal(mirrors[0].style.position,'absolute');
 assert.equal(w.children.filter(c=>c.testid==='xlsx-overlay-host').length,1);
 return {status:'SOURCE_CHAIN_ONLY',owner:g.owner,chain:['grid relative DIV','sticky zero-size DIV','primary absolute CANVAS'],grid:g};
}
// Every value comes from read-only DOM/CSS/hit-testing; never focuses or sets state.
export const chainProbe=`
const address=arguments[0],m=/^([A-Z]+)([1-9]\\d*)$/.exec(address);
function visible(e){if(!e||!e.isConnected||!e.getClientRects().length)return false;for(let p=e;p;p=p.parentElement){const s=getComputedStyle(p);if(s.display==='none'||s.visibility!=='visible'||Number(s.opacity)<=0)return false;}return true;}
const rect=e=>{if(!e)return null;const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};};
const css=e=>{if(!e)return null;const s=getComputedStyle(e);return Object.fromEntries(['position','top','left','width','height','display','opacity','visibility','pointerEvents'].map(k=>[k,s[k]]));};
const signature=e=>e?{tag:e.tagName,id:e.id,testid:e.getAttribute('data-testid'),role:e.getAttribute('role'),connected:e.isConnected,style:css(e),bounds:rect(e),childIndex:e.parentElement?[...e.parentElement.children].indexOf(e):null}:null;
const roots=[...document.querySelectorAll('[data-testid="xlsx-scroll"]')].filter(visible),g=roots.length===1?roots[0]:null;
const wrappers=g?[...g.children].filter(e=>e.tagName==='DIV'&&getComputedStyle(e).position==='sticky'):[],w=wrappers.length===1?wrappers[0]:null;
const canvases=w?[...w.children].filter(e=>e.tagName==='CANVAS'):[],c=canvases.length===1?canvases[0]:null;
const mirrors=g&&m?[...g.querySelectorAll('[data-oos-rastercel][aria-colindextext="'+m[1]+'"][aria-rowindextext="'+m[2]+'"]')]:[],cell=mirrors.length===1?mirrors[0]:null;
const r=rect(cell),point=r?{x:Math.floor(r.x+r.width/2),y:Math.floor(r.y+r.height/2)}:null,hit=point?document.elementFromPoint(point.x,point.y):null,chain=[];for(let n=hit;n&&chain.length<8;n=n.parentElement)chain.push(signature(n));
const host=g?.closest('.office-rekenblad-host'),a=document.activeElement,group=cell?.closest('[role="rowgroup"]');
return {observedChain:true,address,nameBox:document.querySelector('.rekenblad-naamvak')?.value,documentHasFocus:document.hasFocus(),visibleGridCount:roots.length,visibleHostCount:[...document.querySelectorAll('.office-rekenblad-host')].filter(visible).length,grid:signature(g),gridChildCount:g?.children.length,wrapper:signature(w),wrapperCount:wrappers.length,canvas:signature(c),canvasCount:canvases.length,mirrorCount:mirrors.length,mirror:{...signature(cell),selected:cell?.getAttribute('aria-selected'),bounds:r},mirrorGroup:signature(group),point,viewport:{width:innerWidth,height:innerHeight},relations:{wrapperDirectGrid:!!w&&w.parentElement===g,canvasDirectWrapper:!!c&&c.parentElement===w,canvasFirstChild:!!c&&w.firstElementChild===c,canvasNearestGrid:!!c&&c.closest('[data-testid="xlsx-scroll"]')===g,mirrorNearestGrid:!!cell&&cell.closest('[data-testid="xlsx-scroll"]')===g,mirrorGroupSameWrapper:!!group&&group.parentElement===w,oneOwnHost:!!host&&host===c?.closest('.office-rekenblad-host')&&host===cell?.closest('.office-rekenblad-host')},hit:{tag:hit?.tagName,isExactPrimaryCanvas:!!c&&hit===c,visible:visible(hit)},actualChain:chain,focus:{gridOrIntendedCell:a===g||a===cell},events:window.__chord380PointerTrace||[]};`;
export function qualifyChainObservation(p,address,{afterClick=false,traceStart=0}={}){
 assert(p?.observedChain&&p.actualChain?.length>=3,'STOP: actual ancestry NOT_OBSERVED');
 assert(p.address===address&&p.nameBox===address&&p.documentHasFocus&&p.visibleGridCount===1&&p.visibleHostCount===1);
 assert(p.grid?.tag==='DIV'&&p.grid.role==='grid'&&p.grid.testid==='xlsx-scroll'&&p.grid.connected&&p.grid.style.position==='relative'&&p.gridChildCount===2);
 assert(p.wrapperCount===1&&p.wrapper?.tag==='DIV'&&p.wrapper.connected&&p.wrapper.style.position==='sticky');
 for(const k of ['top','left','width','height'])assert.equal(p.wrapper.style[k],'0px');
 assert(p.canvasCount===1&&p.canvas?.tag==='CANVAS'&&p.canvas.connected&&p.canvas.style.display==='block'&&p.canvas.style.position==='absolute');
 for(const k of ['top','left'])assert.equal(p.canvas.style[k],'0px');
 assert.deepEqual(Object.keys(p.relations).sort(),['wrapperDirectGrid','canvasDirectWrapper','canvasFirstChild','canvasNearestGrid','mirrorNearestGrid','mirrorGroupSameWrapper','oneOwnHost'].sort());
 assert(Object.values(p.relations).every(v=>v===true),'Exact source-qualified chain/nearest grid/mirror/own host; contains() alone is insufficient');
 assert(p.mirrorCount===1&&p.mirror.id&&p.mirror.connected&&p.mirror.selected==='true'&&p.mirror.style.opacity==='0'&&p.mirror.style.pointerEvents==='none'&&p.mirrorGroup?.role==='rowgroup'&&p.mirrorGroup.style.position==='absolute'&&p.mirrorGroup.style.pointerEvents==='none');
 assert(p.hit.tag==='CANVAS'&&p.hit.isExactPrimaryCanvas&&p.hit.visible);
 assert.deepEqual(p.actualChain.slice(0,3).map(n=>n.tag),['CANVAS','DIV','DIV']);assert.equal(p.actualChain[1].style.position,'sticky');assert.equal(p.actualChain[2].testid,'xlsx-scroll');
 const {x,y}=p.point;assert(Number.isSafeInteger(x)&&Number.isSafeInteger(y)&&x>=0&&y>=0&&x<p.viewport.width&&y<p.viewport.height);
 for(const b of [p.grid.bounds,p.canvas.bounds,p.mirror.bounds])assert(b&&b.width>2&&b.height>2&&x>b.x&&y>b.y&&x<b.x+b.width&&y<b.y+b.height);
 if(afterClick){assert(p.focus.gridOrIntendedCell);const events=p.events.slice(traceStart);assert.deepEqual(events.map(e=>e.type),['mousedown','mouseup','click']);for(const e of events)assert(e.trusted&&e.button===0&&e.target==='CANVAS'&&e.inGrid&&Math.abs(e.x-x)<=1&&Math.abs(e.y-y)<=1);}
 return p.point;
}
