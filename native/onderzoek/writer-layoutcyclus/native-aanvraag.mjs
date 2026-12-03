// Onderzoek: fontaanvragen volgen; geen layout-, frame- of pixelcertificering.
import { maakLayoutcyclus } from "./cyclus.mjs";
import { maakNativeBronvolger } from "./native-bron.mjs";

export function maakNativeAanvraagvolger({ leesOverig }) {
  if (typeof leesOverig !== "function") throw new TypeError("Contextlezer vereist");
  const clients = new WeakMap(), scopes = new WeakMap(), berichten = new WeakMap();
  let nummer = 0;
  const object = x => x !== null && (typeof x === "object" || typeof x === "function");
  const scope = ref => {
    let s = scopes.get(ref);
    if (!s) { s = { load: Symbol("load"), bron: undefined, clients: new Set() }; scopes.set(ref, s); }
    return s;
  };
  const geldig = c => {
    try {
      const a = c.read();
      return clients.get(c.client) === c && !c.einde && !a.unmounted &&
        a.slot === c.slot && a.source === c.slot.engine && a.source != null &&
        a.load === c.slot.load && c.slot.client === c.client &&
        c.worker === c.client.worker && !c.client.hasFailed();
    } catch { return false; }
  };
  const intrekken = (c, reden) => c.cyclus.annuleer(reden);
  const trekAanvraagIn = (r, reden) => {
    if (r.owner.cyclus.status(r.token)?.actief) intrekken(r.owner, reden);
  };
  const actueel = r => {
    if (!geldig(r.owner)) { intrekken(r.owner, "native-owner-veranderd"); return false; }
    return r.owner.cyclus.status(r.token)?.actief === true;
  };
  const toon = r => r ? {
    nummer: r.nummer, type: r.type, id: r.id ?? null,
    gepost: r.gepost, afgeleverd: r.afgeleverd,
    status: r.owner.cyclus.status(r.token), fontKlaar: r.fontKlaar ?? null,
    certified: false,
  } : null;
  return Object.freeze({
    bind(slot, ref, read) {
      if (!object(slot?.client) || !object(ref) || typeof read !== "function") return false;
      const oud = clients.get(slot.client);
      if (oud) { oud.einde = true; oud.volger.stop(); oud.scope.clients.delete(oud); intrekken(oud, "native-rebind"); }
      const c = { client: slot.client, worker: slot.client.worker, slot, read, scope: scope(ref),
        generatie: Symbol("clientbinding"), einde: false, input: null, pending: new Map() };
      c.cyclus = maakLayoutcyclus({
        lees: () => {
          const bron = c.volger.lees();
          if (!geldig(c) || !bron || !c.input) return null;
          return { ...leesOverig(c.client), document: c.read().source, sessie: bron.sessie,
            worker: c.worker, load: c.scope.load, generatie: c.generatie, bron: bron.bron,
            layoutInput: c.input, extras: "fontaanvraag-zonder-layoutbewijs" };
        },
        controleerLayout: () => false, controleerFrame: () => false, controleerPayload: () => false,
      });
      c.volger = maakNativeBronvolger({ annuleer: reden => intrekken(c, reden) });
      clients.set(c.client, c); c.scope.clients.add(c);
      return geldig(c);
    },
    volgBron(client, sessie) {
      const c = clients.get(client);
      return !!c && geldig(c) && c.volger.bind(sessie);
    },
    source(ref, waarde) {
      const s = scope(ref);
      if (s.bron === waarde) return;
      s.bron = waarde;
      for (const c of s.clients) intrekken(c, "native-owner-source");
    },
    load(ref) {
      const s = scope(ref); s.load = Symbol("native-load");
      for (const c of s.clients) intrekken(c, "native-load");
    },
    end(client, reden) {
      const c = clients.get(client); if (!c) return;
      c.einde = true; c.scope.clients.delete(c); intrekken(c, "native-end:" + reden); c.volger.stop();
    },
    begin(client, bericht) {
      if (!object(bericht) || bericht.type !== "fontRequirements") return null;
      const bekend = berichten.get(bericht);
      if (bekend) return bekend.owner.client === client ? toon(bekend) : null;
      const c = clients.get(client);
      if (!c || !geldig(c) || typeof bericht.layoutInput !== "string" || !bericht.layoutInput) return null;
      c.input = bericht.layoutInput;
      const token = c.cyclus.begin(); if (!token) return null;
      const r = { nummer: ++nummer, owner: c, token, type: bericht.type,
        input: bericht.layoutInput, gepost: false, afgeleverd: false };
      berichten.set(bericht, r); return toon(r);
    },
    carry(van, naar) {
      const r = object(van) && berichten.get(van);
      if (!r || !object(naar) || (berichten.has(naar) && berichten.get(naar) !== r)) return false;
      if (naar.type !== r.type || naar.layoutInput !== r.input) { trekAanvraagIn(r, "native-carry-inhoud"); return false; }
      berichten.set(naar, r); return true;
    },
    post(client, id, bericht) {
      const r = object(bericht) && berichten.get(bericht);
      if (!r || r.owner.client !== client) return false;
      const c = r.owner;
      if (r.gepost || c.pending.has(id) || !Number.isSafeInteger(id) || id < 0 || !actueel(r) ||
          bericht.type !== r.type || bericht.layoutInput !== r.input || !object(client.pending.get(id))) {
        trekAanvraagIn(r, "native-post-ongebonden"); return false;
      }
      r.id = id; r.pending = client.pending.get(id); r.gepost = true;
      c.pending.set(id, r);
      // Alleen eigen waarnemingen begrenzen; nooit client.pending verwijderen.
      if (c.pending.size > 256) c.pending.delete(c.pending.keys().next().value);
      return true;
    },
    receive(client, data) {
      const c = clients.get(client), r = c?.pending.get(data?.id);
      if (!r || r.afgeleverd) return null;
      r.afgeleverd = true;
      if (!actueel(r) || client.pending.get(data.id) !== r.pending ||
          data.ok !== true || typeof data.requirementsJson !== "string") {
        trekAanvraagIn(r, "native-antwoord-ongebonden"); r.fontKlaar = false;
      } else r.fontKlaar = c.cyclus.fontKlaar(r.token);
      return toon(r);
    },
    rawReset(client) {
      const c = clients.get(client); if (!c || c.einde) return false;
      c.generatie = Symbol("native-raw-reset"); intrekken(c, "native-raw-reset"); return true;
    },
    startLayout(client, bericht) {
      const r = object(bericht) && berichten.get(bericht);
      if (!r || r.owner.client !== client || !r.afgeleverd || r.fontKlaar !== true || !actueel(r)) return false;
      return r.owner.cyclus.startLayout(r.token);
    },
    status(bericht) { return object(bericht) ? toon(berichten.get(bericht)) : null; },
    stop(client) { const c = clients.get(client); if (c) { c.einde = true; c.scope.clients.delete(c); intrekken(c, "native-volger-gestopt"); c.volger.stop(); } },
  });
}
