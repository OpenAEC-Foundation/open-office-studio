/** Passive mirror geometry is only a coordinate source; input hits the visible canvas. */
import assert from 'node:assert/strict';
export const recordPointer=`if(!window.__chord380PointerTrace){window.__chord380PointerTrace=[];for(const type of ['mousedown','mouseup','click'])window.addEventListener(type,e=>window.__chord380PointerTrace.push({type:e.type,trusted:e.isTrusted,button:e.button,x:e.clientX,y:e.clientY,target:e.target?.tagName,inGrid:!!e.target?.closest?.('[data-testid="xlsx-scroll"]')}),true)}`;
export const pointerProbe=`
const address=arguments[0],parts=/^([A-Z]+)([1-9]\\d*)$/.exec(address);if(!parts)return null;
const g=document.querySelector('[data-testid="xlsx-scroll"]'),m=g?.querySelector('[data-oos-rastercel][aria-colindextext="'+parts[1]+'"][aria-rowindextext="'+parts[2]+'"]');if(!g||!m)return null;
const r=m.getBoundingClientRect(),x=Math.floor(r.x+r.width/2),y=Math.floor(r.y+r.height/2),hit=document.elementFromPoint(x,y),c=hit?.tagName==='CANVAS'?hit:null,cr=c?.getBoundingClientRect();
const rect=r=>r?{x:r.x,y:r.y,width:r.width,height:r.height}:null;
function visible(e){for(let p=e;p;p=p.parentElement){const s=getComputedStyle(p);if(s.display==='none'||s.visibility!=='visible'||Number(s.opacity)<=0)return false;}return !!e?.getClientRects().length;}
const a=document.activeElement;return {address,nameBox:document.querySelector('.rekenblad-naamvak')?.value,documentHasFocus:document.hasFocus(),gridConnected:g.isConnected,gridRole:g.getAttribute('role'),mirror:{id:m.id,connected:m.isConnected,selected:m.getAttribute('aria-selected'),bounds:rect(r),opacity:getComputedStyle(m).opacity,pointerEvents:getComputedStyle(m).pointerEvents},point:{x,y},viewport:{width:innerWidth,height:innerHeight},hit:{tag:hit?.tagName??null,isMirror:hit===m,directGridCanvas:!!c&&c.parentElement===g,visible:!!c&&visible(c),bounds:rect(cr)},focus:{gridOrIntendedCell:a===g||a===m,tag:a?.tagName??null,id:a?.id??null},events:window.__chord380PointerTrace||[]};`;
export function qualifyPointer(p,address,{afterClick=false,traceStart=0}={}){
 assert(p&&p.address===address&&p.nameBox===address&&p.documentHasFocus,'Intended source-bound active cell and document focus');
 assert(p.gridConnected&&p.gridRole==='grid'&&p.mirror.connected&&p.mirror.selected==='true','Actual selected mirror identifies current canvas cell');
 assert(p.mirror.id&&p.mirror.bounds.width>2&&p.mirror.bounds.height>2);
 const {x,y}=p.point;assert(Number.isSafeInteger(x)&&Number.isSafeInteger(y)&&x>=0&&y>=0&&x<p.viewport.width&&y<p.viewport.height,'Point inside actual viewport');
 const inside=r=>r&&x>r.x&&y>r.y&&x<r.x+r.width&&y<r.y+r.height;
 assert(inside(p.mirror.bounds)&&inside(p.hit.bounds),'Point inside intended cell and actual canvas bounds');
 assert(p.hit.tag==='CANVAS'&&!p.hit.isMirror&&p.hit.directGridCanvas&&p.hit.visible,'Topmost actual visible grid canvas; never click hidden mirror/header/overlay');
 if(afterClick){
  assert(p.focus.gridOrIntendedCell,'Real pointer must establish actual intended grid keyboard focus');
  const events=p.events.slice(traceStart);assert.deepEqual(events.map(e=>e.type),['mousedown','mouseup','click'],'Actual delivered pointer sequence');
  for(const e of events)assert(e.trusted&&e.button===0&&e.target==='CANVAS'&&e.inGrid&&Math.abs(e.x-x)<=1&&Math.abs(e.y-y)<=1,'Actual trusted pointer target/coordinates');
 }
 return p.point;
}
export function pointerActions({x,y}){
 assert(Number.isSafeInteger(x)&&Number.isSafeInteger(y)&&x>=0&&y>=0);
 return {actions:[{type:'pointer',id:'native-grid-pointer',parameters:{pointerType:'mouse'},actions:[{type:'pointerMove',duration:0,origin:'viewport',x,y},{type:'pointerDown',button:0},{type:'pointerUp',button:0}]}]};
}
