// Broncontracten met controledubbels; geen nieuwe native of fontcertificering.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const pad = process.argv[2] ?? '.local/integratiecontrole/native-workerbinding/dist/assets/chunk-Q7OC7M5Q-hSWNb2B7.js';
const bytes = readFileSync(pad), bron = bytes.toString('utf8');
const sha256 = createHash('sha256').update(bytes).digest('hex');
assert.equal(sha256, 'cdbc4e8e33c45204c6a081ff6121dde4c6b6ec7a03fde8b70877fee26a9fee36');
const delen = {};
function neem(naam, begin, einde) {
  const van = bron.indexOf(begin);
  assert.ok(van >= 0, naam);
  const tot = bron.indexOf(einde, van + begin.length);
  assert.ok(tot > van, naam);
  const tekst = bron.slice(van, tot);
  delen[naam] = { utf8_begin: Buffer.byteLength(bron.slice(0, van)), utf8_einde: Buffer.byteLength(bron.slice(0, tot)), tekst };
  return tekst;
}
const hostBron = neem('host_fontmethoden', 'registerFont:_=>{let P=e.register_measure_font(_);', 'measureParagraphJson:_=>');
const workerBron = neem('worker_fontmethoden', 'registerFont:w=>r.register_measure_font(w),', 'encodeStateVector:()=>r.encode_state_vector()');
const selectie = neem('host_fontselectie', 'St=$e!=null&&Number.isInteger($e)&&$e>=A&&$e<=I?', ',Ze=null');
neem('worker_baseguard', 'function gg(e){if(e.fontsBaseRevision!==void 0', 'var _a=new WeakMap');
neem('worker_registratie', 'e.fontsRevision!==dn){if(e.fontsBaseRevision===void 0)', 'e.layoutInput=Ro(N,e.layoutInput,!0)');
const regels = [];
function geval(naam, werk) { werk(); regels.push({ naam, geslaagd: true }); }
let rawDubbelGeneratie = 0, slot = 0;
const raw = {
 register_measure_font() { rawDubbelGeneratie++; return slot++; },
 register_substitute_measure_font() { rawDubbelGeneratie++; return slot++; },
 clear_measure_fonts() { rawDubbelGeneratie++; slot = 0; },
};
// Voer uitsluitend de exacte drie oorspronkelijke methodeteksten uit tegen
// een eigen controledubbel. I/A/g behoren tot deze eigen broncontractomgeving.
const host = new Function('e', 'let I=8,A=8,g=[],b=new Map([["eigen proefmeting",1]]);const api=({' + hostBron + '});return {api,lees:()=>({I,A,g,metingen:b.size})};')(raw);
const worker = new Function('r', 'return ({' + workerBron + '});')(raw);
geval('hostregistratie verhoogt teller en kopieert fontbytes', () => {
 const font = Uint8Array.of(1,2,3); assert.equal(host.api.registerFont(font),0); font[0]=99;
 assert.equal(host.lees().I,9); assert.equal(host.lees().metingen,1); assert.deepEqual(host.lees().g[0],Uint8Array.of(1,2,3));
});
geval('hostsubstitutie verhoogt teller en bewaart volgorde', () => {
 assert.equal(host.api.registerSubstituteFont(0,'Eigen proefletter'),1);
 assert.equal(host.lees().I,10); assert.deepEqual(host.lees().g[1],{substituteOf:0,family:'Eigen proefletter'});
});
geval('hostclear verhoogt teller en stelt nieuwe ondergrens', () => {
 host.api.clearFonts(); assert.equal(host.lees().I,11); assert.equal(host.lees().A,11); assert.equal(host.lees().g.length,0); assert.equal(host.lees().metingen,0);
});
for (const [naam,werk] of [
 ['workerregistratie',()=>worker.registerFont(Uint8Array.of(4))],
 ['workersubstitutie',()=>worker.registerSubstituteFont(0,'Eigen proefletter')],
 ['workerclear',()=>worker.clearFonts()],
]) geval(naam+' verandert eigen raw-dubbel zonder hostteller te verhogen', () => {
 const voor=rawDubbelGeneratie;werk();assert.equal(rawDubbelGeneratie,voor+1);assert.equal(host.lees().I,11);
});
const kies = new Function('I','A','g','$e','let '+selectie+';return {basis:St,fonts:lr};');
const fonts=[Uint8Array.of(1),{substituteOf:0,family:'Eigen proefletter'},Uint8Array.of(2)];
for (const [bekend,basis,aantal] of [[undefined,undefined,3],[8,undefined,3],[9,9,3],[10,10,2],[12,12,0],[13,undefined,3],[9.5,undefined,3]])
 geval('oorspronkelijke deltaselectie bij bekende revisie '+String(bekend), () => {
  const r=kies(12,9,fonts,bekend);assert.equal(r.basis,basis);assert.equal(r.fonts.length,aantal);
 });
// Ook de bestaande guard wordt ongewijzigd uitgevoerd, geen versoepeling.
const guard = new Function('dn', delen.worker_baseguard.tekst+';return gg;')(12);
geval('bestaande workerbasisguard weigert verkeerde basis', () => {
 assert.doesNotThrow(()=>guard({fontsBaseRevision:12}));assert.throws(()=>guard({fontsBaseRevision:11}),/base revision mismatch/);
});
console.log(JSON.stringify({broncontracten_groen:true,nieuwe_native_proef:false,volledige_gui_acceptatie:false,worker:{pad,bytes:bytes.length,sha256},regels,aantal:regels.length,bronvensters:delen,grens:'Exacte oorspronkelijke JavaScript-methoden tegen eigen controledubbels; geen native Rust-fontset, payload, glyphmeting, uitvoering van workerregistratiebranches of onjuiste productacceptatie bewezen. Eerdere native verslagen legden fontsRevision/fontsBaseRevision vast, niet de volledige fonts-lijst. Gelijke teller en lege delta bewijzen geen zelfstandig bekende volledige fontset.'},null,2));
