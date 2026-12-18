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
  }
  function bezorg() {
    let aantal = 0;
    while (wachtrij.length) {
      if (++aantal > 1000) throw new Error("De relay blijft berichten rondsturen");
      wachtrij.shift()!();
    }
    expect(fouten).toEqual([]);
    expect(providers.every(p => p.synced)).toBe(true);
  }
  return { verbind, bezorg, stop: () => providers.forEach(p => p.destroy()) };
}

const tekst = (sessie: YrsSession) => sessie.paragraphs("body").map(p => p.text);
function voegToe(sessie: YrsSession, toevoeging: string) {
  const { paraId, text } = sessie.paragraphs("body")[0];
  sessie.insertText({ story: "body", paraId, offset: text.length }, toevoeging);
}

it.each(["A", "B"])("geeft een late derde deelnemer beide DOCX-bewerkingen exact eenmaal na opslaan door %s (#394)", async auteur => {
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
    relay.stop();
    for (const sessie of sessies) sessie.destroy();
  }
});
