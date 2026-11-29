import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BodyProjectie } from './bodyProjectie';
import { herstelBodySyncProjectie } from '../../../scripts/tekstengine-compatibiliteit';
import { createYrsSession } from '@betteroffice/docx/yrs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const snapshot = () => ({ clientId: 15, fontsRevision: 2, fonts: [] as unknown[], renderInputs: [{ story: 'body', env: { breedte: 500, opties: [true, null] } as unknown }], measureInputs: [] as unknown[], layoutInput: 'vaste layout', layoutWithRegions: true, state: new Uint8Array([1, 2]) });
describe('herhaalde bodyprojectie', () => {
 it('verkort pas na een geslaagde volledige route en behoudt invoer en bytes', () => {
  const p = new BodyProjectie(), s = {}, a = snapshot();
  expect(p.kies(s,a)).toBe(a); // Ook een mislukte eerste aanroep levert geen basis op.
  p.uitgevoerd(s,a);
  const b = p.kies(s,a);expect(b).not.toBe(a);expect(b.renderInputs).toEqual([]);expect(b.state).toBe(a.state);expect(a.renderInputs).toHaveLength(1);
  p.uitgevoerd(s,b);expect(p.kies(s,snapshot()).renderInputs).toEqual([]);
  expect(p.kies({},a)).toBe(a);
  p.mislukt(s);expect(p.kies(s,a)).toBe(a);
 });
 it.each([
  (s: ReturnType<typeof snapshot>) => {s.clientId++;},
  (s: ReturnType<typeof snapshot>) => {s.fontsRevision++;},
  (s: ReturnType<typeof snapshot>) => {s.layoutInput+=' nieuw';},
  (s: ReturnType<typeof snapshot>) => {s.renderInputs[0].env={breedte:600};},
  (s: ReturnType<typeof snapshot>) => {s.fonts.push(new Uint8Array([3]));},
  (s: ReturnType<typeof snapshot>) => {s.measureInputs.push({});},
  (s: ReturnType<typeof snapshot>) => {s.renderInputs.push({story:'body:t0:r0c0',env:{}});},
  (s: ReturnType<typeof snapshot>) => {s.renderInputs[0].story='hf:kop';},
  (s: ReturnType<typeof snapshot>) => {s.layoutWithRegions=false;},
  (s: ReturnType<typeof snapshot>) => {Object.assign(s,{partialDocument:true});},
  (s: ReturnType<typeof snapshot>) => {Object.assign(s,{workerAuthoritative:true});},
 ])('behoudt de volledige route bij een andere context %#', verander => {
  const p=new BodyProjectie(),sessie={},a=snapshot();p.uitgevoerd(sessie,a);const b=snapshot();verander(b);expect(p.kies(sessie,b)).toBe(b);
  p.uitgevoerd(sessie,b);expect(p.kies(sessie,a)).toBe(a);
 });
 it.each([undefined, new Map(), new Date(), {v:undefined}, {v:NaN}, {v:-0}, Array(2), {v:()=>1}])('weigert onzekere omgevingswaarden %#', env => {
  const p=new BodyProjectie(),s={},a=snapshot();a.renderInputs[0].env=env;p.uitgevoerd(s,a);expect(p.kies(s,a)).toBe(a);
 });
 it('laat een cyclische omgeving terugvallen',()=>{
  const p=new BodyProjectie(),s={},a=snapshot(),env:any={};env.zelf=env;a.renderInputs[0].env=env;p.uitgevoerd(s,a);expect(p.kies(s,a)).toBe(a);
 });
 it('bewaakt de echte sync-aansluiting en laat bootstrapaanroepen intact',()=>{
  const bron=readFileSync('node_modules/@betteroffice/docx/dist/yrs/docxWorker.mjs','utf8');const uit=herstelBodySyncProjectie(bron);
  expect(uit).toContain('zr(oosBodyProjectie.kies(S,e$1.snapshot)');
  expect(uit).toContain('oosBodyProjectie.uitgevoerd(S,args[0])');
  expect(uit.split('oosBodyProjectie.kies(')).toHaveLength(2);
  const bootstrap=bron.match(/zr\(e\$1.snapshot,[^;]{0,400}/g)!;expect(bootstrap.length).toBeGreaterThan(1);
  for(const oproep of bootstrap.filter(x=>!x.includes('e$1.headersFootersEpoch)')))expect(uit).toContain(oproep);
  expect(()=>herstelBodySyncProjectie('onbekend')).toThrow('bodyprojectie');expect(()=>herstelBodySyncProjectie(bron+bron)).toThrow('bodyprojectie');
 });
 it('bewaart echte delta-invoer en dezelfde layout zonder herhaalde bodyopvraging',async()=>{
  const s=await createYrsSession({clientId:15});
  const {createEditSession}=await import(/* @vite-ignore */pathToFileURL(resolve('node_modules/@betteroffice/docx/dist/wasm-edit.mjs')).href);
  const controle=createEditSession(16),kandidaat=createEditSession(17);
  try{
   const bytes=readFileSync('public/templates/nieuw.docx'),input=JSON.stringify({bodyStory:'body',renderEnv:{},options:{}});
   s.openDocx(bytes,true);const para=s.paragraphs('body')[0];
   s.yrsBlocksForStory('body',{});s.layoutDocumentWithRegionsJson(input);
   const eerste=s.residentWorkerSnapshot()!,vector=s.encodeStateVector();
   const p=new BodyProjectie();
   for(const r of [controle,kandidaat]){r.open_docx(bytes,false);r.load(eerste.state);for(const x of eerste.renderInputs)r.yrs_blocks_for_story(x.story,JSON.stringify(x.env));r.layout_document_with_regions_retained_json(eerste.layoutInput);p.uitgevoerd(r,eerste);}
   s.insertText({story:'body',paraId:para.paraId,offset:0},'Vervolg behouden');
   const delta=s.residentWorkerSnapshot({knownStateVector:vector,knownFontsRevision:eerste.fontsRevision})!;
   const klein=p.kies(kandidaat,delta);expect(klein.renderInputs).toEqual([]);expect(delta.renderInputs.map(x=>x.story)).toEqual(['body']);
   controle.load(delta.state);kandidaat.load(klein.state);
   for(const x of delta.renderInputs)controle.yrs_blocks_for_story(x.story,JSON.stringify(x.env));
   expect(JSON.parse(kandidaat.paragraphs('body'))[0].text).toBe('Vervolg behouden');
   expect(JSON.parse(kandidaat.layout_document_with_regions_retained_json(klein.layoutInput))).toEqual(JSON.parse(controle.layout_document_with_regions_retained_json(delta.layoutInput)));
   p.uitgevoerd(kandidaat,klein);
   // Ook structurele wijzigingen lopen door dezelfde sync-route. De volledige
   // ontvanger is de controle voor invoegen én weer verwijderen van een tabel.
   let tabel: ReturnType<typeof s.insertTable>['table'];
   for(const bewerk of [()=>{tabel=s.insertTable({story:'body',paraId:para.paraId,offset:0},2,2).table;},()=>s.deleteTable(tabel)]){
    const v=s.encodeStateVector();bewerk();
    const volgend=s.residentWorkerSnapshot({knownStateVector:v,knownFontsRevision:delta.fontsRevision})!;
    const kort=p.kies(kandidaat,volgend);controle.load(volgend.state);kandidaat.load(kort.state);
    for(const x of volgend.renderInputs)controle.yrs_blocks_for_story(x.story,JSON.stringify(x.env));
    expect(JSON.parse(kandidaat.layout_document_with_regions_retained_json(kort.layoutInput))).toEqual(JSON.parse(controle.layout_document_with_regions_retained_json(volgend.layoutInput)));
    p.uitgevoerd(kandidaat,kort);
   }
  }finally{s.destroy();controle.free();kandidaat.free();}
 });
});
