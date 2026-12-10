import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import path from 'node:path';

export const sha = bytes => createHash('sha256').update(bytes).digest('hex');
export const NS = { p:'http://schemas.openxmlformats.org/presentationml/2006/main', a:'http://schemas.openxmlformats.org/drawingml/2006/main', r:'http://schemas.openxmlformats.org/officeDocument/2006/relationships', rel:'http://schemas.openxmlformats.org/package/2006/relationships' };
export function oracleFactory({unzipSync, DOMParser}) {
  const children = (e, ns, name) => [...(e?.childNodes ?? [])].filter(n => n.nodeType===1 && n.namespaceURI===ns && n.localName===name);
  const one = (e, ns, name) => {const a=children(e,ns,name);assert.equal(a.length,1,`Expected one ${name}`);return a[0];};
  const descendants = (e,ns,name) => [...e.getElementsByTagNameNS(ns,name)];
  const xml = bytes => {const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);assert(!/<!DOCTYPE|<!ENTITY/i.test(text),'DTD/entity forbidden');let errors=[];const d=new DOMParser({onError:(level,message)=>errors.push({level,message})}).parseFromString(text,'application/xml');assert.deepEqual(errors,[],'Malformed XML');return d.documentElement;};
  function unpack(bytes) {
    assert(bytes.length<32*1024*1024,'Package too large');let count=0,total=0;const names=new Set();
    const files=unzipSync(bytes,{filter:f=>{assert(++count<=300,'Too many ZIP members');assert(!names.has(f.name),'Duplicate ZIP member');names.add(f.name);assert(!f.name.startsWith('/')&&!f.name.includes('\\')&&f.name.split('/').every(x=>x!=='.'&&x!=='..'),'Unsafe ZIP member');total+=f.originalSize;assert(total<=64*1024*1024,'ZIP expansion limit');return true;}});
    return files;
  }
  const resolveTarget=(base,target)=>{assert(target&&!/^[a-z]+:|^\/|\\|[?#]/i.test(target),'Nonlocal relationship');const p=path.posix.normalize(path.posix.join(path.posix.dirname(base),target));assert(!p.startsWith('../'),'Escaping target');return p;};
  function relationships(files, part) {
    const relPath=path.posix.join(path.posix.dirname(part),'_rels',path.posix.basename(part)+'.rels');
    const result=new Map();if(!files[relPath])return result;
    const root=xml(files[relPath]);assert.equal(root.namespaceURI,NS.rel);assert.equal(root.localName,'Relationships');
    for(const r of children(root,NS.rel,'Relationship')){const id=r.getAttribute('Id');assert(id&&!result.has(id),'Duplicate/missing relationship ID');assert.notEqual(r.getAttribute('TargetMode'),'External','External relationships forbidden in synthetic case');const target=resolveTarget(part,r.getAttribute('Target'));assert(files[target],`Missing relationship part ${target}`);result.set(id,{target,type:r.getAttribute('Type')});}return result;
  }
  function rect(e,group=false) {
    const pr=one(e,NS.p,group?'grpSpPr':'spPr'),t=one(pr,NS.a,'xfrm'),o=one(t,NS.a,'off'),z=one(t,NS.a,'ext');
    const number=(node,key)=>{assert(node.hasAttribute(key),`Missing ${key}`);const n=Number(node.getAttribute(key));assert(Number.isSafeInteger(n),`Invalid ${key}`);return n;};
    const r={x:number(o,'x'),y:number(o,'y'),width:number(z,'cx'),height:number(z,'cy'),rotation:Number(t.getAttribute('rot')||0)};
    assert(r.width>0&&r.height>0&&Number.isFinite(r.rotation));
    assert(!['1','true'].includes(t.getAttribute('flipH'))&&!['1','true'].includes(t.getAttribute('flipV')),'Synthetic oracle covers unflipped objects only');
    if(group){const a=one(t,NS.a,'chOff'),b=one(t,NS.a,'chExt');r.child={x:number(a,'x'),y:number(a,'y'),width:number(b,'cx'),height:number(b,'cy')};}return r;
  }
  function inspect(bytes) {
    const files=unpack(bytes),presentation='ppt/presentation.xml',root=xml(files[presentation]);assert.equal(root.namespaceURI,NS.p);assert.equal(root.localName,'presentation');
    const size=one(root,NS.p,'sldSz'),width=Number(size.getAttribute('cx')),height=Number(size.getAttribute('cy'));assert(width>0&&height>0);
    const rels=relationships(files,presentation),list=one(root,NS.p,'sldIdLst');
    const slides=children(list,NS.p,'sldId').map(id=>{const rel=rels.get(id.getAttributeNS(NS.r,'id'));assert(rel?.type.endsWith('/slide'));const part=rel.target,s=xml(files[part]);assert.equal(s.namespaceURI,NS.p);assert.equal(s.localName,'sld');const tree=one(one(s,NS.p,'cSld'),NS.p,'spTree'),rs=relationships(files,part),ids=new Set();
      function object(e,parent={sx:1,sy:1,tx:0,ty:0}){const kind=e.localName;assert(['sp','pic','grpSp'].includes(kind),`Unexpected synthetic shape ${kind}`);const nv=one(e,NS.p,kind==='sp'?'nvSpPr':kind==='pic'?'nvPicPr':'nvGrpSpPr'),identity=one(nv,NS.p,'cNvPr'),id=identity.getAttribute('id'),name=identity.getAttribute('name');assert(id&&!ids.has(id),'Duplicate object ID');ids.add(id);assert(name,'Missing name');const raw=rect(e,kind==='grpSp');assert.equal(raw.rotation,0,'Synthetic oracle covers unrotated objects only');const result={kind,name,rect:{x:parent.tx+raw.x*parent.sx,y:parent.ty+raw.y*parent.sy,width:raw.width*parent.sx,height:raw.height*parent.sy,rotation:0}};
        if(kind==='grpSp'){assert(raw.child.width>0&&raw.child.height>0);const sx=raw.width/raw.child.width,sy=raw.height/raw.child.height,childFrame={sx:parent.sx*sx,sy:parent.sy*sy,tx:parent.tx+parent.sx*(raw.x-raw.child.x*sx),ty:parent.ty+parent.sy*(raw.y-raw.child.y*sy)};result.children=[...e.childNodes].filter(n=>n.nodeType===1&&n.namespaceURI===NS.p&&['sp','pic','grpSp'].includes(n.localName)).map(n=>object(n,childFrame));}
        if(kind==='sp'){result.text=descendants(e,NS.a,'p').map(p=>descendants(p,NS.a,'t').map(t=>t.textContent).join('')).join('\n');result.bold=descendants(e,NS.a,'r').flatMap(r=>{const props=children(r,NS.a,'rPr')[0],bold=['1','true'].includes(props?.getAttribute('b'));return [...descendants(r,NS.a,'t').map(t=>t.textContent).join('')].map(()=>bold);});result.fill=descendants(one(e,NS.p,'spPr'),NS.a,'srgbClr').map(c=>c.getAttribute('val'));}
        if(kind==='pic'){const fill=one(e,NS.p,'blipFill'),blip=one(fill,NS.a,'blip'),r=rs.get(blip.getAttributeNS(NS.r,'embed'));assert(r?.type.endsWith('/image'),'Missing image relationship');result.mediaSha256=sha(files[r.target]);result.mediaSize=files[r.target].length;const crop=children(fill,NS.a,'srcRect');assert(crop.length<=1);result.crop=Object.fromEntries(['l','t','r','b'].map(k=>[k,Number(crop[0]?.getAttribute(k)||0)]));const alpha=descendants(blip,NS.a,'alphaModFix');assert(alpha.length<=1);result.alpha=alpha.length?Number(alpha[0].getAttribute('amt')):100000;}
        return result;}
      const objects=[...tree.childNodes].filter(n=>n.nodeType===1&&n.namespaceURI===NS.p&&!['nvGrpSpPr','grpSpPr','extLst'].includes(n.localName)).map(n=>object(n));assert.equal(new Set(objects.map(o=>o.name)).size,objects.length,'Duplicate top-level names');return {part,objects};});
    return {width,height,slides,packageSha256:sha(bytes),parts:Object.fromEntries(Object.entries(files).map(([n,b])=>[n,sha(b)]))};
  }
  const byName=(slide,name)=>{const a=slide.objects.filter(o=>o.name===name);assert.equal(a.length,1,`Missing/duplicate ${name}`);return a[0];};
  function assertOriginal(s,expected){assert.equal(s.slides.length,1);assert.deepEqual(s.slides[0].objects,expected.slides[0].objects);}
  return {inspect,unpack,xml,byName,assertOriginal};
}
