import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { CollaborationProvider, createDirectCollaborationReplica, type CollaborationTransportEvent } from "@betteroffice/docx/collaboration";
import { createYrsSession, saveYrsDocx, type YrsSession } from "@betteroffice/docx/yrs";

// Alleen het hosttransport is lokaal. Bezorg de echte providerframes in volgorde,
// zonder dat een antwoord de verzendende provider opnieuw binnengaat.
function kamer() {
  const ontvangers = new Set<(event: CollaborationTransportEvent) => void>();
  const wachtrij: (() => void)[] = [];
  const fouten: Error[] = [];
  const providers: CollaborationProvider[] = [];
  function verbind(sessie: YrsSession) {
    let ontvang: (event: CollaborationTransportEvent) => void;
    const provider = new CollaborationProvider(createDirectCollaborationReplica(sessie), {
      onEvent(fn) {
        ontvang = fn;
        ontvangers.add(fn);
        return () => ontvangers.delete(fn);
      },
      connect() { ontvang({ type: "open" }); },
      disconnect() {},
      send(data) {
        if (!ontvangers.has(ontvang)) return false;
        for (const ander of ontvangers) {
          if (ander === ontvang) continue;
          const kopie = data.slice();
          wachtrij.push(() => ander({ type: "message", data: kopie }));
        }
        return true;
      },
    }, { user: { name: String(sessie.clientId) } });
    providers.push(provider);
    provider.onError(fout => fouten.push(fout));
    provider.connect();
    return {
      provider,
      verbreek() {
        expect(wachtrij).toHaveLength(0);
        expect(ontvangers.delete(ontvang)).toBe(true);
        ontvang({ type: "close" });
        expect(provider.synced).toBe(false);
      },
      herstel() {
        expect(wachtrij).toHaveLength(0);
        ontvangers.add(ontvang);
        ontvang({ type: "open" });
      },
    };
  }
  function bezorg(offline?: CollaborationProvider) {
    let aantal = 0;
    while (wachtrij.length) {
      if (++aantal > 1000) throw new Error("De relay blijft berichten rondsturen");
      wachtrij.shift()!();
    }
    expect(fouten).toEqual([]);
    for (const provider of providers) expect(provider.synced).toBe(provider !== offline);
  }
  return { verbind, bezorg, stop: () => providers.forEach(p => p.destroy()) };
}

const tekst = (sessie: YrsSession) => sessie.paragraphs("body").map(p => p.text);
function voegToe(sessie: YrsSession, toevoeging: string) {
  const { paraId, text } = sessie.paragraphs("body")[0];
  sessie.insertText({ story: "body", paraId, offset: text.length }, toevoeging);
}

function maakSessieGroep() {
  const relay = kamer();
  const sessies: YrsSession[] = [];
  async function open(bytes: Uint8Array, initialUpdate?: Uint8Array) {
    const sessie = await createYrsSession({ clientId: sessies.length + 1 });
    sessies.push(sessie);
    // Als in de DOCX-worker: alleen de eerste deelnemer initialiseert de tekst uit het bestand.
    sessie.openDocx(bytes, initialUpdate === undefined);
    if (initialUpdate) sessie.loadState(initialUpdate);
    return sessie;
  }
  return {
    relay, open,
    stop() {
      relay.stop();
      for (const sessie of sessies) sessie.destroy();
    },
  };
}

it.each(["A", "B"])("geeft een late derde deelnemer beide DOCX-bewerkingen exact eenmaal na opslaan door %s (#394)", async auteur => {
  const { relay, open, stop } = maakSessieGroep();
  try {
    const bron = readFileSync("public/templates/nieuw.docx");
    const a = await open(bron);
    expect(tekst(a)).toEqual([""]);
    relay.verbind(a);
    voegToe(a, "Eerste bijdrage.");
    const b = await open(bron, a.encodeStateAsUpdate());
    expect(tekst(b)).toEqual(["Eerste bijdrage."]);
    relay.verbind(b);
    relay.bezorg();
    voegToe(b, " Tweede bijdrage.");
    relay.bezorg();
    const verwacht = ["Eerste bijdrage. Tweede bijdrage."];
    expect(tekst(a)).toEqual(verwacht);
    expect(tekst(b)).toEqual(verwacht);

    const opgeslagen = (await saveYrsDocx(auteur === "A" ? a : b)).bytes;
    const derde = await open(opgeslagen, a.encodeStateAsUpdate());
    // Zelfs een losse heropening kan dezelfde tekst en alinea-id opleveren.
    // Vóór de eerste relayframes mogen beide replica's niets extra missen
    // ten opzichte van hun eigen stand, ongeacht de volgorde in de vector.
    for (const [van, naar] of [[a, derde], [derde, a]]) {
      expect(van.encodeStateAsUpdate(naar.encodeStateVector()))
        .toEqual(van.encodeStateAsUpdate(van.encodeStateVector()));
    }
    expect(tekst(derde)).toEqual(verwacht);
    relay.verbind(derde);
    relay.bezorg();
    for (const sessie of [a, b, derde]) expect(tekst(sessie)).toEqual(verwacht);
    // Onafhankelijke controle zonder kamer of gedeelde update.
    const los = await open(opgeslagen);
    expect(tekst(los)).toEqual(verwacht);
    expect(a.encodeStateAsUpdate(los.encodeStateVector()))
      .not.toEqual(a.encodeStateAsUpdate(a.encodeStateVector()));
  } finally {
    stop();
  }
});

it.each([false, true])("herstelt dezelfde DOCX-sessie na twee externe edits, met offline edit: %s (#394)", async lokaal => {
  const { relay, open, stop } = maakSessieGroep();
  try {
    const bron = readFileSync("public/templates/nieuw.docx");
    const a = await open(bron);
    voegToe(a, "Basis.");
    const b = await open(bron, a.encodeStateAsUpdate());
    const c = await open(bron, a.encodeStateAsUpdate());
    relay.verbind(a);
    relay.verbind(b);
    const verbinding = relay.verbind(c);
    relay.bezorg();
    for (const sessie of [a, b, c]) expect(tekst(sessie)).toEqual(["Basis."]);

    verbinding.verbreek();
    voegToe(a, " Eerste.");
    relay.bezorg(verbinding.provider);
    expect(tekst(b)).toEqual(["Basis. Eerste."]);
    // Vooraan om de volgorde van gelijktijdige invoer op dezelfde positie buiten deze test te houden.
    if (lokaal) c.insertText({ story: "body", paraId: c.paragraphs("body")[0].paraId, offset: 0 }, "Offline. ");
    voegToe(b, " Tweede.");
    relay.bezorg(verbinding.provider);
    const voorvoegsel = lokaal ? "Offline. " : "";
    const online = "Basis. Eerste. Tweede.";
    expect(tekst(c)).toEqual([voorvoegsel + "Basis."]);
    for (const sessie of [a, b]) expect(tekst(sessie)).toEqual([online]);
    expect(a.encodeStateAsUpdate(c.encodeStateVector()))
      .not.toEqual(a.encodeStateAsUpdate(a.encodeStateVector()));
    const tussentijds = (await saveYrsDocx(b)).bytes;
    expect(tekst(await open(tussentijds))).toEqual([online]);

    // Geen nieuwe sessie of loadState: alleen de bestaande provider heropent.
    verbinding.herstel();
    relay.bezorg();
    const verwacht = [voorvoegsel + online];
    for (const sessie of [a, b, c]) expect(tekst(sessie)).toEqual(verwacht);
    for (const [van, naar] of [[a, c], [c, a]]) {
      expect(van.encodeStateAsUpdate(naar.encodeStateVector()))
        .toEqual(van.encodeStateAsUpdate(van.encodeStateVector()));
    }
    for (const sessie of [c, a]) {
      const opgeslagen = (await saveYrsDocx(sessie)).bytes;
      expect(tekst(await open(opgeslagen))).toEqual(verwacht);
    }
  } finally {
    stop();
  }
});
