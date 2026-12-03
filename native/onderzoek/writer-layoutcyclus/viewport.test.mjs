import { test } from 'node:test';
import assert from 'node:assert/strict';
import { maakViewportBinding } from './viewport.mjs';
import { maakLayoutcyclus } from './cyclus.mjs';
const basis = () => {
  let maat = { breedte: 1440, hoogte: 1000, schaal: 1 }, meld, af = 0;
  const v = maakViewportBinding({ lees: () => maat, abonneer: fn => { meld = fn; return () => af++; } });
  return { v, meld: () => meld(), wijzig: x => { maat = x; }, af: () => af };
};
test('gelijke kopieën houden een viewporttoken en veranderen de bron niet', () => {
 const b = basis(), a = b.v.lees(); b.wijzig({ breedte:1440, hoogte:1000, schaal:1 });
 assert.equal(b.v.lees().token,a.token); assert.equal(a.certified,false); assert.ok(Object.isFrozen(a));
});
for (const k of ['breedte','hoogte','schaal']) test('actuele lezing ontdekt gewijzigde '+k, () => {
 const b=basis(),a=b.v.lees(); b.wijzig({...a,[k]:a[k]+1}); assert.notEqual(b.v.lees().token,a.token);
});
test('resize A-B-A tussen lezingen herleeft niet', () => {
 const b=basis(),a=b.v.lees();b.wijzig({...a,breedte:1280});b.meld();b.wijzig(a);b.meld();assert.notEqual(b.v.lees().token,a.token);
});
test('ook resize met gelijke maten trekt het token conservatief in', () => {
 const b=basis(),a=b.v.lees();b.meld();assert.notEqual(b.v.lees().token,a.token);
});
for (const x of [null,{breedte:0,hoogte:1000,schaal:1},{breedte:1440,hoogte:NaN,schaal:1}]) test('onbekende maten geven geen token '+JSON.stringify(x), () => {
 const b=basis(),a=b.v.lees();b.wijzig(x);assert.equal(b.v.lees(),null);b.wijzig(a);assert.notEqual(b.v.lees().token,a.token);
});
test('stop meldt eenmaal af en late callbacks herleven niets', () => {
 const b=basis();b.v.stop();b.v.stop();b.meld();assert.equal(b.af(),1);assert.equal(b.v.lees(),null);
});
test('andere binding roteert de behouden binding niet', () => {
 const a=basis(),b=basis(),t=a.v.lees().token;b.meld();assert.equal(a.v.lees().token,t);assert.notEqual(b.v.lees().token,t);
});
test('melding tijdens aansluiting wordt niet gemist', () => {
 const v=maakViewportBinding({lees:()=>({breedte:1440,hoogte:1000,schaal:1}),abonneer:fn=>{fn();return()=>{}}});assert.ok(v.lees().nummer>=2);
});
test('onvolledig abonnement en ontbrekende lezer weigeren', () => {
 assert.throws(()=>maakViewportBinding({}),TypeError);
 assert.throws(()=>maakViewportBinding({lees:()=>null,abonneer:()=>null}),TypeError);
});
test('echte cyclus weigert na geobserveerde viewport ABA zonder verifieraanroep', () => {
 const b=basis(),s=Object.fromEntries(['load','generatie','bron','omgeving','fonts','media','preview','reserveringen'].map(k=>[k,Symbol(k)]));let calls=0;
 const worker={};const d=maakLayoutcyclus({lees:()=>({...s,document:b,sessie:b.v,worker,viewport:b.v.lees()?.token,layoutInput:'x',extras:'x'}),controleerLayout:()=>{calls++;return false},controleerFrame:()=>false,controleerPayload:()=>false});
 const t=d.begin();assert.equal(d.fontKlaar(t),true);assert.equal(d.startLayout(t),true);const oud=b.v.lees();b.wijzig({...oud,breedte:1280});b.meld();b.wijzig(oud);b.meld();assert.equal(d.layoutKlaar(t,{}),false);assert.equal(d.status(t).reden,'binding-veranderd');assert.equal(calls,0);
});
