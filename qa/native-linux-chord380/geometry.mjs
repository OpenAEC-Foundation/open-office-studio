/** Independent ellipse-ray oracle; no product renderer/helper import. */
import assert from 'node:assert/strict';
export const geometryProbe=`const o=document.querySelector('.rekenblad-tekenobject[data-object-id="3"]');const p=o?.querySelector('svg path');if(!o||!p)return null;const s=p.ownerSVGElement,r=o.getBoundingClientRect(),pr=p.getBoundingClientRect(),st=getComputedStyle(p),os=getComputedStyle(o);return {objectId:o.getAttribute('data-object-id'),className:o.className,d:p.getAttribute('d'),fill:p.getAttribute('fill'),stroke:p.getAttribute('stroke'),viewBox:s.getAttribute('viewBox'),length:p.getTotalLength(),bounds:{x:r.x,y:r.y,width:r.width,height:r.height},pathBounds:{x:pr.x,y:pr.y,width:pr.width,height:pr.height},visible:!!p.getClientRects().length&&st.display!=='none'&&st.visibility==='visible'&&Number(st.opacity)>0&&os.display!=='none'&&os.visibility==='visible'&&r.right>0&&r.bottom>0&&r.left<innerWidth&&r.top<innerHeight}`;
export function qualifyGeometry(g){
 assert(g?.objectId==='3'&&!g.className.includes('is-onbekend')&&g.visible,'Actual onscreen supported source chord');
 assert.equal(g.fill.toUpperCase(),'#99CCFF');assert(Number.isFinite(g.length)&&g.length>50);
 const box=g.viewBox.trim().split(/\s+/).map(Number);assert(box.length===4&&box[0]===0&&box[1]===0&&box[2]>10&&box[3]>10);
 assert(/^M\s*[-+\d.]/.test(g.d)&&/\sA\s/.test(g.d)&&/\sZ\s*$/i.test(g.d),'One curved arc and closing straight edge, not a rectangle');
 const n=g.d.match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi).map(Number);assert.equal(n.length,9);assert.equal(n[4],0);assert.equal(n[5],1);assert.equal(n[6],1);
 const [w,h]=box.slice(2),ray=angle=>{const t=angle*Math.PI/10800000,rx=w/2,ry=h/2,r=rx*ry/Math.hypot(ry*Math.cos(t),rx*Math.sin(t));return [rx+r*Math.cos(t),ry+r*Math.sin(t)];};
 const a=ray(7798761),b=ray(347606),expected=[a[0],a[1],w/2,h/2,0,1,1,b[0],b[1]];
 for(let i=0;i<9;i++)assert(Math.abs(n[i]-expected[i])<1e-8,'Independent source-ray/ellipse coordinate '+i);
 assert(g.bounds.width>10&&g.bounds.height>10&&g.pathBounds.width>10&&g.pathBounds.height>10);
 return {status:'qualified-native-SVG-source-chord',geometry:g,literalAdjustments:[7798761,347606],independentExpected:expected,limits:'Actual onscreen SVG math/color; actual captured PNG still requires read-only visual audit; no native print/full-layout claim'};
}
