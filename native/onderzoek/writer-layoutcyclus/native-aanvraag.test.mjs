import { test } from "node:test";
import assert from "node:assert/strict";
import { maakNativeAanvraagvolger } from "./native-aanvraag.mjs";
const overig = Object.fromEntries(["omgeving","fonts","media","preview","reserveringen","viewport"].map(k=>[k,Symbol(k)]));
function basis(v = maakNativeAanvraagvolger({leesOverig:()=>overig})) {
  const listeners = new Set(), sessie={onUpdate(fn){listeners.add(fn);return()=>listeners.delete(fn)}},
    client={worker:{},pending:new Map(),hasFailed:()=>false}, scope={}, engine={},slot={client,engine,load:1};
  let staat={slot,source:engine,load:1,unmounted:false};
  v.source(scope,engine);assert.equal(v.bind(slot,scope,()=>staat),true);assert.equal(v.volgBron(client,sessie),true);
  const bericht=()=>({type:"fontRequirements",layoutInput:'{"body":"eigen proef"}'});
  const post=(m,id=1)=>{client.pending.set(id,{type:m.type});return v.post(client,id,m)};
  const klaar=(id=1)=>v.receive(client,{id,ok:true,requirementsJson:'[]'});
  return {v,client,scope,slot,engine,sessie,listeners,bericht,post,klaar,wijzig:()=>{for(const f of [...listeners])f(new Uint8Array(),null)},staat:s=>{staat=s}};
}
test('begin vóór post, originele pending en één fontovergang; geen framecertificaat',()=>{const x=basis(),m=x.bericht();assert.equal(x.v.begin(x.client,m).status.fase,'font-wacht');assert.equal(x.post(m),true);assert.equal(x.klaar().fontKlaar,true);assert.equal(x.v.status(m).status.fase,'font-klaar');assert.equal(x.v.status(m).certified,false);assert.equal(x.klaar(),null);assert.equal(x.client.pending.size,1)});
test('carry behoudt hetzelfde token bij herintredende aanvraag',()=>{const x=basis(),m=x.bericht(),a=x.v.begin(x.client,m),n=structuredClone(m);assert.equal(x.v.carry(m,n),true);assert.equal(x.v.begin(x.client,n).nummer,a.nummer);assert.equal(x.post(n),true);assert.equal(x.klaar().fontKlaar,true)});
test('andere client en scope trekken de behouden oude aanvraag niet in',()=>{const a=basis(),m=a.bericht();a.v.begin(a.client,m);a.post(m);const b=basis(a.v),n=b.bericht();a.v.begin(b.client,n);b.post(n);a.v.load(b.scope);assert.equal(a.v.status(m).status.actief,true);assert.equal(a.klaar().fontKlaar,true);assert.equal(b.klaar().fontKlaar,false)});
test('native bronmelding trekt vóór antwoord in',()=>{const x=basis(),m=x.bericht();x.v.begin(x.client,m);x.post(m);x.wijzig();assert.equal(x.v.status(m).status.actief,false);assert.equal(x.klaar().fontKlaar,false)});
for(const soort of ['load','source','end','stop'])test(soort+' trekt alleen eigen aanvraag in',()=>{const x=basis(),m=x.bericht();x.v.begin(x.client,m);x.post(m);if(soort==='load')x.v.load(x.scope);if(soort==='source'){x.v.source(x.scope,{});x.v.source(x.scope,x.engine)}if(soort==='end')x.v.end(x.client,'proef');if(soort==='stop')x.v.stop(x.client);assert.equal(x.klaar().fontKlaar,false)});
test('identieke source en een selectie zonder bronmelding behouden token',()=>{const x=basis(),m=x.bericht();x.v.begin(x.client,m);x.post(m);x.v.source(x.scope,x.engine);assert.equal(x.klaar().fontKlaar,true)});
test('laat oud antwoord annuleert nieuwere aanvraag niet',()=>{const x=basis(),a=x.bericht(),b=x.bericht();x.v.begin(x.client,a);x.post(a,1);x.v.begin(x.client,b);x.post(b,2);assert.equal(x.klaar(1).fontKlaar,false);assert.equal(x.v.status(b).status.actief,true);assert.equal(x.klaar(2).fontKlaar,true)});
test('dubbele oude post annuleert nieuwere aanvraag niet',()=>{const x=basis(),a=x.bericht(),b=x.bericht();x.v.begin(x.client,a);x.post(a,1);x.v.begin(x.client,b);x.post(b,2);assert.equal(x.v.post(x.client,1,a),false);assert.equal(x.klaar(2).fontKlaar,true)});
for(const soort of ['pending','worker','owner','antwoord','inhoud'])test(soort+' mismatch weigert',()=>{const x=basis(),m=x.bericht();x.v.begin(x.client,m);x.post(m);if(soort==='pending')x.client.pending.set(1,{});if(soort==='worker')x.client.worker={};if(soort==='owner')x.staat({slot:{},source:x.engine,load:1,unmounted:false});if(soort==='inhoud'){assert.equal(x.v.carry(m,{...m,layoutInput:'anders'}),false)}const r=soort==='antwoord'?x.v.receive(x.client,{id:1,ok:false}):x.klaar();assert.equal(r.fontKlaar,false)});
test('geen native bronabonnement levert geen token op',()=>{const x=basis();x.v.stop(x.client);x.v.bind(x.slot,x.scope,()=>({slot:x.slot,source:x.engine,load:1,unmounted:false}));assert.equal(x.v.begin(x.client,x.bericht()),null)});
test('rebind behoudt oude fout en nieuwe clientcyclus afzonderlijk',()=>{const x=basis(),a=x.bericht();x.v.begin(x.client,a);x.post(a);x.v.bind(x.slot,x.scope,()=>({slot:x.slot,source:x.engine,load:1,unmounted:false}));x.v.volgBron(x.client,x.sessie);const b=x.bericht();x.v.begin(x.client,b);x.post(b,2);assert.equal(x.v.status(a).status.actief,false);assert.equal(x.klaar(1),null);assert.equal(x.klaar(2).fontKlaar,true);assert.equal(x.listeners.size,1)});
