import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { maakSelectieGeneraties } from '../writer-layoutcyclus/selectie-generaties.mjs';

// Opgeslagen waarnemingen met gereconstrueerde contextobjecten; geen live native binding.
const sha = b => createHash('sha256').update(b).digest('hex');
const lees = p => JSON.parse(readFileSync(p,'utf8'));
const basisPad='docs/tests/2026-12-04-writer-native-selectiesetter.json', basis=lees(basisPad);
assert.equal(basis.native.native_selectiesetter_groen,true);
const opnameBytes=readFileSync(basis.opname.pad);
assert.equal(sha(opnameBytes),basis.opname.sha256);
const opname=JSON.parse(gunzipSync(opnameBytes)), fs=opname.fontset_worker;
assert.equal(opname.geslaagd,true);assert.equal(fs.hersteld,true);
const bytes = q => {
  const b='base64' in q ? q : fs.bytePool[q.bronpool];
  assert.equal(q.sha256,b.sha256);assert.equal(q.bytes,b.bytes);
  const data=Buffer.from(b.base64,'base64');assert.equal(data.length,b.bytes);assert.equal(sha(data),b.sha256);return data;
};
const setter = id => {
  const qs=fs.selectieSetters.filter(q=>q.requestId===id);assert.equal(qs.length,1);
  const q=qs[0];assert.equal(q.afgerond,true);assert.equal(q.sameOwner,true);
  assert.equal(q.resultType,'undefined');assert.equal(q.result,null);
  for(const field of ['state','vector']) assert.deepEqual(bytes(q.before[field]),bytes(q.after[field]));
  return q;
};
const bron25=setter(25),bron28=setter(28),bron30=setter(30);
assert.equal(bron25.rawLeaseBefore,true);assert.equal(bron25.rawLeaseAfter,true);
assert.equal(bron28.rawLeaseBefore,false);assert.equal(bron28.rawLeaseAfter,false);
assert.equal(bron28.requestType,'sync');assert.equal(bron28.sameLayoutRequest,false);
assert.equal(bron30.requestType,'sync');assert.equal(bron30.sameLayoutRequest,true);
const m=maakSelectieGeneraties(), owner={}, stappen=[], uitgegeven=[];
assert.equal(m.registreer(owner),true);assert.equal(m.lees(owner).bekend,false);
const noteer = naam => stappen.push({naam,...m.lees(owner)});
const aanvraag = q => ({ id:q.requestId,type:q.requestType,snapshot:{workerAuthoritative:q.workerAuthoritative,selection:JSON.parse(q.snapshotSelection)} });
function speelSetter(q,r=aanvraag(q)) {
  const t=m.beginSetter(owner,r,q.args.slice());assert.ok(t);
  assert.ok(uitgegeven.every(l=>!m.actueel(l)));
  const l=m.eindeSetter(t,owner,r,undefined,q.nativeAfter,q.afgerond);assert.ok(l);
  assert.equal(m.actueel(l),true);assert.equal(m.lees(owner).certified,false);
  uitgegeven.push(l);noteer(`setter${q.requestId}`);return l;
}
const l25=speelSetter(bron25);
const mut26=fs.mutaties.find(q=>q.requestId===26&&q.managed==='apply_update_with_inference');assert.ok(mut26);
assert.equal(mut26.afgerond,true);assert.equal(mut26.nativeSelectionBefore,mut26.nativeSelectionAfter);
const r26={id:mut26.requestId,type:mut26.requestType},t26=m.beginMutatie(owner,r26);
assert.ok(t26);assert.equal(m.actueel(l25),false);assert.equal(m.eindeMutatie(t26,owner,r26),true);
assert.equal(m.lees(owner).bekend,false);noteer('mutatie26');
const l28=speelSetter(bron28);
assert.equal(m.actueel(l25),false);
const r30=aanvraag(bron30),load30=fs.rawHistories.find(q=>q.id===30)?.loads[0];assert.ok(load30);
assert.equal(load30.managed,'load');assert.equal(load30.afgerond,true);
const t30=m.beginMutatie(owner,r30);assert.ok(t30);assert.equal(m.actueel(l28),false);
assert.equal(m.eindeMutatie(t30,owner,r30),true);assert.equal(m.lees(owner).bekend,false);noteer('load30');
const l30=speelSetter(bron30,r30);assert.equal(m.actueel(l28),false);
const undo31=fs.mutaties.find(q=>q.requestId===31&&q.managed==='apply_update_with_inference');assert.ok(undo31);
const r31={id:undo31.requestId,type:undo31.requestType},t31=m.beginMutatie(owner,r31);
assert.ok(t31);assert.equal(m.actueel(l30),false);assert.equal(m.eindeMutatie(t31,owner,r31),true);noteer('mutatie31');
assert.equal(m.stop(owner),true);assert.equal(m.registreer(owner),false);noteer('stop');
assert.ok(uitgegeven.every(l=>!m.actueel(l)));
assert.deepEqual(stappen.map(q=>q.generatie),[1,2,3,4,5,6,7]);
const logPad='.local/integratiecontrole/selectie-generatiemodel/model.log',log=readFileSync(logPad,'utf8');
assert.match(log,/tests 249\b/);assert.match(log,/pass 249\b/);assert.match(log,/fail 0\b/);
const behoudPad='.local/integratiecontrole/selectie-generatiemodel/behoud.json',verslagPad='.local/integratiecontrole/selectie-generatiemodel/verslagbehoud.json';
const behoud=existsSync(behoudPad)?lees(behoudPad):null,verslagbehoud=existsSync(verslagPad)?lees(verslagPad):null;
if(behoud) assert.equal(behoud.geslaagd,true);
if(verslagbehoud) assert.equal(verslagbehoud.oud_deel_bytegelijk,true);
const paden=['native/onderzoek/writer-layoutcyclus/selectie-generaties.mjs','native/onderzoek/writer-layoutcyclus/selectie-generaties.test.mjs',
  'native/onderzoek/writer-layoutcyclus/README.md','native/onderzoek/writer-selectiegeneraties/README.md',
  'native/onderzoek/writer-selectiegeneraties/controleren.mjs',basisPad,logPad,...[behoudPad,verslagPad].filter(existsSync)];
const bronnen=Object.fromEntries(paden.map(p=>{const b=readFileSync(p);return[p,{bytes:b.length,sha256:sha(b)}];}));
const resultaat={datum:'2026-12-04',basis_commit:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),model_groen:true,
  native_selectie_binding_live_getest:false,native_of_visuele_proef_opnieuw:false,productwijziging:false,certified:false,
  modeltests:{totaal:249,nieuw:41,geslaagd:249,mislukt:0},node:process.version,behoud_uit_uitgevoerde_controle:behoud,historisch_verslag:verslagbehoud,
  herhaling:{oorspronkelijke_opname:basis.opname,aanvraagobjecten_gereconstrueerd:true,eigenaar_controledubbel:true,stappen},bronnen,
  grens:'Alleen aangeleverde callwaarnemingen. Geen detector voor ontbrekende hooks, bron-/worker-/pointerbinding of alle native selectiecontexten. Geen layout-, glyph-, payload- of framecommitcertificaat. Overlap/onvolgbaar begin vergrendelt deze eigenaar; alleen een nieuwe volger kan weer onbekend beginnen. Producttoelating ongewijzigd; ernstige Writer-lag/selectieteller open.',
  vervolg:'Helper live bij oorspronkelijke managed setter en geobserveerde mutators binden; request-/owneridentiteit en intrekking bewijzen vóór productgebruik.'};
if(process.argv[2]) writeFileSync(process.argv[2],JSON.stringify(resultaat,null,2)+'\n');
process.stdout.write(JSON.stringify({model_groen:true,modeltests:249,nieuwe_tests:41,herhaalde_stappen:stappen.length,native_live:false})+'\n');
