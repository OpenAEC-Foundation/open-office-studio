// Test de bundelcallback uit het daadwerkelijk ingebedde editorbestand met een bestuurbare klok.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const bron = readFileSync(process.argv[2], "utf8");
const begin = bron.indexOf("let ot=Ne.current;if(ot&&ye>=ot.last");
const einde = bron.indexOf("},[U,M,Me,$e,", begin);
assert.ok(begin >= 0 && einde > begin);
const fragment = bron.slice(begin, einde);

function proef(bezet) {
  const bundel = { current: null };
  const rij = [];
  const timers = [];
  const geschreven = [];
  const adapter = {
    hasPending: () => bezet || rij.length > 0,
    enqueue: (actie, historie) => rij.push({ actie, historie }),
  };
  const mutatie = (actie) => {
    bundel.current = null;
    adapter.enqueue(actie, true);
  };
  const invoer = new Function("Ne", "oe", "U", "Z1", "$e", "Ve", "setTimeout",
    "return (ne,ye,Re=false)=>{" + fragment + "}")(
    bundel, { current: adapter }, true, 500, mutatie,
    (tekst, tijden) => geschreven.push([tekst, tijden]),
    (klaar, duur) => timers.push({ klaar, duur }),
  );
  return { bundel, rij, timers, geschreven, invoer };
}

const los = proef(false);
los.invoer("q", 10);
assert.deepEqual(los.rij.map(t => t.historie), [true]);
await los.rij.shift().actie();
assert.deepEqual(los.geschreven, [["q", [10, 10]]]);

const snel = proef(true);
snel.invoer("a", 100);
snel.invoer("b", 111);
assert.deepEqual(snel.rij.map(t => t.historie), [false, true]);
const wachten = snel.rij.shift().actie();
assert.deepEqual(snel.timers.map(t => t.duur), [32]);
snel.invoer("c", 135);
snel.timers[0].klaar();
await wachten;
await snel.rij.shift().actie();
assert.deepEqual(snel.geschreven, [["abc", [100, 135]]]);

const pauze = proef(true);
pauze.invoer("a", 1);
pauze.invoer("b", 501);
for (const taak of pauze.rij) await taak.actie();
assert.equal(pauze.timers.length, 0);
assert.deepEqual(pauze.geschreven, [["a", [1, 1]], ["b", [501, 501]]]);

const wissel = proef(true);
wissel.invoer("a", 1);
wissel.invoer("b", 2);
wissel.bundel.current = null; // Zoals de bestaande toelating van een selectie de reeks sluit.
wissel.rij.push({ actie: () => wissel.geschreven.push("selectie") });
wissel.invoer("x", 4);
for (const taak of wissel.rij) await taak.actie();
assert.equal(wissel.timers.length, 0);
assert.deepEqual(wissel.geschreven, [["ab", [1, 2]], "selectie", ["x", [4, 4]]]);
console.log("Losse toets, verlenging, tijdgrens en selectiewissel geslaagd.");
