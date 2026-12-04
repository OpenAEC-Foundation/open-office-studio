/** Pure source-derived DOM control model. No browser, app, driver or native input. */
import vm from 'node:vm';
import {sourceChain,pointerProbe} from './pointer.mjs';
const bounds=(x=38,y=244,width=1402,height=652)=>({x,y,width,height});
function matches(e,selector){
 if(selector.startsWith('.'))return (e.attributes.class??'').split(' ').includes(selector.slice(1));
 const attrs=[...selector.matchAll(/\[([^=\]]+)(?:="([^"]*)")?\]/g)];
 return attrs.length>0&&attrs.every(([,k,v])=>k in e.attributes&&(v===undefined||e.attributes[k]===v));
}
class Node {
 constructor(tag,style={},attributes={}){
  this.tagName=tag.toUpperCase();this.attributes=attributes;this.inline={};const css=k=>k.replace(/[A-Z]/g,c=>'-'+c.toLowerCase());
  for(const [k,v]of Object.entries(style))this.inline[css(k)]=v;
  this.style=new Proxy({position:'static',top:'auto',left:'auto',width:'auto',height:'auto',display:'block',opacity:'1',visibility:'visible',pointerEvents:'auto',...style},{get:(target,k)=>k==='length'?Object.keys(this.inline).length:k==='getPropertyValue'?key=>this.inline[key]??'':/^\d+$/.test(String(k))?Object.keys(this.inline)[Number(k)]:target[k],set:(target,k,v)=>{target[k]=v;this.inline[css(k)]=v;return true;}});
  this.children=[];this.parentElement=null;this.box=bounds();this.scrollLeft=0;this.scrollTop=0;this.clientLeft=0;this.clientTop=0;
 }
 append(n){n.parentElement=this;this.children.push(n);return n;}
 get id(){return this.attributes.id??'';}
 get firstElementChild(){return this.children[0]??null;}
 get isConnected(){let n=this;while(n.parentElement)n=n.parentElement;return n.tagName==='HTML';}
 getAttribute(k){return k==='style'&&Object.keys(this.inline).length?Object.entries(this.inline).map(([k,v])=>k+': '+v+';').join(' '):this.attributes[k]??null;}
 getAttributeNames(){return [...Object.keys(this.attributes),...(Object.keys(this.inline).length&&!('style'in this.attributes)?['style']:[])];}
 get offsetParent(){for(let p=this.parentElement;p;p=p.parentElement)if(p.style.position!=='static')return p;return null;}
 getClientRects(){return this.isConnected&&this.style.display!=='none'?[this.box]:[];}
 getBoundingClientRect(){return this.box;}
 querySelectorAll(selector){return this.children.flatMap(n=>[...(matches(n,selector)?[n]:[]),...n.querySelectorAll(selector)]);}
 closest(selector){for(let n=this;n;n=n.parentElement)if(matches(n,selector))return n;return null;}
}
export function sourceDom(address='A1'){
 function create(model){
  if(!['div','canvas'].includes(model.tag))return null;
  const style=Object.fromEntries(Object.entries(model.style??{}).map(([k,v])=>[k,typeof v==='number'?v+'px':v]));
  const n=new Node(model.tag,style,Object.fromEntries([['data-testid',model.testid],['role',model.role]].filter(([,v])=>v!==null&&v!==undefined)));
  for(const child of model.children??[]){const c=create(child);if(c)n.append(c);}return n;
 }
 const root=new Node('html'),body=root.append(new Node('body')),host=body.append(new Node('div',{}, {class:'office-rekenblad-host'})),g=host.append(create(sourceChain.grid));
 const w=g.children[1],canvas=w.children[0],group=w.children.find(n=>n.getAttribute('role')==='rowgroup');w.box=bounds(38,244,0,0);
 g.children[0].style.width='1402px';g.children[0].style.height='652px';
 const ps=sourceChain.appPortal,portal=g.append(new Node(ps.tag,{position:ps.style.position,left:'0px',top:'0px',width:'512px',height:'400px',pointerEvents:ps.style.pointerEvents},{...ps.attrs}));portal.box=bounds(38,244,512,400);
 const [,col,row]=/^([A-Z]+)([1-9]\d*)$/.exec(address),column=[...col].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0)-1;
 const mirror=group.append(new Node('span',{position:'absolute',opacity:'0',pointerEvents:'none'},{id:`model-b0-r${Number(row)-1}-k${column}`,role:'gridcell','data-oos-rastercel':'true','aria-colindextext':col,'aria-rowindextext':row,'aria-selected':'true'}));mirror.box=bounds(38+column*64,244+(Number(row)-1)*17.0625,64,17.0625);
 const name=body.append(new Node('input',{}, {class:'rekenblad-naamvak'}));name.value=address;
 const document={querySelectorAll:s=>root.querySelectorAll(s),querySelector:s=>root.querySelectorAll(s)[0]??null,hasFocus:()=>true,activeElement:mirror,elementFromPoint:()=>canvas};
 return {root,body,host,g,w,canvas,group,mirror,portal,name,document,Node,events:[]};
}
export function observe(dom){
 const context=vm.createContext({document:dom.document,getComputedStyle:e=>e.style,innerWidth:1440,innerHeight:950,window:{__chord380PointerTrace:dom.events},Object,Math});
 const value=vm.runInContext('(function(){'+pointerProbe+'}).call(null,'+JSON.stringify(dom.name.value)+')',context);
 return JSON.parse(JSON.stringify(value)); // Same plain-object boundary as W3C JSON.
}
export function syntheticObservation(address='A1',{afterClick=false}={}){
 const dom=sourceDom(address);
 if(afterClick){const r=dom.mirror.box,x=Math.floor(r.x+r.width/2),y=Math.floor(r.y+r.height/2);dom.events=['mousedown','mouseup','click'].map(type=>({type,trusted:true,button:0,target:'CANVAS',inGrid:true,x,y}));}
 return observe(dom);
}
