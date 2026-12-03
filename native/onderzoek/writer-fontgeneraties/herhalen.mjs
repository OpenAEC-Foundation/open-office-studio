// Herhaal opgeslagen meetdata; dit voert geen native aanroep uit.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { maakFontGeneraties } from '../writer-layoutcyclus/font-generaties.mjs';
const [pad, verwacht] = process.argv.slice(2);
assert.match(verwacht ?? '', /^[a-f0-9]{64}$/);
const data=readFileSync(pad),sha=b=>createHash('sha256').update(b).digest('hex');
assert.equal(sha(data),verwacht);
const a=JSON.parse(data),h=a.fontset_host,w=a.fontset_worker,sync=a.fontset_sync;
assert.equal(a.geslaagd,true);assert.equal(sync.request.id,sync.response.id);assert.equal(sync.response.pendingSame,true);
const bytes=x=>{const b=Buffer.from(x.base64,'base64');assert.equal(b.length,x.bytes);assert.equal(sha(b),x.sha256);return new Uint8Array(b)};
const fonts=h.fonts.map(x=>x.soort==='bytes'?bytes(x):{substituteOf:x.substituteOf,family:x.family});
const records=w.records.map(x=>({naam:x.name,args:x.args.map(v=>v?.soort==='bytes'?bytes(v):v),resultaat:x.name==='clearFonts'?undefined:x.result}));
assert.equal(records.length,fonts.length+1);
function voer(mutatie=()=>{}) {
 const v=maakFontGeneraties(),o={},r={id:sync.request.id};v.registreer(o);
 const acties=records.map(x=>({...x,args:x.args.map(v=>v instanceof Uint8Array?v.slice():v)}));
 const context={v,o,r,acties,aanvraag:r};mutatie(context);
 const set=v.beginVolledig(o,r,fonts);
 for(const x of acties){const t=v.beginAanroep(o,context.aanvraag,x.naam,x.args);if(!t||!v.eindeAanroep(t,x.resultaat,true))return{groen:false,v,o,r,lease:null};}
 const lease=v.eindeVolledig(set);return{groen:v.actueel(lease),v,o,r,lease};
}
const gevallen=[];
function toets(naam,mutatie,groen){const x=voer(mutatie);assert.equal(x.groen,groen);gevallen.push({naam,geslaagd:true});return x;}
toets('opgeslagen volledige reeks met oorspronkelijke terugkeer-ID’s',()=>{},true);
toets('clear ontbreekt',x=>x.acties.shift(),false);
toets('laatste registratie ontbreekt',x=>x.acties.pop(),false);
toets('eerste fontbyte verschilt',x=>{x.acties.find(a=>a.naam==='registerFont').args[0][0]^=1},false);
toets('aanvraagobject vervangen bij gelijk numeriek id',x=>{x.aanvraag={id:x.r.id}},false);
toets('substitutiedoel verschilt',x=>{x.acties.find(a=>a.naam==='registerSubstituteFont').args[0]=99},false);
toets('terugkeer-ID van eerste font verandert',x=>{x.acties.find(a=>a.naam==='registerFont').resultaat=99},false);
const x=toets('onverwachte volgende clear trekt opgeslagen reeks in',()=>{},true);
assert.equal(x.v.beginAanroep(x.o,x.r,'clearFonts',[]),null);assert.equal(x.v.actueel(x.lease),false);
console.log(JSON.stringify({herhaling_groen:true,nieuwe_native_proef:false,opname_sha256:verwacht,oorspronkelijke_request_id:sync.request.id,gevallen,grens:'Opgeslagen eerdere native argumenten/resultaten worden door het nieuwe model verwerkt met eigen owner-/aanvraagobjecten. Geen live binding aan managed eigenaar of oorspronkelijke workerrequest, geen native foutinjectie of nieuwe visuele controle.'},null,2));
