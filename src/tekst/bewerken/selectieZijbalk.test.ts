import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import ts from "typescript";

// Toets de volledige, vastgezette SDK-selectiecallback met zijn leesvragen en
// zichtbare zijbalkeffecten. Een SDK-update vereist opnieuw bronbeoordeling.
const bron = readFileSync("node_modules/@betteroffice/docx-react/dist/index.mjs", "utf8");
const bestand = ts.createSourceFile("sdk.js", bron, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const callbacks: string[] = [];
function bezoek(n: ts.Node) {
  if (ts.isArrowFunction(n)) {
    const tekst = n.getText(bestand);
    if (tekst.length < 3000 && tekst.includes(".publishSelection()")
      && tekst.includes(".resolveComment(") && tekst.includes(".listRevisions()")) callbacks.push(tekst);
  }
  ts.forEachChild(n, bezoek);
}
bezoek(bestand);
if (callbacks.length !== 1) throw new Error("De SDK-zijbalkcallback is niet meer uniek herkenbaar");

type Keuze = { items?: string[]; opmerkingen?: { id: string; parentId?: string }[]; groep?: boolean; verborgen?: boolean; overslaan?: boolean; zonderSessie?: boolean };
function proef(k: Keuze = {}) {
  const publiceren = vi.fn(), vooraf = vi.fn(), openen = vi.fn(), actief = vi.fn();
  const revisies = vi.fn(() => [{ revisionId: "7", range: { story: "body", start: { paraId: "p0", offset: 2 }, end: { paraId: "p0", offset: 8 } } }]);
  const opmerkingen = vi.fn(() => [{ story: "body", start: 2, end: 8 }]);
  const sessie = { selection: () => ({ head: { story: "body", paraId: "p0", offset: 5 } }), listRevisions: revisies,
    resolveComment: opmerkingen, locateParagraph: () => ({ start: 0, end: 10 }) };
  const maak = Function("Kt", "pr", "Nn", "U", "Fc", "ve", "pn", "yrsIdToNumericId", "bt", "qr", "fo", "Xc", "Nt", "Z$1", `return (${callbacks[0]})`);
  const lees = maak({ current: vooraf }, { publishSelection: publiceren }, !!k.overslaan,
    { current: { getYrsSession: () => k.zonderSessie ? null : sessie } }, () => 5, k.opmerkingen ?? [], new Set(), (id: string) => id,
    { current: !!k.verborgen }, { current: new Set(k.verborgen ? ["revision-7"] : []) },
    (k.items ?? []).map(id => ({ id })), new Map(k.groep ? [["7", "groep-"]] : []), openen, actief);
  return { lees, publiceren, vooraf, openen, actief, revisies, opmerkingen };
}

describe("selectie zonder onmogelijke revisiezijbalklezing", () => {
  it("leest geen revisies als geen enkel zijbalkitem geactiveerd kan worden", () => {
    const p = proef(); p.lees(false, false);
    expect(p.revisies).not.toHaveBeenCalled();
    expect(p.actief).toHaveBeenCalledExactlyOnceWith(null);
    expect(p.openen).not.toHaveBeenCalled();
    expect(p.publiceren).toHaveBeenCalledOnce(); expect(p.vooraf).toHaveBeenCalledOnce();
  });
  it("blijft een zichtbaar revisie-item activeren", () => {
    const p = proef({ items: ["tc-7-kaart"] }); p.lees(false, false);
    expect(p.revisies).toHaveBeenCalledOnce(); expect(p.actief).toHaveBeenCalledExactlyOnceWith("tc-7-kaart");
    expect(p.openen).toHaveBeenCalledExactlyOnceWith(true);
  });
  it("houdt de koppeling naar een gegroepeerd revisie-item", () => {
    const p = proef({ items: ["groep-kaart"], groep: true }); p.lees(false, false);
    expect(p.actief).toHaveBeenCalledExactlyOnceWith("groep-kaart"); expect(p.openen).toHaveBeenCalledExactlyOnceWith(true);
  });
  it("maakt een niet-passend zichtbaar item niet actief", () => {
    const p = proef({ items: ["andere-kaart"] }); p.lees(false, false);
    expect(p.revisies).toHaveBeenCalledOnce(); expect(p.actief).toHaveBeenCalledExactlyOnceWith(null); expect(p.openen).not.toHaveBeenCalled();
  });
  it("behoudt opmerkingselectie, ook zonder revisie-items", () => {
    const p = proef({ opmerkingen: [{ id: "opmerking" }] }); p.lees(false, false);
    expect(p.opmerkingen).toHaveBeenCalledExactlyOnceWith("opmerking"); expect(p.revisies).not.toHaveBeenCalled();
    expect(p.actief).toHaveBeenCalledExactlyOnceWith("comment-opmerking"); expect(p.openen).toHaveBeenCalledExactlyOnceWith(true);
  });
  it("negeert antwoordopmerkingen zonder alsnog een lege revisielijst te lezen", () => {
    const p = proef({ opmerkingen: [{ id: "antwoord", parentId: "opmerking" }] }); p.lees(false, false);
    expect(p.opmerkingen).not.toHaveBeenCalled(); expect(p.revisies).not.toHaveBeenCalled(); expect(p.actief).toHaveBeenCalledExactlyOnceWith(null);
  });
  it("houdt het filter voor verborgen revisies", () => {
    const p = proef({ items: ["tc-7-kaart"], verborgen: true }); p.lees(false, false);
    expect(p.revisies).toHaveBeenCalledOnce(); expect(p.actief).toHaveBeenCalledExactlyOnceWith(null); expect(p.openen).not.toHaveBeenCalled();
  });
  it("behoudt overslaan via de viewerstand", () => {
    const p = proef({ overslaan: true }); p.lees(false, false);
    expect(p.publiceren).toHaveBeenCalledOnce(); expect(p.vooraf).toHaveBeenCalledOnce();
    expect(p.actief).not.toHaveBeenCalled(); expect(p.revisies).not.toHaveBeenCalled();
  });
  it("behoudt expliciet overslaan vanuit de aanroeper", () => {
    const p = proef(); p.lees(false, false, true);
    expect(p.publiceren).toHaveBeenCalledOnce(); expect(p.actief).not.toHaveBeenCalled(); expect(p.revisies).not.toHaveBeenCalled();
  });
  it("blijft publiceren zonder sessie, zonder zijbalkwijziging", () => {
    const p = proef({ zonderSessie: true }); p.lees(false, false);
    expect(p.publiceren).toHaveBeenCalledOnce(); expect(p.actief).not.toHaveBeenCalled(); expect(p.revisies).not.toHaveBeenCalled();
  });
});
