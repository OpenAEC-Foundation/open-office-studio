import test from 'node:test';
import assert from 'node:assert/strict';
import { maakSelectieGeneraties } from './selectie-generaties.mjs';

const args = (a=69,h=70) => ['body','p',a,'p',h];
const selectie = a => ({ anchor: { story:a[0], paraId:a[1], offset:a[2] }, head: { story:a[0], paraId:a[3], offset:a[4] } });
const bericht = (id=1,a=args(),type='sync') => type === 'sync' ? { id,type,snapshot:{ selection:selectie(a) } } : { id,type,selection:selectie(a) };
const opzet = () => { const m=maakSelectieGeneraties(), o={}; m.registreer(o); return {m,o}; };
function klaar(m,o,r=bericht(),a=args()) {
  const t=m.beginSetter(o,r,a); assert.ok(t);
  const l=m.eindeSetter(t,o,r,undefined,JSON.stringify(selectie(a)),true); assert.ok(l); return l;
}

test('selectie begint onbekend; registratie is geen bewijs', () => {
  const {m,o}=opzet(); assert.equal(m.lees(o).bekend,false); assert.equal(m.lees(o).certified,false);
  assert.equal(m.lees(o).generatie,0); assert.equal(m.lees(o).selectie,null);
  assert.equal(m.registreer(null),false); assert.equal(m.lees({}),null); assert.equal(m.actueel({}),false);
});
test('waargenomen setterresultaat geeft beperkte onveranderlijke lease', () => {
  const {m,o}=opzet(),l=klaar(m,o); assert.equal(m.actueel(l),true);
  const s=m.lees(o); assert.deepEqual(s.selectie,selectie(args())); assert.equal(s.certified,false);
  for(const x of [m,l,s,s.selectie,s.selectie.anchor,s.selectie.head]) assert.equal(Object.isFrozen(x),true);
  assert.throws(()=>{s.selectie.head.offset=2;},TypeError);
});
test('iedere setter trekt oude lease vóór de call in, ook bij gelijke waarden', () => {
  const {m,o}=opzet(),l=klaar(m,o),r=bericht(2),t=m.beginSetter(o,r,args());
  assert.equal(m.actueel(l),false); assert.equal(m.lees(o).aanroep,'setter');
  const n=m.eindeSetter(t,o,r,undefined,JSON.stringify(selectie(args())),true);
  assert.equal(m.actueel(n),true); assert.notEqual(n,l); assert.equal(m.actueel(l),false);
});
test('A-B-A en gelijke documentwaarden doen geen oude token herleven', () => {
  const {m,o}=opzet(),doc={versie:7},a=klaar(m,o),b=klaar(m,o,bericht(2,args(70,70)),args(70,70));
  const c=klaar(m,o,bericht(3)); assert.equal(m.lees(o).generatie,3); assert.equal(doc.versie,7);
  assert.equal(m.actueel(a),false); assert.equal(m.actueel(b),false); assert.equal(m.actueel(c),true);
});
test('mutatie trekt vóór uitvoering in en voltooiing maakt niets bekend', () => {
  const {m,o}=opzet(),l=klaar(m,o),r={id:2,type:'applyUpdate'},t=m.beginMutatie(o,r);
  assert.ok(t); assert.equal(m.actueel(l),false); assert.equal(m.lees(o).aanroep,'mutatie');
  assert.equal(m.eindeMutatie(t,o,r),true); assert.equal(m.lees(o).bekend,false);
  const n=klaar(m,o,bericht(3)); assert.equal(m.actueel(n),true); assert.equal(m.actueel(l),false);
});
test('load of mutatie met onveranderde selectie trekt evenzeer in', () => {
  const {m,o}=opzet(),l=klaar(m,o),r={id:2,type:'sync'},t=m.beginMutatie(o,r);
  assert.equal(m.eindeMutatie(t,o,r),true); assert.equal(m.actueel(l),false);
  assert.equal(m.lees(o).selectie,null);
});
test('ontbrekende eindmelding kan geen positieve lease opleveren', () => {
  const {m,o}=opzet(),r=bericht();m.beginSetter(o,r,args());
  assert.equal(m.lees(o).bekend,false); assert.equal(m.lees(o).aanroep,'setter');
});
test('overlap vergrendelt; late completion en herregistratie herstellen niet', () => {
  const {m,o}=opzet(),r=bericht(),t=m.beginSetter(o,r,args());
  assert.equal(m.beginMutatie(o,{id:2,type:'applyUpdate'}),null);
  assert.equal(m.lees(o).vergrendeld,true);
  assert.equal(m.eindeSetter(t,o,r,undefined,JSON.stringify(selectie(args())),true),null);
  assert.equal(m.registreer(o),false); assert.equal(m.beginSetter(o,r,args()),null);
});
test('een setter tijdens een open mutatie wordt eveneens vergrendeld', () => {
  const {m,o}=opzet(),r={id:1,type:'applyUpdate'},t=m.beginMutatie(o,r);
  assert.equal(m.beginSetter(o,bericht(2),args()),null); assert.equal(m.eindeMutatie(t,o,r),false);
  assert.equal(m.lees(o).vergrendeld,true);
});
test('vreemde aanvraag met hetzelfde id/type is geen completion', () => {
  const {m,o}=opzet(),r=bericht(),t=m.beginSetter(o,r,args());
  assert.equal(m.eindeSetter(t,o,bericht(),undefined,JSON.stringify(selectie(args())),true),null);
  assert.equal(m.lees(o).vergrendeld,true);
});
test('vreemde eigenaar certificeert niet en beide betrokken staten vervallen', () => {
  const {m,o}=opzet(),b={};m.registreer(b);const lb=klaar(m,b),r=bericht(2),t=m.beginSetter(o,r,args());
  assert.equal(m.eindeSetter(t,b,r,undefined,JSON.stringify(selectie(args())),true),null);
  assert.equal(m.actueel(lb),false);assert.equal(m.lees(o).vergrendeld,true);assert.equal(m.lees(b).vergrendeld,true);
});
test('juiste aanroepen bij één eigenaar verstoren een andere eigenaar niet', () => {
  const {m,o}=opzet(),b={};m.registreer(b);const lb=klaar(m,b);klaar(m,o);
  m.onbekend(o);assert.equal(m.actueel(lb),true);
});
test('verval van aanvraag-id kan na terugzetten geen lease herstellen', () => {
  const {m,o}=opzet(),r=bericht(),l=klaar(m,o,r);r.id=2;assert.equal(m.actueel(l),false);
  r.id=1;assert.equal(m.actueel(l),false);assert.equal(m.lees(o).bekend,false);
});
test('verval van aanvraagtype wordt ook door lees geweigerd', () => {
  const {m,o}=opzet(),r=bericht(),l=klaar(m,o,r);r.type='bootstrap';
  assert.equal(m.lees(o).bekend,false);r.type='sync';assert.equal(m.actueel(l),false);
});
test('gewijzigde snapshotselectie trekt een actuele lease in', () => {
  const {m,o}=opzet(),r=bericht(),l=klaar(m,o,r);r.snapshot.selection.head.offset=71;
  assert.equal(m.actueel(l),false);r.snapshot.selection.head.offset=70;assert.equal(m.actueel(l),false);
});
test('gelijke vervangende snapshot-, selectie- of positieobjecten zijn vreemd', () => {
  for(const vervang of [r=>{r.snapshot={selection:r.snapshot.selection};},r=>{r.snapshot.selection=structuredClone(r.snapshot.selection);},r=>{r.snapshot.selection.head={...r.snapshot.selection.head};}]) {
    const {m,o}=opzet(),r=bericht(),l=klaar(m,o,r);vervang(r);assert.equal(m.actueel(l),false);
  }
});
test('authoritative sync kan geen geobserveerde snapshotssetter toelaten', () => {
  const {m,o}=opzet(),r=bericht();r.snapshot.workerAuthoritative=true;
  assert.equal(m.beginSetter(o,r,args()),null);assert.equal(m.lees(o).vergrendeld,true);
});
test('authoritative vlag na uitgifte trekt de lease permanent in', () => {
  const {m,o}=opzet(),r=bericht(),l=klaar(m,o,r);r.snapshot.workerAuthoritative=true;
  assert.equal(m.actueel(l),false);r.snapshot.workerAuthoritative=false;assert.equal(m.actueel(l),false);
});
test('input en delete gebruiken eigen requestselectie, geen verzonnen snapshot', () => {
  for(const type of ['applyInput','applyDelete']) {const {m,o}=opzet(),r=bericht(1,args(),type);assert.equal(m.actueel(klaar(m,o,r)),true);}
});
test('ongeobserveerde settercontexten en ontbrekende selectie weigeren', () => {
  for(const r of [{id:1,type:'applyUpdate',selection:selectie(args())},{id:1,type:'sync',snapshot:{}},{id:1,type:'applyInput'}]) {
    const {m,o}=opzet();assert.equal(m.beginSetter(o,r,args()),null);assert.equal(m.lees(o).bekend,false);
  }
});
test('ongeldige ids weigeren zonder positieve beginstatus', () => {
  for(const id of [-1,0.5,NaN,Infinity,Number.MAX_SAFE_INTEGER+1,'1',undefined]) {
    const {m,o}=opzet();assert.equal(m.beginSetter(o,{...bericht(),id},args()),null);assert.equal(m.lees(o).bekend,false);
  }
});
test('nul is een geldige numerieke aanvraag-id', () => {
  const {m,o}=opzet();assert.equal(m.actueel(klaar(m,o,bericht(0))),true);
});
test('ongeldige setterargumenten vergrendelen een onvolgbaar begin', () => {
  for(const a of [null,[],args().slice(0,4),[...args(),0],['','p',0,'p',0],['body','',0,'p',0],args(-1,0),args(0,0.5),args(0,Infinity)]) {
    const {m,o}=opzet();assert.equal(m.beginSetter(o,bericht(),a),null);assert.equal(m.lees(o).vergrendeld,true);
  }
});
test('setterargumenten moeten exact bij de werkelijke aanvraagselectie passen', () => {
  const {m,o}=opzet();assert.equal(m.beginSetter(o,bericht(),args(70,70)),null);
});
test('argumentmutatie tijdens of na een call verleent geen blijvende lease', () => {
  const {m,o}=opzet(),r=bericht(),a=args(),t=m.beginSetter(o,r,a);a[2]=68;
  assert.equal(m.eindeSetter(t,o,r,undefined,JSON.stringify(selectie(args())),true),null);
  const b=args(),r2=bericht(2),l=klaar(m,o,r2,b);b.push(0);assert.equal(m.actueel(l),false);
});
test('mislukte normale return blijft onbekend; verse setter kan herstellen', () => {
  for(const gelukt of [false,undefined,1]) {
    const {m,o}=opzet(),r=bericht(),t=m.beginSetter(o,r,args());
    assert.equal(m.eindeSetter(t,o,r,undefined,JSON.stringify(selectie(args())),gelukt),null);
    assert.equal(m.lees(o).bekend,false);assert.equal(m.actueel(klaar(m,o,bericht(2))),true);
  }
});
test('andere retourwaarden dan undefined worden niet als void geaccepteerd', () => {
  for(const resultaat of [null,0,true,'ok']) {
    const {m,o}=opzet(),r=bericht(),t=m.beginSetter(o,r,args());
    assert.equal(m.eindeSetter(t,o,r,resultaat,JSON.stringify(selectie(args())),true),null);
  }
});
test('onbekende, defecte en afwijkende native selecties weigeren', () => {
  for(const waarde of [undefined,selectie(args()),'null','{','{}',JSON.stringify(selectie(args(70,70))),JSON.stringify({...selectie(args()),head:{story:'ander',paraId:'p',offset:70}})]) {
    const {m,o}=opzet(),r=bericht(),t=m.beginSetter(o,r,args());
    assert.equal(m.eindeSetter(t,o,r,undefined,waarde,true),null);assert.equal(m.lees(o).bekend,false);
  }
});
test('achterwaarts en over verschillende alinea’s blijft oriëntatie behouden', () => {
  for(const a of [args(70,69),['body','a',2,'b',1]]) {
    const {m,o}=opzet(),r=bericht(1,a),l=klaar(m,o,r,a);assert.equal(m.actueel(l),true);assert.deepEqual(m.lees(o).selectie,selectie(a));
  }
});
test('dubbele completion trekt het eerder uitgegeven bewijs in', () => {
  const {m,o}=opzet(),r=bericht(),t=m.beginSetter(o,r,args()),tekst=JSON.stringify(selectie(args()));
  const l=m.eindeSetter(t,o,r,undefined,tekst,true);assert.ok(l);
  assert.equal(m.eindeSetter(t,o,r,undefined,tekst,true),null);assert.equal(m.actueel(l),false);
});
test('verkeerd ticketsoort kan geen vlucht sluiten of lease geven', () => {
  const {m,o}=opzet(),r={id:1,type:'applyUpdate'},t=m.beginMutatie(o,r);
  assert.equal(m.eindeSetter(t,o,r,undefined,JSON.stringify(selectie(args())),true),null);
  assert.equal(m.eindeMutatie(t,o,r),false);assert.equal(m.lees(o).vergrendeld,true);
});
test('onbekende completion maakt een bestaand bewijs onbekend', () => {
  const {m,o}=opzet(),l=klaar(m,o);assert.equal(m.eindeMutatie({},o,{id:2,type:'sync'}),false);
  assert.equal(m.actueel(l),false);assert.equal(m.actueel(klaar(m,o,bericht(3))),true);
});
test('onbekend na gesloten call kan herstellen, tijdens vlucht vergrendelt', () => {
  const {m,o}=opzet(),l=klaar(m,o);assert.equal(m.onbekend(o),true);assert.equal(m.actueel(l),false);
  const n=klaar(m,o,bericht(2));assert.equal(m.actueel(n),true);
  const r=bericht(3),t=m.beginSetter(o,r,args());m.onbekend(o);
  assert.equal(m.eindeSetter(t,o,r,undefined,JSON.stringify(selectie(args())),true),null);assert.equal(m.lees(o).vergrendeld,true);
});
test('stop is onomkeerbaar, ook met open of oude tickets', () => {
  const {m,o}=opzet(),l=klaar(m,o),r=bericht(2),t=m.beginSetter(o,r,args());
  assert.equal(m.stop(o),true);assert.equal(m.stop(o),false);assert.equal(m.registreer(o),false);
  assert.equal(m.actueel(l),false);assert.equal(m.beginSetter(o,r,args()),null);assert.equal(m.onbekend(o),false);
  assert.equal(m.eindeSetter(t,o,r,undefined,JSON.stringify(selectie(args())),true),null);assert.equal(m.lees(o).gestopt,true);
});
test('vreemde volger en gekloonde tokens kunnen een lease niet herkennen', () => {
  const {m,o}=opzet(),l=klaar(m,o),n=maakSelectieGeneraties();n.registreer(o);
  assert.equal(n.actueel(l),false);assert.equal(m.actueel({...l}),false);assert.equal(n.lees(o).bekend,false);
});
test('gooiende getter of proxy wordt onbekend in plaats van geaccepteerd', () => {
  const {m,o}=opzet();assert.equal(m.beginSetter(o,{get id(){throw Error('onleesbaar');}},args()),null);
  const b=opzet(),r=bericht(),l=klaar(b.m,b.o,r);Object.defineProperty(r,'type',{get(){throw Error('onleesbaar');}});
  assert.equal(b.m.actueel(l),false);
  const c=opzet(),a=new Proxy(args(),{get(){throw Error('onleesbaar');}});assert.equal(c.m.beginSetter(c.o,bericht(),a),null);
});
test('wijziging van aanvraag tijdens een mutatie vergrendelt de context', () => {
  const {m,o}=opzet(),r={id:1,type:'applyUpdate'},t=m.beginMutatie(o,r);r.id=2;
  assert.equal(m.eindeMutatie(t,o,r),false);assert.equal(m.lees(o).vergrendeld,true);
});

test('ticket van gestopte eigenaar kan vreemde waargenomen call niet onschadelijk maken', () => {
  const {m,o}=opzet(),r=bericht(),t=m.beginSetter(o,r,args());m.stop(o);
  const b={};m.registreer(b);const l=klaar(m,b,bericht(2));
  assert.equal(m.eindeSetter(t,b,r,undefined,JSON.stringify(selectie(args())),true),null);
  assert.equal(m.actueel(l),false);assert.equal(m.lees(b).vergrendeld,true);
});
test('payloadmutatie tijdens een setter kan niet als gesloten setter worden bevestigd', () => {
  const {m,o}=opzet(),r=bericht(),t=m.beginSetter(o,r,args());r.snapshot.selection.head.offset=71;
  assert.equal(m.eindeSetter(t,o,r,undefined,JSON.stringify(selectie(args())),true),null);
  assert.equal(m.lees(o).vergrendeld,true);
});

test('actieve id- of typevelden weigeren zonder de getter uit te voeren', () => {
  for(const key of ['id','type']) {
    const {m,o}=opzet(),r=bericht();let calls=0;
    Object.defineProperty(r,key,{get(){calls++;return key==='id'?1:'sync';}});
    assert.equal(m.beginSetter(o,r,args()),null);assert.equal(calls,0);
  }
});
test('actieve selectie- en argumentvelden kunnen geen bewijs leveren', () => {
  const {m,o}=opzet(),r=bericht(),head=r.snapshot.selection.head;
  Object.defineProperty(r.snapshot.selection,'head',{get(){return head;}});
  assert.equal(m.beginSetter(o,r,args()),null);
  const b=opzet(),a=args();Object.defineProperty(a,'2',{get(){return 69;}});
  assert.equal(b.m.beginSetter(b.o,bericht(),a),null);
});
