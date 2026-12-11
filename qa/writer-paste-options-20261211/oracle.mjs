/** Known empty-Normal fixture oracle; never an editor/model accessor. */
import assert from 'node:assert/strict';
import {DOMParser} from '@xmldom/xmldom';
import {unzipSync,strFromU8} from 'fflate';
export const TEXT='BOLD ITALIC tail',SOURCE_FONT='Courier New',SOURCE_HALF_POINTS=40;
export const HTML='<p style="font-family:Courier New;font-size:20pt"><b>BOLD</b> <i>ITALIC</i> tail</p>';
const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main',A='http://schemas.openxmlformats.org/drawingml/2006/main';
const children=n=>Array.from(n?.childNodes??[]).filter(n=>n.nodeType===1);
const child=(n,name)=>children(n).find(n=>n.namespaceURI===W&&n.localName===name);
const all=(n,name)=>Array.from(n.getElementsByTagNameNS(W,name));
const value=(n,name)=>n?.getAttributeNS(W,name)||null;
function xml(bytes){assert(bytes,'Required OOXML member missing');return new DOMParser({onError:(_level,message)=>{throw Error(message);}}).parseFromString(strFromU8(bytes),'application/xml');}
function props(rPr,base,theme){
  const out={...base};
  for(const [name,key]of [['b','bold'],['i','italic']]){const n=child(rPr,name);if(n)out[key]=!['0','false','off'].includes(value(n,'val'));}
  const fonts=child(rPr,'rFonts');
  for(const [name,key]of [['ascii','fontAscii'],['hAnsi','fontHAnsi']]){
    const literal=value(fonts,name),choice=value(fonts,name+'Theme');
    if(literal)out[key]=literal;
    else if(choice){assert(['minorHAnsi','majorHAnsi'].includes(choice),'Unexpected Latin theme-font route');const container=Array.from(theme.getElementsByTagNameNS(A,choice.startsWith('minor')?'minorFont':'majorFont'))[0];const latin=container&&Array.from(container.getElementsByTagNameNS(A,'latin'))[0];assert(latin?.getAttribute('typeface'));out[key]=latin.getAttribute('typeface');}
  }
  const size=child(rPr,'sz');if(size){out.halfPoints=Number(value(size,'val'));assert(Number.isSafeInteger(out.halfPoints)&&out.halfPoints>0);}
  return out;
}
export function inspectDocx(bytes){
  const z=unzipSync(bytes),doc=xml(z['word/document.xml']),styles=xml(z['word/styles.xml']),theme=xml(z['word/theme/theme1.xml']),body=all(doc,'body')[0];assert(body);
  assert(children(body).every(n=>n.namespaceURI===W&&['p','sectPr'].includes(n.localName)),'Only plain fixture paragraphs/section allowed');
  const normals=all(styles,'style').filter(n=>value(n,'styleId')==='Normal');assert.equal(normals.length,1);assert(!child(normals[0],'basedOn'),'Known Normal fixture has no style ancestry');
  const def=all(styles,'rPrDefault');assert.equal(def.length,1);
  const base=props(child(normals[0],'rPr'),props(child(def[0],'rPr'),{bold:false,italic:false},theme),theme);
  assert(base.fontAscii&&base.fontHAnsi&&base.halfPoints,'Destination defaults must resolve independently');
  const paragraphs=children(body).filter(n=>n.localName==='p').map(p=>{
    assert(children(p).every(n=>n.namespaceURI===W&&['pPr','r'].includes(n.localName)),'No hidden fields/revisions/hyperlinks in fixture');
    const style=value(child(child(p,'pPr'),'pStyle'),'val');assert(!style||style==='Normal','Expected Normal paragraph');
    let text='';const characters=[];
    for(const run of children(p).filter(n=>n.localName==='r')){
      assert(children(run).every(n=>n.namespaceURI===W&&['rPr','t'].includes(n.localName)),'No tab/br/field/control shortcuts');
      const rPr=child(run,'rPr');assert(!child(rPr,'rStyle'),'No arbitrary character-style inheritance');
      const format=props(rPr,base,theme);
      for(const t of children(run).filter(n=>n.localName==='t')){text+=t.textContent;for(const character of t.textContent)characters.push({character,...format});}
    }return {text,characters};
  });return {base,paragraphs};
}
export function qualifyFixture(bytes){
  const result=inspectDocx(bytes);assert.equal(result.paragraphs.length,1);assert.equal(result.paragraphs[0].text,'');
  assert.deepEqual(result.base,{bold:false,italic:false,fontAscii:'Cambria',fontHAnsi:'Cambria',halfPoints:22});return result.base;
}
export function assertPlain(result,destination){
  assert.equal(result.paragraphs.length,1);assert.equal(result.paragraphs[0].text,TEXT);assert.equal(result.paragraphs[0].characters.length,TEXT.length);
  for(const actual of result.paragraphs[0].characters){const {character,...format}=actual;assert.deepEqual(format,destination,'Text Only must use destination Normal formatting');}
}
export function assertRich(result){
  assert.equal(result.paragraphs.length,1);assert.equal(result.paragraphs[0].text,TEXT);assert.equal(result.paragraphs[0].characters.length,TEXT.length);
  for(const [i,c]of result.paragraphs[0].characters.entries())assert.deepEqual(c,{character:TEXT[i],bold:i<4,italic:i>=5&&i<11,fontAscii:SOURCE_FONT,fontHAnsi:SOURCE_FONT,halfPoints:SOURCE_HALF_POINTS},'Independent rich control');
}
